import { z } from 'zod'
import type { ConfigEnvironment, ConfigType } from '@/stores/devWorkspace'
import { aiService } from '@/services/ai-service'
import type { AiProviderProfile, AiUsage } from '@/types/ai'
import { finalizeDraftFields } from './draft-builder'
import { getFieldLabel, getTypeLabel } from './dictionaries'
import { redactPastedText, restoreRedactedValue, type RedactionResult } from './paste-redactor'
import type {
  AccessType,
  AccountType,
  DbType,
  PanelType,
  ServerType,
  WebsiteType,
} from '../templates/types'
import type {
  ParsedPasteDraftFields,
  ParsedPasteField,
  PasteRecognitionResult,
} from './types'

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

const OptionalTextSchema = z.union([z.string(), z.number(), z.null(), z.undefined()]).transform((val) => {
  if (val === null || val === undefined) return undefined
  const text = String(val).trim()
  return text.length > 0 ? text : undefined
})

const AiParsedItemSchema = z.object({
  type: z.enum(CONFIG_TYPES),
  confidence: z.number().min(0).max(100).optional(),
  reason: OptionalTextSchema,
  environment: z.enum(ENVIRONMENTS).nullable().optional(),
  expiresAt: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional(),
  tags: z.array(z.string()).nullable().optional(),
  fields: z
    .object({
      name: OptionalTextSchema,
      dbType: OptionalTextSchema,
      serverType: OptionalTextSchema,
      authType: OptionalTextSchema,
      panelType: OptionalTextSchema,
      accountType: OptionalTextSchema,
      websiteType: OptionalTextSchema,
      platformType: OptionalTextSchema,
      accessType: OptionalTextSchema,
      host: OptionalTextSchema,
      port: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional(),
      database: OptionalTextSchema,
      username: OptionalTextSchema,
      password: OptionalTextSchema,
      privateKey: OptionalTextSchema,
      url: OptionalTextSchema,
      loginUrl: OptionalTextSchema,
      consoleUrl: OptionalTextSchema,
      endpoint: OptionalTextSchema,
      provider: OptionalTextSchema,
      key: OptionalTextSchema,
      apiKey: OptionalTextSchema,
      secret: OptionalTextSchema,
      content: OptionalTextSchema,
      systemName: OptionalTextSchema,
      mfaNote: OptionalTextSchema,
      note: OptionalTextSchema,
      metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    })
    .passthrough(),
})

const AiResponseEnvelopeSchema = z.object({
  items: z.array(AiParsedItemSchema).min(1),
})

export type AiParsedItem = z.infer<typeof AiParsedItemSchema>

export interface AiPasteParseInput {
  rawText: string
  provider: AiProviderProfile
  apiKey?: string
  hintType?: ConfigType
  redact?: boolean
  redactInfrastructure?: boolean
  /** 若调用方已完成预览脱敏，可直接传入避免重复分配占位符 */
  preparedRedaction?: RedactionResult
}

export interface AiPasteParseOutput {
  items: PasteRecognitionResult[]
  primary: PasteRecognitionResult
  redaction: RedactionResult
  usage?: AiUsage | null
}

