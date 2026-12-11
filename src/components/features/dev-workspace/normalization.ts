import type {
  ConfigItem,
  ConfigEnvironment,
  ConfigFieldValue,
  ConfigStatus,
  ConfigType,
} from '@/stores/devWorkspace'
import { getProviderOption } from './platformConfig'
import { getConfigTemplate, getDefaultTemplateForFormType } from './templates'

export type ConfigDraftPayload = Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>

const toText = (value: unknown) => String(value ?? '').trim()

const toOptionalNumber = (value: unknown) => {
  if (value === null || value === undefined || value === '') return undefined
  const num = Number(value)
  return Number.isFinite(num) ? num : undefined
}

const normalizeStringArray = (value: unknown) => {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(value.map((item) => toText(item)).filter(Boolean)))
}

/** 表单和导入草稿的顶层值是当前编辑值，fields 用于兼容旧数据和保留未编辑字段。 */
export function readDraftValue(draft: Record<string, any>, key: string): unknown {
  if (Object.prototype.hasOwnProperty.call(draft, key)) return draft[key]
  const fields = draft.fields
  if (fields && typeof fields === 'object' && Object.prototype.hasOwnProperty.call(fields, key)) {
    return (fields as Record<string, unknown>)[key]
  }
  return undefined
}

function normalizeConfigFieldValue(value: unknown): ConfigFieldValue | undefined {
  if (value === null) return null
  if (typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (Array.isArray(value)) {
    return value
      .map(normalizeConfigFieldValue)
      .filter((item): item is ConfigFieldValue => item !== undefined)
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, ConfigFieldValue>>((result, [key, item]) => {
      const normalized = normalizeConfigFieldValue(item)
      if (key && normalized !== undefined) result[key] = normalized
      return result
    }, {})
  }
  return undefined
}

/**
 * 模板驱动的字段字典构造。
 *
 * 遍历 template.fields，从 draft（兼容顶层属性和 draft.fields）提取每个字段的值，
 * 归一化后写入返回的 fields 字典。platform 的 metadata 子字段单独合并到 fields.metadata。
 */
function buildFieldsFromTemplate(draft: Record<string, any>, templateId: string | undefined, preferSavedFields = false): Record<string, ConfigFieldValue> {
  const template = getConfigTemplate(templateId)
  const fields: Record<string, ConfigFieldValue> = {}
  const readValue = (key: string) => {
    if (preferSavedFields && draft.fields && Object.prototype.hasOwnProperty.call(draft.fields, key)) {
      return draft.fields[key]
    }
    return readDraftValue(draft, key)
  }

  if (!template) {
    // 无模板时，把 draft 里所有非元信息字段透传到 fields（保留历史 fields + 顶层属性）
    const metaKeys = new Set(baseFieldKeys)
    const source = {
      ...Object.fromEntries(Object.entries(draft).filter(([key]) => !metaKeys.has(key))),
      ...((draft.fields && typeof draft.fields === 'object' && preferSavedFields) ? draft.fields : {}),
      ...((draft.fields && typeof draft.fields === 'object' && !preferSavedFields)
        ? Object.fromEntries(Object.entries(draft.fields).filter(([key]) => !Object.prototype.hasOwnProperty.call(draft, key)))
        : {}),
    }
    for (const [key, value] of Object.entries(source)) {
      const normalized = normalizeConfigFieldValue(value)
      if (key && normalized !== undefined) fields[key] = normalized
    }
    return fields
  }

  // 按模板字段定义提取（保证字段集稳定、类型归一）
  for (const field of template.fields) {
    if (field.key === 'name') continue
    const raw = readValue(field.key)
    const normalized = normalizeConfigFieldValue(raw)
    if (normalized !== undefined) fields[field.key] = normalized
  }

  // platform 的 provider metadata 字段
  if (template.formType === 'platform') {
    const platformType = toText(readValue('platformType') || fields.platformType)
    const providerValue = toText(readValue('provider') || fields.provider)
    const provider = platformType ? getProviderOption(platformType, providerValue) : undefined
    const existingMetadata = (readValue('metadata') || {}) as Record<string, unknown>
    const metadata: Record<string, ConfigFieldValue> = {}

    for (const [key, value] of Object.entries(existingMetadata)) {
      const normalized = normalizeConfigFieldValue(value)
      if (normalized !== undefined) metadata[key] = normalized
    }

    for (const providerField of provider?.fields || []) {
      // 已有 metadata 是表单编辑后的当前值；扁平字段仅用于兼容旧格式。
      const raw = Object.prototype.hasOwnProperty.call(existingMetadata, providerField.key)
        ? existingMetadata[providerField.key]
        : readValue(providerField.key)
      const normalized = normalizeConfigFieldValue(raw)
      if (normalized !== undefined) metadata[providerField.key] = normalized
    }

    if (Object.keys(metadata).length > 0) {
      fields.metadata = metadata
    }
  }

  // 保留模板未声明但 draft 里存在的额外字段（自定义模板扩展、历史数据兼容）
  const declaredKeys = new Set(template.fields.map((field) => field.key))
  declaredKeys.add('metadata')
  const extraSource = (draft.fields && typeof draft.fields === 'object')
    ? { ...draft.fields }
    : {}
  for (const [key, value] of Object.entries(draft)) {
    if (!baseFieldKeys.has(key) && !declaredKeys.has(key)
      && (!preferSavedFields || !Object.prototype.hasOwnProperty.call(extraSource, key))) {
      extraSource[key] = value
    }
  }
  for (const [key, value] of Object.entries(extraSource)) {
    if (declaredKeys.has(key) || baseFieldKeys.has(key)) continue
    const normalized = normalizeConfigFieldValue(value)
    if (key && normalized !== undefined && !(key in fields)) fields[key] = normalized
  }

  return fields
}

export function createDefaultConfig(type: ConfigType | ''): Record<string, any> {
  const template = type ? getDefaultTemplateForFormType(type as ConfigType) : undefined
  const base = {
    type,
    templateId: template?.id || '',
    categoryId: template?.categoryId || '',
    name: '',
    environment: 'production' as ConfigEnvironment,
    status: 'active' as ConfigStatus,
    tags: [] as string[],
    expiresAt: undefined as number | undefined,
    rotationIntervalDays: undefined as number | undefined,
    lastRotatedAt: undefined as number | undefined,
    nextRotationAt: undefined as number | undefined,
    lifecycleEvents: [],
    fields: {} as Record<string, ConfigFieldValue>,
    lastAccessedAt: undefined as number | undefined,
  }

  if (!template) return base

  // 从模板 defaultValues 注入初始字段值
  const draft: Record<string, any> = { ...base, ...template.defaultValues }
  draft.fields = buildFieldsFromTemplate(draft, template.id)
  // 把 fields 回填到顶层（DynamicConfigForm 读写的是顶层 key）
  for (const [key, value] of Object.entries(draft.fields)) {
    if (!(key in draft)) draft[key] = value
  }
  return draft
}

const configEnvironments: ConfigEnvironment[] = ['production', 'staging', 'testing', 'development', 'other']
const configStatuses: ConfigStatus[] = ['active', 'expiring', 'expired', 'rotation-due', 'disabled']

/**
 * 元信息字段 key 集合 —— 这些字段存在 ConfigItem 顶层，不进 fields 字典。
 */
export const baseFieldKeys = new Set([
  'id', 'name', 'type', 'templateId', 'categoryId', 'environment', 'status', 'tags', 'expiresAt',
  'rotationIntervalDays', 'lastRotatedAt', 'nextRotationAt', 'lifecycleEvents', 'fields',
  'workspaceId', 'projectId', 'createdAt', 'updatedAt', 'lastAccessedAt', 'notes',
])

function normalizeLifecycleEvents(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.filter((event) => event && typeof event === 'object').map((event: any) => ({
    id: toText(event.id),
    type: event.type,
    timestamp: toOptionalNumber(event.timestamp) || Date.now(),
    ...(toText(event.note) ? { note: toText(event.note) } : {}),
  })).filter((event) => event.id && ['created', 'rotated', 'enabled', 'disabled'].includes(event.type))
}

function normalizeBaseFields<T extends Record<string, any>>(draft: T, type: ConfigType): T & {
  name: string
  type: ConfigType
  lastAccessedAt?: number
} {
  const template = getConfigTemplate(toText(draft.templateId)) || getDefaultTemplateForFormType(type)
  const rawEnvironment = toText(draft.environment) as ConfigEnvironment
  const rawStatus = toText(draft.status) as ConfigStatus
  const expiresAt = toOptionalNumber(draft.expiresAt)
  const rotationIntervalDays = toOptionalNumber(draft.rotationIntervalDays)
  const lastRotatedAt = toOptionalNumber(draft.lastRotatedAt)
  const nextRotationAt = rotationIntervalDays && lastRotatedAt
    ? lastRotatedAt + rotationIntervalDays * 24 * 60 * 60 * 1000
    : undefined
  const normalizedStatus = configStatuses.includes(rawStatus) ? rawStatus : 'active'
  return {
    ...draft,
    type,
    templateId: template?.id || toText(draft.templateId),
    categoryId: template?.categoryId || toText(draft.categoryId),
    name: toText(draft.name),
    environment: configEnvironments.includes(rawEnvironment) ? rawEnvironment : 'production',
    status: normalizedStatus,
    tags: normalizeStringArray(draft.tags),
    expiresAt,
    rotationIntervalDays,
    lastRotatedAt,
    nextRotationAt,
    lifecycleEvents: normalizeLifecycleEvents(draft.lifecycleEvents),
    lastAccessedAt: toOptionalNumber(draft.lastAccessedAt),
  }
}

export function buildConfigPayload(draft: Record<string, any>, options: { preferSavedFields?: boolean } = {}): ConfigDraftPayload | undefined {
  const type = toText(draft.type) as ConfigType | ''
  if (!type) return undefined

  const base = normalizeBaseFields(draft, type)
  // 剥离存储在 ConfigItem 顶层而非 fields 里的元信息字段
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    workspaceId: _workspaceId,
    projectId: _projectId,
    lastAccessedAt: _lastAccessedAt,
    notes: _notes,
    ...rest
  } = base as any
  void _id
  void _createdAt
  void _updatedAt
  void _workspaceId
  void _projectId
  void _lastAccessedAt
  void _notes
  const fields = buildFieldsFromTemplate(rest, rest.templateId, options.preferSavedFields)

  return {
    ...rest,
    fields,
  } as ConfigDraftPayload
}

