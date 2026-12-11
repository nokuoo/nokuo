import {
  buildConfigPayload,
  createDefaultConfig,
  type ConfigDraftPayload,
} from '../../dev-workspace/devWorkspaceSchema'
import { t } from '@/i18n'
import type { ConfigType } from '@/stores/devWorkspace'
import { getConfigTemplate } from '../../dev-workspace/templates'
import type { ImportDraft } from '../types'
import {
  createImportId,
  detectCsvDelimiter,
  isNonEmptyRecord,
  normalizeImportKey,
  normalizeImportText,
  parseCsvRows,
  rowsToRecords,
} from '../utils'
import {
  getTemplateColumnAliases,
  getTemplateSheetName,
  getTemplateSheetDefinitionBySlug,
  getTemplateSheetDefinitionByTemplateId,
  getTemplateSheetDefinitions,
} from './schema'

const filenameTemplatePattern = /^dev-workspace-([a-z0-9-]+)-template(?:\.[a-z-]+)?\.csv$/i

export async function parseOfficialTemplateFile(
  file: File,
  fallbackTemplateId?: string | null,
): Promise<ImportDraft[]> {
  const lowerName = file.name.toLowerCase()
  if (lowerName.endsWith('.xlsx')) {
    return parseOfficialTemplateWorkbook(file)
  }

  if (lowerName.endsWith('.csv')) {
    const content = await file.text()
    return parseOfficialTemplateCsv(file.name, content, fallbackTemplateId || inferTemplateIdFromFilename(file.name))
  }

  throw new Error(t('devWorkspace.importErrors.templateFileNotSupported'))
}

export function inferTemplateIdFromFilename(filename: string) {
  const matched = filename.match(filenameTemplatePattern)
  if (!matched) return null
  const slug = matched[1]
  return getTemplateSheetDefinitionBySlug()[slug]?.templateId || null
}

export function parseOfficialTemplateCsv(
  filename: string,
  content: string,
  templateId: string | null,
): ImportDraft[] {
  if (!templateId) {
    throw new Error(t('devWorkspace.importErrors.templateCsvMissingId'))
  }

  const sheet = getTemplateSheetDefinitionByTemplateId()[templateId]
  if (!sheet) {
    throw new Error(t('devWorkspace.importErrors.officialTemplateNotRecognized'))
  }

  const delimiter = detectCsvDelimiter(content)
  const records = rowsToRecords(parseCsvRows(content, delimiter))
  return records.map((record, index) => createTemplateImportDraft(sheet.templateId, filename, record, index + 2))
}

export async function parseOfficialTemplateWorkbook(file: File): Promise<ImportDraft[]> {
  const XLSX = await import('xlsx')
  const buffer = typeof file.arrayBuffer === 'function'
    ? await file.arrayBuffer()
    : await blobToArrayBuffer(file)
  const workbook = XLSX.read(buffer, { type: 'array' })
  const drafts: ImportDraft[] = []

  for (const sheet of getTemplateSheetDefinitions()) {
    const sheetName = workbook.SheetNames.find((name) => {
      return name === sheet.fileSlug || name === getTemplateSheetName(sheet, 'zh-CN') || sheet.legacySheetNames?.includes(name)
    })
    const worksheet = sheetName ? workbook.Sheets[sheetName] : null
    if (!worksheet) continue
    const records = XLSX.utils.sheet_to_json(worksheet, { defval: '' }) as Array<Record<string, unknown>>
    records
      .filter(isNonEmptyRecord)
      .forEach((record, index) => {
        drafts.push(createTemplateImportDraft(sheet.templateId, file.name, record, index + 2, sheetName))
      })
  }

  return drafts
}

async function blobToArrayBuffer(blob: Blob) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error || new Error(t('devWorkspace.importErrors.fileReadFailed')))
    reader.readAsArrayBuffer(blob)
  })
}

function parseTagList(value = '') {
  return Array.from(new Set(
    value
      .split(/[\n,;|]/)
      .map((item) => item.trim())
      .filter(Boolean),
  ))
}

function parseExpiresAt(value: string) {
  if (!value) return undefined
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : undefined
}

function createTemplateImportDraft(
  templateId: string,
  filename: string,
  record: Record<string, unknown>,
  rowNumber: number,
  sheetName?: string,
): ImportDraft {
  const sheet = getTemplateSheetDefinitionByTemplateId()[templateId]
  const template = getConfigTemplate(templateId)
  const rawDraft = {
    ...createDefaultConfig(sheet.type as ConfigType),
    ...template?.defaultValues,
    type: sheet.type,
    templateId: sheet.templateId,
    categoryId: sheet.categoryId,
  } as Record<string, unknown>
  const providedFields: string[] = []
  const metadata: Record<string, string> = {}
  const normalizedRecord = Object.entries(record).reduce<Record<string, string>>((acc, [key, value]) => {
    acc[normalizeImportKey(key)] = normalizeImportText(value)
    return acc
  }, {})

  for (const column of sheet.columns) {
    const value = getTemplateRecordValue(normalizedRecord, getTemplateColumnAliases(column))
    if (value !== undefined && value !== '') {
      const providedKey = column.key.startsWith('metadata.') ? 'metadata' : column.key
      if (!providedFields.includes(providedKey)) providedFields.push(providedKey)
    }
    if (column.key.startsWith('metadata.')) {
      if (value) metadata[column.key.slice('metadata.'.length)] = value
      continue
    }
    if (column.key === 'tags') {
      rawDraft.tags = parseTagList(value)
      continue
    }
    if (column.key === 'expiresAt') {
      rawDraft.expiresAt = parseExpiresAt(value)
      continue
    }
    if (value !== undefined) {
      rawDraft[column.key] = value
    }
  }

  if (Object.keys(metadata).length > 0) rawDraft.metadata = metadata

  const payload = buildConfigPayload(rawDraft) as ConfigDraftPayload
  const label = t('devWorkspace.importShared.rowLabel', {
    filename: sheetName || filename,
    rowNumber,
  })

  return {
    id: createImportId('template', `${filename}:${sheetName || templateId}:${rowNumber}`),
    sourceKind: sheetName ? 'official-template-xlsx' : 'official-template-csv',
    sourceLabel: label,
    source: {
      filename,
      rowNumber,
      ...(sheetName ? { sheetName } : {}),
    },
    targetType: sheet.type as ConfigType,
    targetTemplateId: sheet.templateId,
    targetCategoryId: sheet.categoryId,
    draft: payload,
    providedFields,
    warnings: [],
  }
}

function getTemplateRecordValue(record: Record<string, string>, aliases: string[]) {
  for (const alias of aliases) {
    const value = record[normalizeImportKey(alias)]
    if (value !== undefined) return value
  }
  return undefined
}