const SYSTEM_PROMPT = `You are a developer configuration & credential parser for Nokuo Desktop.
Extract structured configuration items from messy pasted snippets (URLs, .env files, JSON, YAML, SSH commands, chat messages, connection strings, invoices/panels, mixed multi-item text).

SECURITY / PLACEHOLDER RULE:
- Input text may contain redaction placeholders matching __NOKUO_<CATEGORY>_<N>__ (for example __NOKUO_PASS_1__, __NOKUO_SECRET_1__, __NOKUO_PEM_KEY_1__, __NOKUO_HOST_1__, __NOKUO_USER_1__, __NOKUO_PORT_1__, __NOKUO_IP_1__).
- NEVER alter, shorten, explain away, or drop placeholders. Copy every __NOKUO_*__ token verbatim into the appropriate output field.

OUTPUT FORMAT:
Return ONLY valid JSON with no markdown commentary outside the JSON object:
{
  "items": [
    {
      "type": "database" | "server" | "panel" | "account" | "website" | "apikey" | "aiprovider" | "platform" | "devaccess",
      "confidence": 0-100,
      "reason": "short concise reason in Chinese",
      "environment": "production" | "staging" | "testing" | "development" | "other",
      "expiresAt": "YYYY-MM-DD" or null,
      "tags": ["optional-tag"],
      "fields": {
        "name": "human readable title",
        "dbType": "mysql|postgresql|mongodb|redis|sqlite|oracle|sqlserver|clickhouse|elasticsearch|mariadb|other",
        "serverType": "ssh|rdp|vnc|ftp|sftp|other",
        "authType": "password|key",
        "panelType": "bt|1panel|cpanel|plesk|nginx|traefik|caddy|k8s|docker|other",
        "accountType": "backend|database_web|mail|admin|domain|cloud|other",
        "websiteType": "production|staging|docs|monitor|repo|other",
        "platformType": "social|payment|cloud|push|sms|analytics|other",
        "accessType": "git|npm|pypi|docker|maven|webhook|sso|other",
        "host": "hostname or ip",
        "port": 3306,
        "database": "db name",
        "username": "user",
        "password": "password or placeholder",
        "privateKey": "PEM private key or placeholder",
        "url": "primary URL / connection endpoint",
        "loginUrl": "login page URL",
        "consoleUrl": "console URL",
        "endpoint": "API base URL",
        "provider": "vendor/service name (e.g. OpenAI, DeepSeek, Aliyun, GitHub, WeChat)",
        "apiKey": "API key / token",
        "key": "access key id / public key",
        "secret": "secret key / app secret",
        "content": "default model / extra config snippet",
        "systemName": "system display name",
        "mfaNote": "2FA/MFA hint",
        "note": "extra details such as expiry hints, whitelist IPs, backup codes, extra notes"
      }
    }
  ]
}

CLASSIFICATION RULES:
- Use "database" for MySQL/Postgres/Redis/MongoDB/ClickHouse/ES connections and DSNs.
- Use "server" for SSH/VPS/RDP hosts, root logins, PEM private keys.
- Use "aiprovider" when LLM APIs/base URLs/model IDs appear (OpenAI, Anthropic, DeepSeek, Qwen, Moonshot, Zhipu, OpenRouter, Ollama).
- Use "apikey" for general API keys, accessKeyId/secretKey pairs, webhook secrets, third-party tokens.
- Use "platform" for open platforms (WeChat/Alipay/AppStore/Cloud/Push/SMS) with appId/appSecret.
- Use "devaccess" for Git/npm/PyPI/Docker Registry credentials or tokens.
- Use "panel" for server control panels (宝塔/BT, 1Panel, cPanel, Grafana, Portainer, Nacos).
- Use "account" for admin/web backend/email logins with username + password.
- Use "website" for plain URLs/bookmarks without credentials.
- If the pasted text clearly contains multiple distinct services (e.g. both a MySQL DB and a Redis instance or SSH + DB), split them into separate entries inside "items". Otherwise return 1 item.
- Only include fields that are present or clearly implied; omit empty strings.`

export function extractJsonFromAiResponse(rawContent: string): unknown {
  const trimmed = rawContent.trim()
  if (!trimmed) {
    throw new Error('AI_EMPTY_RESPONSE')
  }

  // 1. 直接 JSON 解析
  try {
    return JSON.parse(trimmed)
  } catch {
    // continue
  }

  // 2. 提取 ```json ... ``` 或 ``` ... ``` 代码块
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fencedMatch?.[1]) {
    try {
      return JSON.parse(fencedMatch[1].trim())
    } catch {
      // continue
    }
  }

  // 3. 回退到首尾大括号 / 方括号区间
  const firstObj = trimmed.indexOf('{')
  const lastObj = trimmed.lastIndexOf('}')
  if (firstObj !== -1 && lastObj > firstObj) {
    return JSON.parse(trimmed.slice(firstObj, lastObj + 1))
  }

  const firstArr = trimmed.indexOf('[')
  const lastArr = trimmed.lastIndexOf(']')
  if (firstArr !== -1 && lastArr > firstArr) {
    return JSON.parse(trimmed.slice(firstArr, lastArr + 1))
  }

  throw new Error('AI_INVALID_JSON_RESPONSE')
}

