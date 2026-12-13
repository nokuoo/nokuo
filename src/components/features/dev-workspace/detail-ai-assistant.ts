import { z } from 'zod'
import { aiService } from '@/services/ai-service'
import type { ConfigEnvironment, ConfigItem, ConfigType } from '@/stores/devWorkspace'
import type { AiProviderProfile } from '@/types/ai'
import { buildSanitizedEditorMetadata } from './editor-ai-assistant'
import { extractJsonFromAiResponse } from './paste-recognition/ai-parser'
import { getFieldLabel } from './paste-recognition/dictionaries'
import { redactPastedText, restoreRedactedText, restoreRedactedValue, type RedactionResult } from './paste-recognition/paste-redactor'
import type { ParsedPasteDraftFields } from './paste-recognition'

export type DetailAiMode = 'enrich' | 'generate' | 'derive' | 'handoff'
export type DetailHandoffSubAction = 'share' | 'audit'

const CONFIG_TYPES = [
  'database',
  'server',
  'panel',
  'account',
  'website',
  'apikey',
  'aiprovider',
  'platform',
  'devaccess',
] as const

const ENVIRONMENTS = ['production', 'staging', 'testing', 'development', 'other'] as const

/** 仅允许 AI 在查看页补全非敏感结构字段，绝不允许 AI 覆盖密码/私钥/API Key */
const ALLOWED_SAFE_PATCH_FIELDS = new Set([
  'host',
  'port',
  'url',
  'loginUrl',
  'consoleUrl',
  'endpoint',
  'database',
  'username',
  'provider',
  'systemName',
  'dbType',
  'serverType',
  'panelType',
  'accountType',
  'websiteType',
  'platformType',
  'accessType',
  'authType',
])

const DetailEnrichSchema = z.object({
  suggestedName: z.string().trim().min(1).optional(),
  environment: z.enum(ENVIRONMENTS).optional(),
  tags: z.array(z.string().trim().min(1)).max(5).optional(),
  rotationIntervalDays: z.number().int().min(1).max(3650).optional(),
  notesSuggestion: z.string().trim().min(1).optional(),
  fieldPatches: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  reason: z.string().trim().optional(),
})

const DerivedConfigSchema = z.object({
  type: z.enum(CONFIG_TYPES),
  name: z.string().trim().min(1),
  environment: z.enum(ENVIRONMENTS).optional(),
  tags: z.array(z.string().trim().min(1)).max(5).optional(),
  fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  note: z.string().trim().optional(),
  reason: z.string().trim().optional(),
})

export type DetailEnrichSuggestion = z.infer<typeof DetailEnrichSchema>
export type DerivedConfigDraft = z.infer<typeof DerivedConfigSchema>

export interface DetailEnrichPatchItem {
  id: string
  kind: 'top' | 'field'
  key: string
  label: string
  oldValue: string
  newValue: unknown
  rawValue: unknown
}

const DETAIL_AI_SYSTEM_PROMPT = `You are Nokuo's DevOps and configuration assistant analyzing a single non-sensitive resource metadata object (ALL passwords, private keys, API keys, and tokens are omitted).
Always respond in the same language as the metadata/question (Simplified Chinese for Chinese labels/questions).
Preserve any __NOKUO_*__ placeholders verbatim.
Never ask the user to paste real secrets, and use clear placeholders like <PASSWORD> or <API_KEY> in example commands.`

const ENRICH_SYSTEM_PROMPT = `You are Nokuo's configuration enrichment assistant.
Given sanitized metadata of an existing configuration item (passwords/private keys are stripped) and an optional user supplement, suggest concrete improvements and missing non-sensitive fields:
- "suggestedName": clearer human-readable name (only if current name can be improved)
- "environment": "production" | "staging" | "testing" | "development" | "other"
- "tags": 1 to 4 concise lowercase tags
- "rotationIntervalDays": recommended rotation period in days (e.g. 90, 180, 365) if unset or unclear
- "notesSuggestion": concise practical ops description (purpose, usage cautions)
- "fieldPatches": object of ONLY missing or improved non-sensitive fields from: host, port, url, loginUrl, consoleUrl, endpoint, database, username, provider, systemName, dbType, serverType, panelType, accountType, websiteType, platformType, accessType, authType
- "reason": 1-sentence Chinese summary

Return ONLY valid JSON.`

const DERIVE_SYSTEM_PROMPT = `You are Nokuo's configuration architecture assistant.
Based on an existing non-sensitive resource item (e.g. an SSH server, database, or cloud account) and the user's request, derive ONE new related configuration draft inheriting relevant host/environment/tags context.
- "type": one of "database" | "server" | "panel" | "account" | "website" | "apikey" | "aiprovider" | "platform" | "devaccess"
- "name": concise name for the new derived item
- "environment": "production" | "staging" | "testing" | "development" | "other"
- "tags": up to 4 concise lowercase tags
- "fields": non-sensitive template fields matching the chosen type (host, port, database, username, url, consoleUrl, endpoint, dbType, serverType, panelType, provider, authType, etc. — do NOT fabricate passwords/private keys)
- "note": short ops note explaining its link to the source resource
- "reason": short explanation in Chinese

Return ONLY valid JSON.`

