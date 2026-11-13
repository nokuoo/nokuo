import type { ConfigFieldValue, ConfigItem } from '@/stores/devWorkspace'
import { baseFieldKeys, type ConfigDraftPayload } from '../../dev-workspace/devWorkspaceSchema'
import type {
  ImportExecutionSummary,
  ImportReviewItem,
} from '../types'

export async function executeImportReviewItems(
  projectId: string,
  items: ImportReviewItem[],
  actions: {
    addProjectItems: (projectId: string, items: Array<Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>>) => Promise<ConfigItem[] | undefined>
    updateProjectItem: (projectId: string, itemId: string, updates: Partial<ConfigItem>) => Promise<void>
  },
) {
  const createItems = items
    .filter((item) => item.status === 'valid' && item.resolution === 'create' && item.draft)
    .map((item) => item.draft!) as Array<Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>>

  const updateItems = items.filter((item) => item.status === 'valid' && item.resolution === 'update' && item.draft)

  if (createItems.length > 0) {
    await actions.addProjectItems(projectId, createItems)
  }

  let updated = 0
  let skippedByExecution = 0
  for (const item of updateItems) {
    const existingItem = item.duplicate?.existingItem
    const targetItemId = item.targetItemId || existingItem?.id
    if (!existingItem || !targetItemId) {
      skippedByExecution += 1
      continue
    }

    const payload = buildUpdatePayload(existingItem, item.draft!, item.providedFields)
    await actions.updateProjectItem(projectId, targetItemId, payload)
    updated += 1
  }

  return {
    created: createItems.length,
    updated,
    skipped: items.filter((item) => item.resolution === 'skip' || item.status !== 'valid').length + skippedByExecution,
  } satisfies ImportExecutionSummary
}

export function buildUpdatePayload(
  existingItem: ConfigItem,
  draft: ConfigDraftPayload,
  providedFields: string[],
) {
  const update = {} as Partial<ConfigItem>
  const nextFields = { ...(existingItem.fields || {}) }
  let fieldsChanged = false
  for (const field of providedFields) {
    if (baseFieldKeys.has(field) && field in draft) {
      ;(update as Record<string, unknown>)[field] = (draft as Record<string, unknown>)[field]
      continue
    }

    const value = Object.prototype.hasOwnProperty.call(draft.fields || {}, field)
      ? draft.fields[field]
      : (draft as unknown as Record<string, unknown>)[field]
    if (value !== undefined) {
      const previous = nextFields[field]
      // 同一服务商的部分导入仅更新提供的键，保留其他已保存凭据。
      if (field === 'metadata' && previous && value && typeof previous === 'object' && typeof value === 'object'
        && !Array.isArray(previous) && !Array.isArray(value)
        && existingItem.fields.provider === draft.fields.provider) {
        nextFields[field] = { ...previous, ...value }
      } else {
        nextFields[field] = value as ConfigFieldValue
      }
      fieldsChanged = true
    }
  }
  if (fieldsChanged) update.fields = nextFields

  // 导入更新时保留条目说明，除非模板显式给出该字段。
  if (!providedFields.includes('notes') && existingItem.notes !== undefined) {
    update.notes = existingItem.notes
  }

  return update
}