function parseExpiresAtMs(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // 10 位秒级时间戳转毫秒
    return value < 1_000_000_000_000 ? value * 1000 : value
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return undefined
    if (/^\d{10,13}$/.test(trimmed)) {
      const num = Number(trimmed)
      return num < 1_000_000_000_000 ? num * 1000 : num
    }
    const parsed = Date.parse(trimmed)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return undefined
}

function normalizePortValue(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.trunc(value)
  }
  if (typeof value === 'string') {
    const num = Number(value.trim())
    if (Number.isFinite(num) && num > 0 && num <= 65535) {
      return Math.trunc(num)
    }
  }
  return undefined
}

const PREVIEW_FIELD_KEYS: Array<keyof ParsedPasteDraftFields> = [
  'name',
  'provider',
  'host',
  'port',
  'database',
  'username',
  'password',
  'privateKey',
  'apiKey',
  'key',
  'secret',
  'url',
  'loginUrl',
  'consoleUrl',
  'endpoint',
  'content',
  'systemName',
  'mfaNote',
  'note',
]

export function mapAiItemToRecognitionResult(
  rawItem: AiParsedItem,
  rawText: string,
  tokens: Record<string, string>,
  fallbackItemsCount: number,
): PasteRecognitionResult & { isAiParsed?: boolean; itemSummary?: string } {
  const restored = restoreRedactedValue(rawItem, tokens)
  const rawFields = restored.fields ?? {}

  const fields: ParsedPasteDraftFields & {
    environment?: ConfigEnvironment
    expiresAt?: number
    tags?: string[]
  } = {
    metadata: {},
  }

  const copyStringField = (key: keyof ParsedPasteDraftFields) => {
    const val = (rawFields as Record<string, unknown>)[key]
    if (typeof val === 'string' && val.trim()) {
      ;(fields as Record<string, unknown>)[key] = val.trim()
    }
  }

  copyStringField('name')
  copyStringField('host')
  copyStringField('database')
  copyStringField('username')
  copyStringField('password')
  copyStringField('privateKey')
  copyStringField('url')
  copyStringField('loginUrl')
  copyStringField('consoleUrl')
  copyStringField('endpoint')
  copyStringField('provider')
  copyStringField('key')
  copyStringField('apiKey')
  copyStringField('secret')
  copyStringField('content')
  copyStringField('systemName')
  copyStringField('mfaNote')
  copyStringField('note')

  if (typeof rawFields.dbType === 'string' && rawFields.dbType.trim()) {
    fields.dbType = rawFields.dbType.trim() as DbType
  }
  if (typeof rawFields.serverType === 'string' && rawFields.serverType.trim()) {
    fields.serverType = rawFields.serverType.trim() as ServerType
  }
  if (rawFields.authType === 'key' || rawFields.authType === 'password') {
    fields.authType = rawFields.authType
  }
  if (typeof rawFields.panelType === 'string' && rawFields.panelType.trim()) {
    fields.panelType = rawFields.panelType.trim() as PanelType
  }
  if (typeof rawFields.accountType === 'string' && rawFields.accountType.trim()) {
    fields.accountType = rawFields.accountType.trim() as AccountType
  }
  if (typeof rawFields.websiteType === 'string' && rawFields.websiteType.trim()) {
    fields.websiteType = rawFields.websiteType.trim() as WebsiteType
  }
  if (typeof rawFields.platformType === 'string' && rawFields.platformType.trim()) {
    fields.platformType = rawFields.platformType.trim() as ParsedPasteDraftFields['platformType']
  }
  if (typeof rawFields.accessType === 'string' && rawFields.accessType.trim()) {
    fields.accessType = rawFields.accessType.trim() as AccessType
  }

  const port = normalizePortValue(rawFields.port)
  if (port !== undefined) {
    fields.port = port
  }

  if (rawFields.metadata && typeof rawFields.metadata === 'object') {
    fields.metadata = Object.fromEntries(
      Object.entries(rawFields.metadata)
        .filter(([, v]) => v !== null && v !== undefined && String(v).trim().length > 0)
        .map(([k, v]) => [k, String(v).trim()]),
    )
  }

  if (restored.environment) {
    fields.environment = restored.environment
  }
  const expiresAt = parseExpiresAtMs(restored.expiresAt)
  if (expiresAt !== undefined) {
    fields.expiresAt = expiresAt
  }
  if (Array.isArray(restored.tags) && restored.tags.length > 0) {
    fields.tags = Array.from(new Set(restored.tags.map((tag) => tag.trim()).filter(Boolean)))
  }

  finalizeDraftFields(fields, restored.type)

  const confidence = Math.round(restored.confidence ?? 90)
  const previewFields: ParsedPasteField[] = []
  for (const key of PREVIEW_FIELD_KEYS) {
    const val = fields[key]
    if (val === undefined || val === null || val === '') continue
    previewFields.push({
      key,
      label: getFieldLabel(key),
      value: String(val),
      source: 'json',
      confidence,
    })
  }

  return {
    suggestedType: restored.type,
    confidence,
    reason:
      restored.reason ||
      (fallbackItemsCount > 1
        ? `AI 识别为第 ${fallbackItemsCount} 项 (${getTypeLabel(restored.type)})`
        : `AI 识别为 ${getTypeLabel(restored.type)}`),
    fields,
    previewFields,
    leftoverLines: [],
    rawText,
    candidates: [
      {
        type: restored.type,
        confidence,
        score: confidence,
        reason: restored.reason || 'AI 语义识别',
      },
    ],
    warnings: [],
    isAiParsed: true,
    itemSummary: fields.name || getTypeLabel(restored.type),
  }
}