const HANDOFF_SECRET_KEYS = [
  { field: 'password', token: '{{PASSWORD}}', aliases: ['{{PASSWORD}}', '<PASSWORD>', '${PASSWORD}', '${DB_PASSWORD}', '<DB_PASSWORD>'] },
  { field: 'privateKey', token: '{{PRIVATE_KEY}}', aliases: ['{{PRIVATE_KEY}}', '<PRIVATE_KEY>', '${PRIVATE_KEY}'] },
  { field: 'passphrase', token: '{{PASSPHRASE}}', aliases: ['{{PASSPHRASE}}', '<PASSPHRASE>', '${PASSPHRASE}'] },
  { field: 'apiKey', token: '{{API_KEY}}', aliases: ['{{API_KEY}}', '<API_KEY>', '${API_KEY}'] },
  { field: 'key', token: '{{KEY}}', aliases: ['{{KEY}}', '<KEY>', '${KEY}'] },
  { field: 'secret', token: '{{SECRET}}', aliases: ['{{SECRET}}', '<SECRET>', '${SECRET}'] },
  { field: 'mfaNote', token: '{{MFA_NOTE}}', aliases: ['{{MFA_NOTE}}', '<MFA_NOTE>'] },
] as const

export function getAvailableSecretEntries(item: ConfigItem): Array<{ key: string; label: string; token: string; value: string }> {
  const entries: Array<{ key: string; label: string; token: string; value: string }> = []
  const fields = item.fields || {}

  for (const def of HANDOFF_SECRET_KEYS) {
    const val = fields[def.field]
    if (val !== undefined && val !== null && String(val).trim()) {
      entries.push({
        key: def.field,
        label: getFieldLabel(def.field as keyof ParsedPasteDraftFields) || def.field,
        token: def.token,
        value: String(val),
      })
    }
  }

  const metadata = fields.metadata
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    for (const [k, v] of Object.entries(metadata as Record<string, unknown>)) {
      if (v !== undefined && v !== null && String(v).trim() && /(?:key|secret|token|password|passwd|cert|private)/i.test(k)) {
        const token = `{{${k.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()}}}`
        entries.push({
          key: `metadata.${k}`,
          label: k,
          token,
          value: String(v),
        })
      }
    }
  }

  return entries
}

/**
 * 纯本地填充真实凭据：绝不经过任何网络或 AI 模型，
 * 仅在用户主动切换「完整交接预览」或点击「复制完整交接版」时于本地内存中替换占位符。
 */
export function fillLocalSecretsIntoText(
  templateText: string,
  item: ConfigItem,
  options: { appendMissingSection?: boolean } = {},
): string {
  const entries = getAvailableSecretEntries(item)
  if (entries.length === 0) return templateText

  let result = templateText
  const unreferenced: typeof entries = []

  for (const entry of entries) {
    const def = HANDOFF_SECRET_KEYS.find((d) => d.field === entry.key)
    const patterns = def ? [...def.aliases] : [entry.token]
    let matched = false
    for (const placeholder of patterns) {
      if (result.includes(placeholder)) {
        result = result.split(placeholder).join(entry.value)
        matched = true
      }
    }
    if (!matched) {
      unreferenced.push(entry)
    }
  }

  if (options.appendMissingSection && unreferenced.length > 0) {
    const lines = unreferenced.map((e) =>
      e.value.includes('\n') ? `- **${e.label}**：\n\`\`\`\n${e.value}\n\`\`\`` : `- **${e.label}**：\`${e.value}\``,
    )
    result = `${result.trimEnd()}\n\n### 真实凭据（本地自动填充，未经过 AI）\n${lines.join('\n')}`
  }

  return result
}

export function buildDetailItemSafeContext(item: ConfigItem): string {
  const safeFields = JSON.parse(
    buildSanitizedEditorMetadata({
      type: item.type,
      name: item.name,
      environment: item.environment,
      tags: item.tags,
      note: item.notes,
      ...(item.fields || {}),
    }),
  ) as Record<string, unknown>

  const secretPlaceholders = getAvailableSecretEntries(item).map((e) => `${e.label}: ${e.token}`)

  const contextObj: Record<string, unknown> = {
    ...safeFields,
    status: item.status,
    ...(secretPlaceholders.length > 0 ? { availableSecretPlaceholders: secretPlaceholders } : {}),
    ...(item.expiresAt ? { expiresAt: new Date(item.expiresAt).toISOString().slice(0, 10) } : {}),
    ...(item.rotationIntervalDays ? { rotationIntervalDays: item.rotationIntervalDays } : {}),
    ...(item.lastRotatedAt ? { lastRotatedAt: new Date(item.lastRotatedAt).toISOString().slice(0, 10) } : {}),
    ...(item.nextRotationAt ? { nextRotationAt: new Date(item.nextRotationAt).toISOString().slice(0, 10) } : {}),
  }

  return JSON.stringify(contextObj, null, 2)
}

