import type { ConfigItem, Project } from '@/stores/devWorkspace'
import { getConfigTemplate, type ConfigTemplateDefinition } from '@/components/features/dev-workspace/templates'
import type { TeamRecordKind } from '@/types/team-workspace'

export interface PreparedCopyRecord {
  recordId: string
  kind: TeamRecordKind
  projectId: string | null
  payload: unknown
}

const generateId = () => crypto.randomUUID()

const stableStringify = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? ''
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([key]) => key !== 'id' && key !== 'createdAt' && key !== 'updatedAt')
    .sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`).join(',')}}`
}

/** 复制到团队时不带走个人最近访问记录与历史操作记录，深拷贝字段与标签并清理本地工作区归属 */
const scrubCopiedItem = (item: ConfigItem): ConfigItem => {
  const timestamp = Date.now()
  const { lastAccessedAt: _dropped, lifecycleEvents: _history, ...rest } = structuredClone(item)
  return {
    ...rest,
    workspaceId: '',
    lifecycleEvents: [{ id: generateId(), type: 'created' as const, timestamp }],
    createdAt: timestamp,
    updatedAt: timestamp,
  } as ConfigItem
}

export const summarizeConfigFields = (
  item: ConfigItem,
  customTemplates: ConfigTemplateDefinition[] = [],
): Array<{ key: string; label: string; secret: boolean }> => {
  const template = customTemplates.find((entry) => entry.id === item.templateId) ?? getConfigTemplate(item.templateId)
  const fields = template?.fields ?? []
  const byKey = new Map(fields.map((field) => [field.key, field]))
  const summary: Array<{ key: string; label: string; secret: boolean }> = []
  for (const [key, value] of Object.entries(item.fields ?? {})) {
    if (value === undefined || value === null || value === '') continue
    if (key === 'metadata' && typeof value === 'object' && !Array.isArray(value)) {
      for (const [metaKey, metaValue] of Object.entries(value as Record<string, unknown>)) {
        if (metaValue === undefined || metaValue === null || metaValue === '') continue
        summary.push({
          key: `metadata.${metaKey}`,
          label: metaKey,
          secret: /secret|token|key|password|pass|pwd/i.test(metaKey),
        })
      }
      continue
    }
    const field = byKey.get(key)
    summary.push({
      key,
      label: field?.label ?? key,
      secret: Boolean(field?.secret || field?.type === 'password'),
    })
  }
  return summary
}

export const countSensitiveFields = (
  item: ConfigItem,
  customTemplates: ConfigTemplateDefinition[] = [],
): number => summarizeConfigFields(item, customTemplates).filter((field) => field.secret).length

interface TemplateResolutionState {
  existingByContent: Map<string, ConfigTemplateDefinition>
  templateIdMap: Record<string, string>
  records: PreparedCopyRecord[]
  timestamp: number
}

const resolveCustomTemplate = (template: ConfigTemplateDefinition, state: TemplateResolutionState): string => {
  const contentKey = stableStringify(template)
  const existing = state.existingByContent.get(contentKey)
  if (existing) return existing.id
  const mapped = state.templateIdMap[template.id]
  if (mapped) return mapped
  const newTemplateId = generateId()
  state.templateIdMap[template.id] = newTemplateId
  state.existingByContent.set(contentKey, { ...template, id: newTemplateId })
  state.records.push({
    recordId: newTemplateId,
    kind: 'template',
    projectId: null,
    payload: {
      template: {
        ...template,
        id: newTemplateId,
        source: 'custom' as const,
        createdAt: state.timestamp,
        updatedAt: state.timestamp,
      },
    },
  })
  return newTemplateId
}