export function buildAiParseUserPrompt(textToSend: string, hintType?: ConfigType): string {
  const hintLine = hintType ? `Preferred/suggested fallback category hint (only if ambiguous): ${hintType}\n` : ''
  return `${hintLine}Parse the following developer snippet into Nokuo configuration JSON:\n\n---\n${textToSend}\n---`
}

export function parseAiModelJsonResponse(
  rawModelOutput: string,
  rawOriginalText: string,
  redactionTokens: Record<string, string>,
): { items: PasteRecognitionResult[]; primary: PasteRecognitionResult } {
  const jsonPayload = extractJsonFromAiResponse(rawModelOutput)
  const normalizedEnvelope = Array.isArray(jsonPayload) ? { items: jsonPayload } : jsonPayload
  const validated = AiResponseEnvelopeSchema.parse(normalizedEnvelope)

  const results = validated.items.map((item, idx) =>
    mapAiItemToRecognitionResult(item, rawOriginalText, redactionTokens, idx + 1),
  )

  return {
    items: results,
    primary: results[0],
  }
}

export async function parsePasteWithAi(input: AiPasteParseInput): Promise<AiPasteParseOutput> {
  const redaction =
    input.preparedRedaction ??
    redactPastedText(input.rawText, {
      enabled: input.redact !== false,
      redactInfrastructure: Boolean(input.redactInfrastructure),
    })

  const prompt = buildAiParseUserPrompt(redaction.redactedText, input.hintType)

  const response = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey,
    model: input.provider.model,
    system: SYSTEM_PROMPT,
    prompt,
    requiresKey: input.provider.requiresApiKey,
    temperature: input.provider.temperature ?? 0.1,
    maxTokens: input.provider.maxTokens ?? 2048,
  })

  const { items, primary } = parseAiModelJsonResponse(
    response.content,
    input.rawText,
    redaction.tokens,
  )

  return {
    items,
    primary,
    redaction,
    usage: response.usage,
  }
}
