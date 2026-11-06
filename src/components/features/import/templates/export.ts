import { t } from '@/i18n'
import {
  getTemplateColumnHeader,
  getTemplateSheetName,
  normalizeOfficialTemplateLocale,
  getTemplateSheetDefinitionByTemplateId,
  getTemplateSheetDefinitions,
  type OfficialTemplateLocale,
} from './schema'

export const OFFICIAL_TEMPLATE_XLSX_FILE_NAME = 'dev-workspace-template.xlsx'

export function getOfficialTemplateXlsxFileName(locale?: string | null) {
  return normalizeOfficialTemplateLocale(locale) === 'zh-CN'
    ? 'dev-workspace-template.zh-CN.xlsx'
    : OFFICIAL_TEMPLATE_XLSX_FILE_NAME
}

export function getOfficialTemplateCsvFileName(templateId: string, locale?: string | null) {
  const sheet = getTemplateSheetDefinitionByTemplateId()[templateId]
  if (!sheet) {
    throw new Error(t('devWorkspace.importErrors.templateCsvExportNotRecognized'))
  }
  const suffix = normalizeOfficialTemplateLocale(locale) === 'zh-CN' ? '.zh-CN' : ''
  return `dev-workspace-${sheet.fileSlug}-template${suffix}.csv`
}

export function buildOfficialTemplateCsv(templateId: string, locale?: string | null) {
  const templateLocale = normalizeOfficialTemplateLocale(locale)
  const sheet = getTemplateSheetDefinitionByTemplateId()[templateId]
  if (!sheet) {
    throw new Error(t('devWorkspace.importErrors.templateCsvBuildNotRecognized'))
  }

  const headers = sheet.columns.map((column) => getTemplateColumnHeader(column, templateLocale))
  const rows = [
    headers.join(','),
    ...sheet.sampleRows.map((row) => sheet.columns
      .map((column) => escapeCsvCell(row[column.key]))
      .join(',')),
  ]
  return `${rows.join('\n')}\n`
}

export async function buildOfficialTemplateXlsxBase64(locale?: string | null) {
  const templateLocale: OfficialTemplateLocale = normalizeOfficialTemplateLocale(locale)
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()

  for (const sheet of getTemplateSheetDefinitions()) {
    const headers = sheet.columns.map((column) => getTemplateColumnHeader(column, templateLocale))
    const localizedRows = sheet.sampleRows.map((row) => Object.fromEntries(
      sheet.columns.map((column) => [
        getTemplateColumnHeader(column, templateLocale),
        row[column.key],
      ]),
    ))
    const worksheet = XLSX.utils.json_to_sheet(localizedRows, { header: headers })
    XLSX.utils.book_append_sheet(workbook, worksheet, getTemplateSheetName(sheet, templateLocale))
  }

  return XLSX.write(workbook, { bookType: 'xlsx', type: 'base64' }) as string
}

function escapeCsvCell(value: unknown) {
  const text = String(value ?? '')
  if (!/[",\n\r]/.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}
