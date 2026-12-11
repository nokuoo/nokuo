import { computed, isReactive, type ComputedRef } from 'vue'
import type { ConfigItem } from '@/stores/devWorkspace'
import { getProviderOption } from './platformConfig'
import { getConfigTypeLabel, type WorkspaceFilterMode, type WorkspaceSortMode } from './labels'
import { getConfigTemplate, isSensitiveTemplateField } from './templates'

export function normalizeConfigSearchQuery(query: string) {
  return String(query ?? '').trim().toLocaleLowerCase()
}

/** 运行时配置项只读取迁移后的 canonical fields 字典。 */
export function readItemValue(item: ConfigItem, key: string): unknown {
  const fields = item.fields as Record<string, unknown> | undefined
  if (fields && key in fields && Object.prototype.hasOwnProperty.call(fields, key)) {
    return fields[key]
  }
  return undefined
}

export function getConfigLastActivityAt(item: ConfigItem, localLastUsedAt?: number) {
  return localLastUsedAt || item.lastAccessedAt || item.updatedAt || item.createdAt
}

/** 从 Tiptap JSON 文档里抽取纯文本，用于搜索匹配 */
export function extractNotesText(notes?: string) {
  if (!notes) return ''
  try {
    const doc = JSON.parse(notes) as { text?: string; content?: unknown[] }
    const parts: string[] = []
    const walk = (node: any) => {
      if (!node || typeof node !== 'object') return
      if (typeof node.text === 'string') parts.push(node.text)
      if (Array.isArray(node.content)) node.content.forEach(walk)
    }
    walk(doc)
    return parts.join(' ')
  } catch {
    // notes 不是合法 JSON（例如纯文本），退化为原字符串
    return notes
  }
}

/** 条目是否有说明内容 */
export function hasNotes(item: ConfigItem) {
  return Boolean(extractNotesText(item.notes).trim())
}

/** 从说明中截取一段纯文本摘要，用于列表卡片 */
export function getNotesExcerpt(notes: string | undefined, maxLength = 80) {
  const text = extractNotesText(notes).replace(/\s+/g, ' ').trim()
  if (!text) return ''
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

export function getConfigSearchText(item: ConfigItem, notesText = extractNotesText(item.notes)) {
  const template = getConfigTemplate(item.templateId)
  const parts = [
    item.name,
    template?.name,
    template?.description,
    ...(template?.keywords || []),
    ...(template?.tags || []),
    getConfigTypeLabel(item.type),
    item.environment,
    ...item.tags,
  ]

  for (const field of template?.fields || []) {
    parts.push(field.label, ...(field.aliases || []))
    if (!isSensitiveTemplateField(field)) {
      const value = readItemValue(item, field.key)
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        parts.push(String(value))
      }
    }
  }

  if (item.type === 'platform') {
    const platformType = String(readItemValue(item, 'platformType') || template?.defaultValues?.platformType || '')
    const providerValue = String(readItemValue(item, 'provider') || '')
    const provider = getProviderOption(platformType, providerValue)
    const metadata = readItemValue(item, 'metadata') as Record<string, unknown> | undefined
    parts.push(platformType)
    parts.push(String(provider?.label || providerValue || ''))
    for (const field of provider?.fields || []) {
      parts.push(field.label, field.key, ...(field.aliases || []))
      const value = metadata?.[field.key]
      if (!isSensitiveTemplateField(field) && ['string', 'number', 'boolean'].includes(typeof value)) parts.push(String(value))
    }
  }

  if (notesText) parts.push(notesText)

  return parts.filter(Boolean).join(' ').toLocaleLowerCase()
}

export function matchesConfigSearch(item: ConfigItem, query: string) {
  const normalizedQuery = normalizeConfigSearchQuery(query)
  if (!normalizedQuery) return true
  return getConfigSearchText(item).includes(normalizedQuery)
}

export function getConfigSearchDocument(item: ConfigItem) {
  const notesText = extractNotesText(item.notes)
  return { text: getConfigSearchText(item, notesText), notesText }
}