export const prepareConfigCopy = (
  item: ConfigItem,
  targetProjectId: string | null,
  customTemplates: ConfigTemplateDefinition[] = [],
  existingTargetTemplates: ConfigTemplateDefinition[] = [],
): PreparedCopyRecord[] => {
  const timestamp = Date.now()
  const copied = scrubCopiedItem(item)
  copied.id = generateId()
  copied.projectId = targetProjectId
  const records: PreparedCopyRecord[] = []
  const custom = customTemplates.find((template) => template.id === item.templateId)
  if (custom) {
    const state: TemplateResolutionState = {
      existingByContent: new Map(existingTargetTemplates.map((template) => [stableStringify(template), template])),
      templateIdMap: {},
      records,
      timestamp,
    }
    copied.templateId = resolveCustomTemplate(custom, state)
  }
  records.push({
    recordId: copied.id,
    kind: 'config',
    projectId: targetProjectId,
    payload: { item: copied },
  })
  return records
}

export interface ProjectCopyPreparation {
  records: PreparedCopyRecord[]
  newProjectId: string
  templateIdMap: Record<string, string>
  counts: {
    total: number
    sensitiveItems: number
    templates: number
    byCategory: Record<string, number>
  }
}

export const prepareProjectCopy = (
  project: Project,
  items: ConfigItem[],
  customTemplates: ConfigTemplateDefinition[],
  options: {
    targetProjectName?: string
    existingTargetTemplates?: ConfigTemplateDefinition[]
  } = {},
): ProjectCopyPreparation => {
  const newProjectId = generateId()
  const timestamp = Date.now()
  const customById = new Map(customTemplates.map((template) => [template.id, template]))
  const existingByContent = new Map<string, ConfigTemplateDefinition>()
  for (const template of options.existingTargetTemplates ?? []) {
    existingByContent.set(stableStringify(template), template)
  }

  const templateIdMap: Record<string, string> = {}
  const templateRecords: PreparedCopyRecord[] = []
  const copiedItems: ConfigItem[] = []
  const byCategory: Record<string, number> = {}
  let sensitiveItems = 0

  for (const item of items) {
    let templateId = item.templateId
    const custom = customById.get(item.templateId)
    if (custom) {
      const contentKey = stableStringify(custom)
      const existing = existingByContent.get(contentKey)
      if (existing) {
        templateId = existing.id
      } else if (templateIdMap[item.templateId]) {
        templateId = templateIdMap[item.templateId]
      } else {
        const newTemplateId = generateId()
        templateIdMap[item.templateId] = newTemplateId
        existingByContent.set(contentKey, { ...custom, id: newTemplateId })
        templateId = newTemplateId
        templateRecords.push({
          recordId: newTemplateId,
          kind: 'template',
          projectId: null,
          payload: {
            template: {
              ...custom,
              id: newTemplateId,
              source: 'custom' as const,
              createdAt: timestamp,
              updatedAt: timestamp,
            },
          },
        })
      }
    }
    const copied = scrubCopiedItem({ ...item, templateId })
    copied.id = generateId()
    copied.projectId = newProjectId
    copiedItems.push(copied)
    byCategory[item.categoryId || item.type] = (byCategory[item.categoryId || item.type] ?? 0) + 1
    if (countSensitiveFields(item, customTemplates) > 0) sensitiveItems += 1
  }

  const copiedProject: Project = {
    ...structuredClone(project),
    id: newProjectId,
    name: options.targetProjectName?.trim() || project.name,
    archived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  return {
    newProjectId,
    templateIdMap,
    counts: {
      total: items.length,
      sensitiveItems,
      templates: templateRecords.length,
      byCategory,
    },
    records: [
      { recordId: newProjectId, kind: 'project', projectId: null, payload: { project: copiedProject } },
      ...templateRecords,
      ...copiedItems.map((item) => ({
        recordId: item.id,
        kind: 'config' as const,
        projectId: newProjectId,
        payload: { item },
      })),
    ],
  }
}

export const teamSharingService = {
  prepareConfigCopy,
  prepareProjectCopy,
  summarizeConfigFields,
  countSensitiveFields,
}
