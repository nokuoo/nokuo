import {
  getConfigCategory,
  getOfficialTemplate,
  getOfficialTemplates,
} from '../../dev-workspace/templates'
import type { TemplateColumnDefinition, TemplateSheetDefinition } from '../types'

export type OfficialTemplateLocale = 'zh-CN' | 'en-US'

const commonColumns: TemplateColumnDefinition[] = [
  { key: 'name', label: 'name', zhLabel: '名称', required: true },
  { key: 'environment', label: 'environment', zhLabel: '环境' },
  { key: 'status', label: 'status', zhLabel: '状态' },
  { key: 'tags', label: 'tags', zhLabel: '标签' },
  { key: 'expiresAt', label: 'expiresAt', zhLabel: '到期时间' },
  { key: 'note', label: 'note', zhLabel: '备注' },
]

function buildTemplateColumns(templateId: string): TemplateColumnDefinition[] {
  const template = getOfficialTemplate(templateId)
  if (!template?.officialTemplate) return commonColumns

  const seen = new Set<string>()
  const columns: TemplateColumnDefinition[] = []

  for (const column of commonColumns) {
    if (seen.has(column.key)) continue
    seen.add(column.key)
    columns.push(column)
  }

  for (const field of template.fields) {
    if (field.key === 'name' || seen.has(field.key)) continue
    seen.add(field.key)
    columns.push({
      key: field.key,
      label: field.key,
      zhLabel: field.label,
      required: field.required,
    })
  }

  for (const provider of template.providers || []) {
    for (const field of provider.fields) {
      const key = `metadata.${field.key}`
      if (seen.has(key)) continue
      seen.add(key)
      const labels = Array.from(new Set((template.providers || []).flatMap((item) =>
        item.fields.filter((candidate) => candidate.key === field.key).map((candidate) => candidate.label),
      )))
      columns.push({ key, label: key, zhLabel: `${labels.join(' / ')} (${field.key})` })
    }
  }

  return columns
}

export function getTemplateSheetDefinitions(): TemplateSheetDefinition[] {
  return getOfficialTemplates().map((template) => ({
    templateId: template.id,
    categoryId: template.categoryId,
    type: template.formType,
    fileSlug: template.officialTemplate?.fileSlug || template.id,
    legacySheetNames: template.officialTemplate?.legacySheetNames,
    label: template.name,
    columns: buildTemplateColumns(template.id),
    sampleRows: template.officialTemplate?.sampleRows || [],
  }))
}

export function getTemplateSheetDefinitionByTemplateId() {
  return getTemplateSheetDefinitions().reduce<Record<string, TemplateSheetDefinition>>((acc, item) => {
    acc[item.templateId] = item
    return acc
  }, {})
}

export function getTemplateSheetDefinitionBySlug() {
  return getTemplateSheetDefinitions().reduce<Record<string, TemplateSheetDefinition>>((acc, item) => {
    acc[item.fileSlug] = item
    return acc
  }, {})
}

export function getOfficialTemplateOptions() {
  return getTemplateSheetDefinitions().map((sheet) => ({
    label: `${getConfigCategory(sheet.categoryId)?.name || 'Template'} / ${sheet.label}`,
    value: sheet.templateId,
    description: sheet.label,
  }))
}

export function normalizeOfficialTemplateLocale(locale?: string | null): OfficialTemplateLocale {
  return locale?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

function sanitizeSheetName(name: string) {
  return name.replace(/[\\/:?*\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31)
}

export function getTemplateSheetName(sheet: TemplateSheetDefinition, locale: OfficialTemplateLocale) {
  return sanitizeSheetName(locale === 'zh-CN' ? sheet.label : sheet.fileSlug)
}

export function getTemplateColumnHeader(column: TemplateColumnDefinition, locale: OfficialTemplateLocale) {
  return locale === 'zh-CN' ? column.zhLabel || column.label : column.key
}

export function getTemplateColumnAliases(column: TemplateColumnDefinition) {
  return Array.from(new Set([column.key, column.label, column.zhLabel].filter(Boolean))) as string[]
}
