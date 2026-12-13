import { z } from 'zod'
import type { FoundCredentialFile } from '@/platform/host/types'
import { aiService } from '@/services/ai-service'
import type { ConfigEnvironment, ConfigItem, ConfigType } from '@/stores/devWorkspace'
import type { AiProviderProfile } from '@/types/ai'
import { buildConfigPayload, type ConfigDraftPayload } from '../dev-workspace/devWorkspaceSchema'
import { extractJsonFromAiResponse } from '../dev-workspace/paste-recognition/ai-parser'
import { redactPastedText, restoreRedactedValue } from '../dev-workspace/paste-recognition/paste-redactor'
import { buildImportReviewItems } from './review'
import type { ImportDraft, ImportReviewItem } from './types'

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

const SAFE_METADATA_KEYS = new Set([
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
])

const SuggestionSchema = z.object({
  index: z.number().int().min(0),
  suggestedType: z.enum(CONFIG_TYPES).optional(),
  suggestedName: z.string().trim().min(1).optional(),
  environment: z.enum(ENVIRONMENTS).optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  reason: z.string().trim().optional(),
})

const ResponseSchema = z.object({
  suggestions: z.array(SuggestionSchema),
})

export type AiImportSuggestion = z.infer<typeof SuggestionSchema>

const SYSTEM_PROMPT = `You are a configuration taxonomy assistant for Nokuo Desktop.
You receive a sanitized JSON list of imported items or scanned local config filenames (with ALL passwords, private keys, and secrets stripped).
For each item index, improve its readability and classification:
- "suggestedType": one of "database" | "server" | "panel" | "account" | "website" | "apikey" | "aiprovider" | "platform" | "devaccess" (only change if clearly misclassified)
- "suggestedName": concise human-readable title in the language of the item (or Chinese/English technical standard, e.g. "生产 MySQL 主库" or "OpenAI API Key")
- "environment": "production" | "staging" | "testing" | "development" | "other"
- "tags": up to 3 short lowercase tags
- "reason": short explanation in Chinese

Rules:
- NEVER alter or drop __NOKUO_*__ placeholders if any appear in host/username/names.
- Return ONLY valid JSON matching: { "suggestions": [ ... ] }.
- Only include items where you can add or improve at least one field.`

export function buildSanitizedReviewMetadata(items: ImportReviewItem[]): string {
  const payload = items
    .map((item, index) => {
      if (!item.draft) return null
      const safeFields: Record<string, string | number> = {}
      const fields = item.draft.fields || {}
      for (const [key, val] of Object.entries(fields)) {
        if (!SAFE_METADATA_KEYS.has(key)) continue
        if (/pass|secret|key|token|credential|private/i.test(key)) continue
        if (val === null || val === undefined || val === '') continue
        if (typeof val === 'string' || typeof val === 'number') {
          safeFields[key] = val
        }
      }
      return {
        index,
        currentType: item.draft.type,
        name: item.draft.name,
        environment: item.draft.environment,
        tags: item.draft.tags,
        sourceLabel: item.sourceLabel,
        fieldKeys: item.providedFields,
        metadata: safeFields,
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

  return JSON.stringify(payload, null, 2)
}

export function buildSanitizedScanMetadata(files: FoundCredentialFile[]): string {
  const payload = files.map((file, index) => ({
    index,
    name: file.name,
    group: file.group,
    hintType: file.hintType,
    compactPath: file.path.replace(/^\/Users\/[^/]+/, '~').replace(/^\/home\/[^/]+/, '~'),
  }))
  return JSON.stringify(payload, null, 2)
}

export async function classifySanitizedBatchWithAi(input: {
  rawMetadataJson: string
  provider: AiProviderProfile
  apiKey?: string
  preparedRedaction?: ReturnType<typeof redactPastedText>
}): Promise<Map<number, AiImportSuggestion>> {
  const redaction =
    input.preparedRedaction ??
    redactPastedText(input.rawMetadataJson, {
      enabled: true,
      redactInfrastructure: false,
    })

  const response = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey,
    model: input.provider.model,
    system: SYSTEM_PROMPT,
    prompt: `Classify and normalize these metadata entries:\n\n${redaction.redactedText}`,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.1,
    maxTokens: 2048,
  })

  const parsedJson = extractJsonFromAiResponse(response.content)
  const envelope = Array.isArray(parsedJson) ? { suggestions: parsedJson } : parsedJson
  const validated = ResponseSchema.parse(envelope)

  const resultMap = new Map<number, AiImportSuggestion>()
  for (const rawSuggestion of validated.suggestions) {
    const restored = restoreRedactedValue(rawSuggestion, redaction.tokens)
    resultMap.set(restored.index, restored)
  }
  return resultMap
}

export function applyAiSuggestionToReviewItem(
  item: ImportReviewItem,
  suggestion: AiImportSuggestion,
  existingItems: ConfigItem[],
): ImportReviewItem {
  if (!item.draft) return item

  const currentDraft = item.draft
  const targetType: ConfigType = suggestion.suggestedType ?? currentDraft.type
  const typeChanged = targetType !== currentDraft.type

  const mergedTags = suggestion.tags?.length
    ? Array.from(new Set([...(currentDraft.tags || []), ...suggestion.tags]))
    : currentDraft.tags

  const mergedEnvironment: ConfigEnvironment = suggestion.environment ?? currentDraft.environment
  const nextName = suggestion.suggestedName?.trim() || currentDraft.name

  // 重新构建 draft 时原样保留 fields（包含密码、私钥等所有敏感值），绝不丢弃凭据
  const candidateInput: Record<string, unknown> = {
    ...currentDraft.fields,
    ...currentDraft,
    type: targetType,
    name: nextName,
    environment: mergedEnvironment,
    tags: mergedTags,
    ...(typeChanged ? { templateId: undefined, categoryId: undefined } : {}),
  }

  let nextPayload: ConfigDraftPayload | null = buildConfigPayload(candidateInput) ?? null
  if (!nextPayload) {
    // 若跨类型重建失败，回退为保留原类型仅应用名称/环境/标签
    nextPayload = {
      ...currentDraft,
      name: nextName,
      environment: mergedEnvironment,
      tags: mergedTags,
    }
  } else if (typeChanged) {
    // 确保原有敏感字段不会因为新模板字段集合不同而意外丢失
    nextPayload = {
      ...nextPayload,
      fields: {
        ...currentDraft.fields,
        ...nextPayload.fields,
      },
    }
  }

  const rebuiltDraft: ImportDraft = {
    id: item.id,
    sourceKind: item.sourceKind,
    sourceLabel: item.sourceLabel,
    source: item.source,
    targetType: nextPayload.type,
    targetTemplateId: nextPayload.templateId,
    draft: nextPayload,
    providedFields: item.providedFields,
    warnings: [],
  }

  const [rebuilt] = buildImportReviewItems([rebuiltDraft], existingItems)
  return {
    ...rebuilt,
    resolution: item.resolution,
    targetItemId: item.targetItemId,
  }
}
