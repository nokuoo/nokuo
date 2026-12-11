import { buildConfigPayload } from '../../dev-workspace/devWorkspaceSchema'
import { buildConfigDraftFromParsedPaste, parsePasteRecognition } from '../../dev-workspace/paste-recognition'
import type { ImportDraft } from '../types'
import { getConfigTemplate, type ConfigCategoryId } from '../../dev-workspace/templates'
import { createImportId } from '../utils'
import { t } from '@/i18n'

function getTextRecords(filename: string, content: string): Array<{ text: string; providedFields: string[]; record?: Record<string, unknown> }> {
  if (!filename.toLowerCase().endsWith('.json')) {
    return [{ text: content, providedFields: [] }]
  }

  const parsed = JSON.parse(content) as unknown
  const records = Array.isArray(parsed) ? parsed : [parsed]
  return records.map((record) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error(t('devWorkspace.importErrors.jsonConfigMustBeObjectOrArray'))
    }
    return {
      text: JSON.stringify(record),
      providedFields: Object.keys(record as Record<string, unknown>),
      record: record as Record<string, unknown>,
    }
  })
}

export function parseStructuredConfigText(filename: string, content: string): ImportDraft[] {
  if (!content.trim()) throw new Error(t('devWorkspace.importErrors.configFileEmpty'))

  const records = getTextRecords(filename, content)
  return records.map((record, index) => {
    const templateId = typeof record.record?.templateId === 'string' ? record.record.templateId : ''
    const template = getConfigTemplate(templateId)
    // 本应用导出的 JSON 已有明确模板和字段，不再交给猜测式识别器重新推断。
    if (template && record.record?.type === template.formType && typeof record.record.name === 'string') {
      const payload = buildConfigPayload({ ...record.record, type: template.formType, categoryId: template.categoryId }, { preferSavedFields: true })
      if (!payload) throw new Error(t('devWorkspace.importErrors.structuredConfigConversionFailed'))
      const nestedFields = record.record.fields && typeof record.record.fields === 'object' && !Array.isArray(record.record.fields)
        ? Object.keys(record.record.fields)
        : []
      return {
        id: createImportId('structured', `${filename}:${index + 1}`),
        sourceKind: 'structured-config-file' as const,
        sourceLabel: records.length > 1
          ? t('devWorkspace.importShared.recordLabel', { filename, recordNumber: index + 1 })
          : filename,
        source: { filename, rowNumber: index + 1 },
        targetType: payload.type,
        targetTemplateId: payload.templateId,
        targetCategoryId: payload.categoryId as ConfigCategoryId,
        draft: payload,
        providedFields: [...new Set([...record.providedFields.filter((key) => key !== 'fields'), ...nestedFields])],
        warnings: [],
      }
    }
    const recognition = parsePasteRecognition(record.text)
    if (!recognition) {
      throw new Error(t('devWorkspace.importErrors.structuredConfigUnrecognized', {
        filename,
        suffix: index > 0 ? t('devWorkspace.importShared.recordSuffix', { recordNumber: index + 1 }) : '',
      }))
    }
    const rawDraft = buildConfigDraftFromParsedPaste(recognition)
    const payload = buildConfigPayload(rawDraft)
    if (!payload) throw new Error(t('devWorkspace.importErrors.structuredConfigConversionFailed'))

    return {
      id: createImportId('structured', `${filename}:${index + 1}`),
      sourceKind: 'structured-config-file',
      sourceLabel: records.length > 1
        ? t('devWorkspace.importShared.recordLabel', { filename, recordNumber: index + 1 })
        : filename,
      source: { filename, rowNumber: index + 1 },
      targetType: payload.type,
      targetTemplateId: payload.templateId,
      targetCategoryId: payload.categoryId as ConfigCategoryId,
      draft: payload,
      providedFields: record.providedFields.length > 0
        ? record.providedFields
        : Object.keys(recognition.fields),
      warnings: recognition.warnings.map((warning) => warning.message),
    }
  })
}

export async function parseStructuredConfigFile(file: File) {
  return parseStructuredConfigText(file.name, await file.text())
}
