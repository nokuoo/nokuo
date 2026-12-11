import type { ConfigFieldValue, ConfigStatus, ConfigType, DevWorkspaceData } from '@/stores/devWorkspace'

export const DEV_WORKSPACE_SCHEMA_VERSION = 3

const META_KEYS = new Set([
  'id',
  'name',
  'type',
  'templateId',
  'categoryId',
  'environment',
  'status',
  'tags',
  'expiresAt',
  'rotationIntervalDays',
  'lastRotatedAt',
  'nextRotationAt',
  'lifecycleEvents',
  'fields',
  'workspaceId',
  'projectId',
  'createdAt',
  'updatedAt',
  'lastAccessedAt',
  'notes',
])

const TEMPLATE_META: Record<string, { type: ConfigType; categoryId: string }> = {
  'project-website': { type: 'website', categoryId: 'project-entry' },
  'admin-panel': { type: 'panel', categoryId: 'project-entry' },
  'domain-dns': { type: 'website', categoryId: 'project-entry' },
  'tls-certificate': { type: 'devaccess', categoryId: 'project-entry' },
  'login-account': { type: 'account', categoryId: 'credentials' },
  'access-credential': { type: 'apikey', categoryId: 'credentials' },
  'oauth-application': { type: 'apikey', categoryId: 'credentials' },
  database: { type: 'database', categoryId: 'infrastructure' },
  server: { type: 'server', categoryId: 'infrastructure' },
  'cache-service': { type: 'database', categoryId: 'infrastructure' },
  'object-storage': { type: 'platform', categoryId: 'infrastructure' },
  'container-cluster': { type: 'server', categoryId: 'infrastructure' },
  'message-broker': { type: 'database', categoryId: 'infrastructure' },
  'ai-provider': { type: 'aiprovider', categoryId: 'external-services' },
  payment: { type: 'platform', categoryId: 'external-services' },
  messaging: { type: 'platform', categoryId: 'external-services' },
  'social-platform': { type: 'platform', categoryId: 'external-services' },
  observability: { type: 'platform', categoryId: 'external-services' },
  'map-service': { type: 'platform', categoryId: 'external-services' },
  'push-service': { type: 'platform', categoryId: 'external-services' },
  'captcha-service': { type: 'platform', categoryId: 'external-services' },
  webhook: { type: 'apikey', categoryId: 'external-services' },
  'git-repository': { type: 'devaccess', categoryId: 'delivery' },
  cicd: { type: 'devaccess', categoryId: 'delivery' },
  registry: { type: 'devaccess', categoryId: 'delivery' },
  'environment-config': { type: 'devaccess', categoryId: 'delivery' },
  'ssh-config': { type: 'devaccess', categoryId: 'delivery' },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function toNumber(value: unknown) {
  if (value === '' || value === null || value === undefined) return undefined
  const numberValue = Number(value)
  return Number.isFinite(numberValue) ? numberValue : undefined
}

function toFieldValue(value: unknown): ConfigFieldValue | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (Array.isArray(value)) {
    const list = value.map(toFieldValue).filter((item): item is ConfigFieldValue => item !== undefined)
    return list
  }
  if (isRecord(value)) {
    const result: Record<string, ConfigFieldValue> = {}
    for (const [key, item] of Object.entries(value)) {
      const normalized = toFieldValue(item)
      if (key && normalized !== undefined) result[key] = normalized
    }
    return result
  }
  return undefined
}

function collectBusinessFields(raw: Record<string, unknown>, preferSavedFields: boolean) {
  const fields: Record<string, ConfigFieldValue> = {}
  if (isRecord(raw.fields)) {
    for (const [key, value] of Object.entries(raw.fields)) {
      const normalized = toFieldValue(value)
      if (key && normalized !== undefined) fields[key] = normalized
    }
  }
  for (const [key, value] of Object.entries(raw)) {
    // v3 的 fields 是权威值；更旧版本保持原有顶层字段迁移规则。
    if (META_KEYS.has(key) || (preferSavedFields && Object.prototype.hasOwnProperty.call(fields, key))) continue
    const normalized = toFieldValue(value)
    if (key && normalized !== undefined) fields[key] = normalized
  }
  return fields
}

