import { z } from 'zod'
import { aiService } from '@/services/ai-service'
import type { ConfigEnvironment, ConfigType } from '@/stores/devWorkspace'
import type { AiProviderProfile } from '@/types/ai'
import { extractJsonFromAiResponse } from './paste-recognition/ai-parser'
import { redactPastedText, restoreRedactedValue } from './paste-recognition/paste-redactor'
import { getFieldLabel } from './paste-recognition/dictionaries'
import type { ParsedPasteDraftFields } from './paste-recognition'

const ENVIRONMENTS = ['production', 'staging', 'testing', 'development', 'other'] as const

const SAFE_EDITOR_METADATA_KEYS = [
  'type',
  'name',
  'environment',
  'tags',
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
  'note',
] as const

const IGNORED_PATCH_KEYS = new Set(['id', 'createdAt', 'updatedAt', 'workspaceId', 'projectId', 'templateId', 'categoryId'])
const SENSITIVE_FIELD_KEYS = new Set(['password', 'privateKey', 'apiKey', 'key', 'secret', 'mfaNote', 'passphrase'])

const MetadataOptimizeSchema = z.object({
  suggestedName: z.string().trim().min(1).optional(),
  environment: z.enum(ENVIRONMENTS).optional(),
  tags: z.array(z.string().trim().min(1)).max(5).optional(),
  noteSuggestion: z.string().trim().min(1).optional(),
  missingHints: z.array(z.string().trim().min(1)).max(4).optional(),
  reason: z.string().trim().optional(),
})

export type EditorMetadataSuggestion = z.infer<typeof MetadataOptimizeSchema>

export interface FormPatchEntry {
  key: string
  label: string
  currentValue: unknown
  nextValue: unknown
  isEmptyInCurrent: boolean
  isSensitive: boolean
}

const OPTIMIZE_SYSTEM_PROMPT = `You are a configuration naming and hygiene assistant inside Nokuo Desktop.
You receive sanitized JSON metadata for a single developer resource item (ALL passwords, private keys, API keys, and tokens have been stripped).
Improve its naming and taxonomy without inventing credentials:
- "suggestedName": concise, clear human-readable name in the item's language (e.g. "生产 MySQL 主库" or "Stripe Live Webhook")
- "environment": one of "production" | "staging" | "testing" | "development" | "other"
- "tags": array of 1 to 4 concise lowercase tags
- "noteSuggestion": optional brief 1-2 sentence operational note (only when existing note is empty or vague)
- "missingHints": optional array of 1 to 3 short Chinese reminders if key operational metadata looks missing (e.g. missing port or purpose note)
- "reason": brief 1-sentence Chinese explanation

Rules:
- NEVER alter or drop __NOKUO_*__ placeholders if present.
- Return ONLY valid JSON matching the schema above.`

function isMeaningfulValue(val: unknown): boolean {
  if (val === undefined || val === null) return false
  if (typeof val === 'string') return val.trim().length > 0
  if (Array.isArray(val)) return val.length > 0
  if (typeof val === 'object') return Object.keys(val as Record<string, unknown>).length > 0
  return true
}

function areValuesEqual(a: unknown, b: unknown): boolean {
  if (!isMeaningfulValue(a) && !isMeaningfulValue(b)) return true
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, idx) => String(v) === String(b[idx]))
  }
  return String(a ?? '').trim() === String(b ?? '').trim()
}

export function buildSanitizedEditorMetadata(formData: Record<string, unknown>): string {
  const safe: Record<string, unknown> = {}
  for (const key of SAFE_EDITOR_METADATA_KEYS) {
    const val = formData[key]
    if (isMeaningfulValue(val)) {
      safe[key] = key === 'note' && typeof val === 'string' ? val.slice(0, 600) : val
    }
  }
  return JSON.stringify(safe, null, 2)
}

export function computeFormPatchEntries(
  currentForm: Record<string, unknown>,
  nextDraft: Record<string, unknown>,
  options: { preserveType?: boolean } = {},
): FormPatchEntry[] {
  const entries: FormPatchEntry[] = []

  for (const [key, nextVal] of Object.entries(nextDraft)) {
    if (IGNORED_PATCH_KEYS.has(key)) continue
    if (options.preserveType && key === 'type') continue
    if (!isMeaningfulValue(nextVal)) continue
    if (key === 'metadata' && typeof nextVal === 'object' && !Array.isArray(nextVal)) {
      continue
    }

    const currentVal = currentForm[key]
    if (areValuesEqual(currentVal, nextVal)) continue

    entries.push({
      key,
      label: getFieldLabel(key as keyof ParsedPasteDraftFields) || key,
      currentValue: currentVal,
      nextValue: nextVal,
      isEmptyInCurrent: !isMeaningfulValue(currentVal),
      isSensitive: SENSITIVE_FIELD_KEYS.has(key),
    })
  }

  return entries
}

export function applyFormPatchEntries(
  currentForm: Record<string, unknown>,
  entries: FormPatchEntry[],
  onlyFillEmpty: boolean,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  for (const entry of entries) {
    if (onlyFillEmpty && !entry.isEmptyInCurrent) continue
    patch[entry.key] = entry.nextValue
  }
  return {
    ...currentForm,
    ...patch,
  }
}

export async function optimizeEditorMetadataWithAi(input: {
  formData: Record<string, unknown>
  provider: AiProviderProfile
  apiKey?: string
  redactSecrets?: boolean
  redactInfrastructure?: boolean
  rawJsonPayload?: string
}): Promise<EditorMetadataSuggestion> {
  const rawPayload = input.rawJsonPayload ?? buildSanitizedEditorMetadata(input.formData)
  const redaction = redactPastedText(rawPayload, {
    enabled: input.redactSecrets !== false,
    redactInfrastructure: Boolean(input.redactInfrastructure),
  })

  const output = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey || undefined,
    model: input.provider.model,
    system: OPTIMIZE_SYSTEM_PROMPT,
    prompt: redaction.redactedText,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.2,
    maxTokens: 700,
  })

  const parsedJson = extractJsonFromAiResponse(output.content)
  const validated = MetadataOptimizeSchema.parse(parsedJson)
  return redaction.applied ? restoreRedactedValue(validated, redaction.tokens) : validated
}

export function normalizeEnvironmentSuggestion(env?: ConfigEnvironment): ConfigEnvironment | undefined {
  if (!env) return undefined
  return ENVIRONMENTS.includes(env) ? env : undefined
}

export function inferCurrentEditorType(formData: Record<string, unknown>): ConfigType | undefined {
  const t = formData.type
  return typeof t === 'string' && t.trim() ? (t as ConfigType) : undefined
}