export function buildDetailPromptPayload(
  mode: DetailAiMode,
  safeMetadataJson: string,
  options: { requestText?: string; subAction?: DetailHandoffSubAction } = {},
): string {
  const extra = options.requestText?.trim()
  if (mode === 'enrich') {
    return extra
      ? `User supplement:\n${extra}\n\nCurrent sanitized resource metadata:\n${safeMetadataJson}`
      : `Current sanitized resource metadata:\n${safeMetadataJson}`
  }
  if (mode === 'generate') {
    const goal = extra || 'Generate ready-to-use CLI / config / integration snippets using secret placeholders.'
    return `Generation request: ${goal}\n\nTarget resource metadata:\n${safeMetadataJson}`
  }
  if (mode === 'derive') {
    return `Derive a new related configuration item for: ${extra || 'related service on the same host/environment'}\n\nSource resource metadata:\n${safeMetadataJson}`
  }
  if (options.subAction === 'share') {
    return `Generate a clear, structured handoff brief for a teammate (include resource name, environment, host/port/URL/username, usage steps, and reference every placeholder from availableSecretPlaceholders verbatim such as {{PASSWORD}} or {{PRIVATE_KEY}} so the app can hydrate real credentials locally if the user chooses a full handoff copy). Keep it concise and practical in Markdown:\n\n${safeMetadataJson}`
  }
  return `Perform a security hygiene & zero-downtime key/credential rotation checklist tailored to this resource:\n\n${safeMetadataJson}`
}

export function buildDetailEnrichDiffItems(
  item: ConfigItem,
  suggestion: DetailEnrichSuggestion,
): DetailEnrichPatchItem[] {
  const diffs: DetailEnrichPatchItem[] = []

  if (suggestion.suggestedName && suggestion.suggestedName !== item.name) {
    diffs.push({
      id: 'top:name',
      kind: 'top',
      key: 'name',
      label: getFieldLabel('name') || '名称',
      oldValue: item.name || '',
      newValue: suggestion.suggestedName,
      rawValue: suggestion.suggestedName,
    })
  }

  if (suggestion.environment && suggestion.environment !== item.environment) {
    diffs.push({
      id: 'top:environment',
      kind: 'top',
      key: 'environment',
      label: '使用环境',
      oldValue: item.environment || '',
      newValue: suggestion.environment,
      rawValue: suggestion.environment,
    })
  }

  if (suggestion.tags && suggestion.tags.length > 0) {
    const prevTags = (item.tags || []).join(', ')
    const nextTags = suggestion.tags.join(', ')
    if (prevTags !== nextTags) {
      diffs.push({
        id: 'top:tags',
        kind: 'top',
        key: 'tags',
        label: '标签',
        oldValue: prevTags,
        newValue: nextTags,
        rawValue: suggestion.tags,
      })
    }
  }

  if (suggestion.rotationIntervalDays && suggestion.rotationIntervalDays !== item.rotationIntervalDays) {
    diffs.push({
      id: 'top:rotationIntervalDays',
      kind: 'top',
      key: 'rotationIntervalDays',
      label: '轮换周期(天)',
      oldValue: item.rotationIntervalDays ? String(item.rotationIntervalDays) : '',
      newValue: String(suggestion.rotationIntervalDays),
      rawValue: suggestion.rotationIntervalDays,
    })
  }

  if (suggestion.notesSuggestion && suggestion.notesSuggestion !== (item.notes || '').trim()) {
    diffs.push({
      id: 'top:notes',
      kind: 'top',
      key: 'notes',
      label: '说明',
      oldValue: item.notes ? `${item.notes.slice(0, 40)}...` : '',
      newValue: suggestion.notesSuggestion,
      rawValue: suggestion.notesSuggestion,
    })
  }

  if (suggestion.fieldPatches) {
    const existingFields = item.fields || {}
    for (const [key, value] of Object.entries(suggestion.fieldPatches)) {
      if (!ALLOWED_SAFE_PATCH_FIELDS.has(key)) continue
      const cleanStr = String(value).trim()
      if (!cleanStr) continue
      const oldVal = existingFields[key] !== undefined && existingFields[key] !== null ? String(existingFields[key]).trim() : ''
      if (oldVal === cleanStr) continue
      diffs.push({
        id: `field:${key}`,
        kind: 'field',
        key,
        label: getFieldLabel(key as keyof ParsedPasteDraftFields) || key,
        oldValue: oldVal,
        newValue: cleanStr,
        rawValue: value,
      })
    }
  }

  return diffs
}

