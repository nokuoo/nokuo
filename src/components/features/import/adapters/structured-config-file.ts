import { buildConfigPayload } from '../../dev-workspace/devWorkspaceSchema'
import { buildConfigDraftFromParsedPaste, parsePasteRecognition } from '../../dev-workspace/paste-recognition'
import type { ImportDraft } from '../types'
import type { ConfigCategoryId } from '../../dev-workspace/templates'
import { createImportId } from '../utils'
import { t } from '@/i18n'

function getTextRecords(filename: string, content: string): Array<{ text: string; providedFields: string[] }> {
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
    }
  })
}

export function parseStructuredConfigText(filename: string, content: string): ImportDraft[] {
  if (!content.trim()) throw new Error(t('devWorkspace.importErrors.configFileEmpty'))

  const records = getTextRecords(filename, content)
  return records.map((record, index) => {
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