export function normalizeConfigItem(raw: unknown, fallbackId?: string): ConfigItem | null {
  if (!raw || typeof raw !== 'object') return null
  const draft = raw as Record<string, any>
  const type = toText(draft.type) as ConfigType | ''
  if (!type) return null

  // 持久化记录以 fields 为准，避免历史顶层冗余字段覆盖已保存的数据。
  const payload = buildConfigPayload({ ...draft, type }, { preferSavedFields: true })
  if (!payload) return null

  const id = toText(draft.id) || fallbackId || crypto.randomUUID()
  const createdAt = Number(draft.createdAt) > 0 ? Number(draft.createdAt) : Date.now()
  const updatedAt = Number(draft.updatedAt) > 0 ? Number(draft.updatedAt) : createdAt
  const lastAccessedAt = toOptionalNumber(draft.lastAccessedAt)
  const notes = toText(draft.notes)
  const workspaceId = toText(draft.workspaceId)
  const projectId = Object.prototype.hasOwnProperty.call(draft, 'projectId')
    ? (draft.projectId ? toText(draft.projectId) : null)
    : null

  return {
    ...payload,
    id,
    workspaceId,
    projectId,
    createdAt,
    updatedAt,
    ...(lastAccessedAt ? { lastAccessedAt } : {}),
    ...(notes ? { notes } : {}),
  } as ConfigItem
}
