import type { ConfigItem } from '@/stores/devWorkspace'
import { getProviderOption } from './platformConfig'
import { getConfigTypeLabel, type WorkspaceFilterMode } from './labels'
import { getConfigTemplate } from './templates'

function toText(value: unknown) {
  return String(value ?? '').trim()
}

/** 运行时配置项只读取迁移后的 canonical fields 字典。 */
export function readItemValue(item: ConfigItem, key: string): unknown {
  const fields = item.fields as Record<string, unknown> | undefined
  if (fields && Object.prototype.hasOwnProperty.call(fields, key)) {
    return fields[key]
  }
  return undefined
}

export function getConfigLastActivityAt(item: ConfigItem, localLastUsedAt?: number) {
  return localLastUsedAt || item.lastAccessedAt || item.updatedAt || item.createdAt
}

export function hasRelatedDocs(item: ConfigItem, existingDocIds?: Set<string>) {
  const ids = item.relatedDocIds || []
  if (ids.length === 0) return false
  if (!existingDocIds) return true
  return ids.some((id) => existingDocIds.has(id))
}

export function getConfigSearchText(item: ConfigItem, relatedDocLabels?: Map<string, string>) {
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
    if (!field.secret) {
      const value = readItemValue(item, field.key)
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        parts.push(String(value))
      }
    }
  }

  const declaredKeys = new Set((template?.fields || []).map((field) => field.key))
  for (const [key, value] of Object.entries(item.fields || {})) {
    if (key === 'metadata') {
      const metadata = value as Record<string, unknown> | undefined
      if (metadata) {
        for (const metaValue of Object.values(metadata)) {
          if (typeof metaValue === 'string') parts.push(metaValue)
        }
      }
      continue
    }
    if (declaredKeys.has(key)) continue
    if (typeof value === 'string' || typeof value === 'number') parts.push(String(value))
  }

  if (item.type === 'platform') {
    const platformType = String(readItemValue(item, 'platformType') || '')
    const providerValue = String(readItemValue(item, 'provider') || '')
    parts.push(platformType)
    parts.push(String(getProviderOption(platformType, providerValue)?.label || providerValue || ''))
  }

  if (item.relatedDocIds?.length) {
    parts.push(...item.relatedDocIds)
    if (relatedDocLabels) {
      for (const id of item.relatedDocIds) {
        const label = relatedDocLabels.get(id)
        if (label) parts.push(label)
      }
    }
  }

  return parts.filter(Boolean).join(' ').toLocaleLowerCase()
}

export function matchesConfigSearch(item: ConfigItem, query: string, relatedDocLabels?: Map<string, string>) {
  const normalizedQuery = toText(query).toLocaleLowerCase()
  if (!normalizedQuery) return true
  return getConfigSearchText(item, relatedDocLabels).includes(normalizedQuery)
}

export function hasSecretContent(item: ConfigItem) {
  const template = getConfigTemplate(item.templateId)
  if (template?.fields.some((field) => field.secret && Boolean(readItemValue(item, field.key)))) {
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
      .filter((field) => field.secret)
      .map((field) => field.key),
  )

  if (!template) {
    ['password', 'privateKey', 'key', 'secret', 'apiKey', 'credential', 'content'].forEach((key) => secretKeys.add(key))
  }

  if (scan(item.fields || {}, secretKeys)) return true

  const metadata = item.fields?.metadata as Record<string, unknown> | undefined
  if (metadata) {
    if (template?.formType === 'platform') {
      const platformType = String(readItemValue(item, 'platformType') || '')
      const providerValue = String(readItemValue(item, 'provider') || '')
      const provider = platformType ? getProviderOption(platformType, providerValue) : undefined
      const metaSecretKeys = new Set(
        (provider?.fields || []).filter((field) => field.type === 'password').map((field) => field.key),
      )
      if (scan(metadata, metaSecretKeys)) return true
    }
    if (Object.values(metadata).some((value) => typeof value === 'string' && value)) {
      if (!template) return true
    }
  }

  return false
}

export function filterWorkspaceItems(
  items: ConfigItem[],
  query: string,
  mode: WorkspaceFilterMode,
  existingDocIds?: Set<string>,
  relatedDocLabels?: Map<string, string>,
) {
  const filtered = items.filter((item) => matchesConfigSearch(item, query, relatedDocLabels))

  if (mode === 'docs') {
    return filtered.filter((item) => hasRelatedDocs(item, existingDocIds))
  }

  if (mode === 'secrets') {
    return filtered.filter((item) => hasSecretContent(item))
  }

  if (mode === 'recent') {
    return [...filtered].sort((a, b) => getConfigLastActivityAt(b) - getConfigLastActivityAt(a))
  }

  return filtered
}