export function buildConfigItemPatchFromSelection(
  item: ConfigItem,
  diffItems: DetailEnrichPatchItem[],
  selectedIds: Set<string>,
): Partial<ConfigItem> {
  const patch: Partial<ConfigItem> = {}
  const fieldPatch: ConfigItem['fields'] = {}
  let hasFieldPatch = false

  for (const entry of diffItems) {
    if (!selectedIds.has(entry.id)) continue
    if (entry.kind === 'top') {
      ;(patch as Record<string, unknown>)[entry.key] = entry.rawValue
    } else if (ALLOWED_SAFE_PATCH_FIELDS.has(entry.key)) {
      fieldPatch[entry.key] = entry.rawValue as ConfigItem['fields'][string]
      hasFieldPatch = true
    }
  }

  if (hasFieldPatch) {
    patch.fields = {
      ...(item.fields || {}),
      ...fieldPatch,
    }
  }

  return patch
}

export function toEditorPrefillFromDerived(derived: DerivedConfigDraft): Record<string, unknown> {
  return {
    type: derived.type as ConfigType,
    name: derived.name,
    environment: derived.environment || 'production',
    tags: derived.tags || [],
    ...(derived.note ? { note: derived.note } : {}),
    ...derived.fields,
  }
}

export async function enrichDetailItemWithAi(input: {
  item: ConfigItem
  supplement?: string
  provider: AiProviderProfile
  apiKey?: string
  redactSecrets?: boolean
  redactInfrastructure?: boolean
  preparedRedaction?: RedactionResult
}): Promise<DetailEnrichSuggestion> {
  const safeJson = buildDetailItemSafeContext(input.item)
  const rawPrompt = buildDetailPromptPayload('enrich', safeJson, { requestText: input.supplement })
  const redaction =
    input.preparedRedaction ??
    redactPastedText(rawPrompt, {
      enabled: input.redactSecrets !== false,
      redactInfrastructure: Boolean(input.redactInfrastructure),
    })

  const output = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey || undefined,
    model: input.provider.model,
    system: ENRICH_SYSTEM_PROMPT,
    prompt: redaction.redactedText,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.25,
    maxTokens: 1000,
  })

  const parsed = DetailEnrichSchema.parse(extractJsonFromAiResponse(output.content))
  return redaction.applied ? restoreRedactedValue(parsed, redaction.tokens) : parsed
}

export async function deriveRelatedConfigWithAi(input: {
  item: ConfigItem
  requestText: string
  provider: AiProviderProfile
  apiKey?: string
  redactSecrets?: boolean
  redactInfrastructure?: boolean
  preparedRedaction?: RedactionResult
}): Promise<DerivedConfigDraft> {
  const safeJson = buildDetailItemSafeContext(input.item)
  const rawPrompt = buildDetailPromptPayload('derive', safeJson, { requestText: input.requestText })
  const redaction =
    input.preparedRedaction ??
    redactPastedText(rawPrompt, {
      enabled: input.redactSecrets !== false,
      redactInfrastructure: Boolean(input.redactInfrastructure),
    })

  const output = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey || undefined,
    model: input.provider.model,
    system: DERIVE_SYSTEM_PROMPT,
    prompt: redaction.redactedText,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.25,
    maxTokens: 1000,
  })

  const parsed = DerivedConfigSchema.parse(extractJsonFromAiResponse(output.content))
  return redaction.applied ? restoreRedactedValue(parsed, redaction.tokens) : parsed
}

export async function runDetailTextAiAction(input: {
  mode: 'generate' | 'handoff'
  subAction?: DetailHandoffSubAction
  item: ConfigItem
  requestText?: string
  provider: AiProviderProfile
  apiKey?: string
  redactSecrets?: boolean
  redactInfrastructure?: boolean
  preparedRedaction?: RedactionResult
}): Promise<string> {
  const safeJson = buildDetailItemSafeContext(input.item)
  const rawPrompt = buildDetailPromptPayload(input.mode, safeJson, {
    requestText: input.requestText,
    subAction: input.subAction,
  })
  const redaction =
    input.preparedRedaction ??
    redactPastedText(rawPrompt, {
      enabled: input.redactSecrets !== false,
      redactInfrastructure: Boolean(input.redactInfrastructure),
    })

  const output = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey || undefined,
    model: input.provider.model,
    system: DETAIL_AI_SYSTEM_PROMPT,
    prompt: redaction.redactedText,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.25,
    maxTokens: 1300,
  })

  return redaction.applied ? restoreRedactedText(output.content, redaction.tokens).trim() : output.content.trim()
}