function migrateConfigItem(raw: unknown, preferSavedFields: boolean) {
  if (!isRecord(raw)) return null
  const sourceTemplateId = String(raw.templateId || '')
  const sourceType = String(raw.type || '') as ConfigType
  const sourceCategoryId = String(raw.categoryId || '')
  const fields = collectBusinessFields(raw, preferSavedFields)
  let templateId = sourceTemplateId
  let type = sourceType
  let categoryId = sourceCategoryId

  const legacyServiceTemplates: Record<string, string> = {
    map: 'map-service', push: 'push-service', captcha: 'captcha-service',
  }
  const legacyServiceTemplate = legacyServiceTemplates[String(fields.platformType || '')]
  if (sourceType === 'platform' && legacyServiceTemplate && ['', 'platform', 'payment'].includes(templateId)) {
    templateId = legacyServiceTemplate
    categoryId = 'external-services'
  }

  if (templateId === 'ssh-key') {
    templateId = 'server'
    type = 'server'
    categoryId = 'infrastructure'
    fields.serverType = 'ssh'
    fields.authType = 'key'
    fields.port ??= 22
  } else if (templateId === 'container-cluster') {
    templateId = 'server'
    type = 'server'
    categoryId = 'infrastructure'
    fields.serverType = 'kubernetes'
    fields.authType = fields.privateKey ? 'key' : 'password'
  } else {
    const templateMeta = TEMPLATE_META[templateId]
    type = templateMeta?.type || type
    categoryId = templateMeta?.categoryId || categoryId
  }

  if (templateId === 'database') {
    fields.dbType ??= 'mysql'
    fields.port ??= 3306
  }

  if (templateId === 'server') {
    fields.serverType ??= 'ssh'
    fields.authType ??= fields.privateKey ? 'key' : 'password'
    fields.port ??= 22
  }

  if (templateId === 'cache-service') {
    fields.dbType ??= 'redis'
    fields.cacheType ??= 'redis'
    fields.port ??= 6379
    fields.tlsEnabled ??= 'false'
  }

  if (templateId === 'message-broker') {
    fields.brokerType ??= 'mqtt'
    fields.port ??= 1883
    fields.tlsEnabled ??= 'false'
  }

  if (templateId === 'oauth-application') {
    fields.clientId ??= fields.username
    fields.clientSecret ??= fields.credential
    delete fields.username
    delete fields.credential
  }

  if (templateId === 'domain-dns') {
    fields.consoleUrl ??= fields.url
    delete fields.url
  }

  const port = toNumber(fields.port)
  if (port !== undefined) fields.port = port

  return {
    id: raw.id,
    name: raw.name,
    type,
    templateId,
    categoryId,
    environment: raw.environment,
    status: raw.status as ConfigStatus | undefined,
    tags: raw.tags,
    expiresAt: raw.expiresAt,
    rotationIntervalDays: raw.rotationIntervalDays,
    lastRotatedAt: raw.lastRotatedAt,
    nextRotationAt: raw.nextRotationAt,
    lifecycleEvents: raw.lifecycleEvents,
    fields,
    workspaceId: raw.workspaceId,
    projectId: raw.projectId,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    lastAccessedAt: raw.lastAccessedAt,
    notes: raw.notes,
  }
}

function migrateItems(items: unknown, preferSavedFields: boolean) {
  if (!Array.isArray(items)) return []
  return items.map((item) => migrateConfigItem(item, preferSavedFields)).filter(Boolean)
}

export function migrateDevWorkspaceData(raw: unknown): { data: Partial<DevWorkspaceData>; migrated: boolean } {
  const source = isRecord(raw) ? raw : {}
  const schemaVersion = Number(source.schemaVersion || 0)
  const migrated = schemaVersion < DEV_WORKSPACE_SCHEMA_VERSION
  const projects = Array.isArray(source.projects) ? source.projects : []
  const projectItems: Record<string, unknown[]> = {}
  const rawProjectItems = isRecord(source.projectItems) ? source.projectItems : {}

  for (const project of projects) {
    if (!isRecord(project)) continue
    const projectId = String(project.id || '')
    if (!projectId) continue
    projectItems[projectId] = migrateItems(rawProjectItems[projectId], schemaVersion >= DEV_WORKSPACE_SCHEMA_VERSION)
  }

  return {
    migrated,
    data: {
      schemaVersion: DEV_WORKSPACE_SCHEMA_VERSION,
      projects: projects as DevWorkspaceData['projects'],
      personalItems: migrateItems(source.personalItems, schemaVersion >= DEV_WORKSPACE_SCHEMA_VERSION) as DevWorkspaceData['personalItems'],
      projectItems: projectItems as DevWorkspaceData['projectItems'],
      customTemplates: Array.isArray(source.customTemplates) ? source.customTemplates as DevWorkspaceData['customTemplates'] : [],
    },
  }
}