export function createConfigSearchCache() {
  let entries = new WeakMap<ConfigItem, ComputedRef<ReturnType<typeof getConfigSearchDocument>>>()

  return {
    get(item: ConfigItem) {
      if (!isReactive(item)) return getConfigSearchDocument(item)
      let entry = entries.get(item)
      if (!entry) {
        entry = computed(() => getConfigSearchDocument(item))
        entries.set(item, entry)
      }
      return entry.value
    },
    clear() {
      entries = new WeakMap()
    },
  }
}

export function hasSecretContent(item: ConfigItem) {
  const template = getConfigTemplate(item.templateId)
  if (template?.fields.some((field) => isSensitiveTemplateField(field) && Boolean(readItemValue(item, field.key)))) {
    return true
  }

  const scan = (fields: Record<string, unknown>, secretKeys: Set<string>) => {
    for (const key of secretKeys) {
      const value = fields[key]
      if (typeof value === 'string' && value) return true
    }
    return false
  }

  const secretKeys = new Set(
    (template?.fields || [])
      .filter(isSensitiveTemplateField)
      .map((field) => field.key),
  )

  if (!template) {
    ['password', 'privateKey', 'key', 'secret', 'apiKey', 'credential', 'content'].forEach((key) => secretKeys.add(key))
  }

  if (scan(item.fields || {}, secretKeys)) return true

  const metadata = item.fields?.metadata as Record<string, unknown> | undefined
  if (metadata) {
    if (template?.formType === 'platform') {
      const platformType = String(readItemValue(item, 'platformType') || template.defaultValues?.platformType || '')
      const providerValue = String(readItemValue(item, 'provider') || '')
      const provider = platformType ? getProviderOption(platformType, providerValue) : undefined
      const metaSecretKeys = new Set(
        (provider?.fields || []).filter(isSensitiveTemplateField).map((field) => field.key),
      )
      if (scan(metadata, metaSecretKeys)) return true
      const knownKeys = new Set((provider?.fields || []).map((field) => field.key))
      if (Object.entries(metadata).some(([key, value]) => !knownKeys.has(key) && Boolean(value))) return true
    }
    if (Object.values(metadata).some((value) => typeof value === 'string' && value)) {
      if (!template) return true
    }
  }

  return false
}

/** 即将过期的排前面，无过期时间的排最后 */
function expiryRank(item: ConfigItem) {
  return item.expiresAt && item.expiresAt > 0 ? item.expiresAt : Number.POSITIVE_INFINITY
}

export function sortWorkspaceItems(
  items: ConfigItem[],
  mode: WorkspaceSortMode,
  getLastUsedAt?: (item: ConfigItem) => number | undefined,
) {
  const sorted = [...items]

  if (mode === 'name') {
    return sorted.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  }

  if (mode === 'created') {
    return sorted.sort((a, b) => b.createdAt - a.createdAt)
  }

  if (mode === 'recent') {
    const activity = (item: ConfigItem) => (
      getLastUsedAt?.(item) || getConfigLastActivityAt(item)
    )
    return sorted.sort((a, b) => activity(b) - activity(a))
  }

  if (mode === 'expiring') {
    return sorted.sort((a, b) => expiryRank(a) - expiryRank(b))
  }

  return sorted.sort((a, b) => b.updatedAt - a.updatedAt)
}

export function filterWorkspaceItems(
  items: ConfigItem[],
  query: string,
  mode: WorkspaceFilterMode,
  getSearchDocument = getConfigSearchDocument,
) {
  const normalized = normalizeConfigSearchQuery(query)
  const filtered = normalized
    ? items.filter((item) => getSearchDocument(item).text.includes(normalized))
    : [...items]

  if (mode === 'notes') {
    return filtered.filter((item) => normalized ? getSearchDocument(item).notesText.trim() : hasNotes(item))
  }

  if (mode === 'secrets') {
    return filtered.filter((item) => hasSecretContent(item))
  }

  if (mode === 'recent') {
    return [...filtered].sort((a, b) => getConfigLastActivityAt(b) - getConfigLastActivityAt(a))
  }

  return filtered
}
