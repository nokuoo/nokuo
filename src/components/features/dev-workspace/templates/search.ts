import type { ConfigCategoryId, ConfigTemplateDefinition, ConfigTemplateSelection } from './types'
import { getAllConfigTemplates, getConfigCategory, getOfficialTemplate, getConfigTemplates } from './lookup'

const DEFAULT_TEMPLATE_BY_FORM_TYPE: Record<ConfigTemplateDefinition['formType'], string> = {
  website: 'project-website',
  panel: 'admin-panel',
  account: 'login-account',
  database: 'database',
  server: 'server',
  apikey: 'access-credential',
  aiprovider: 'ai-provider',
  platform: 'payment',
  devaccess: 'git-repository',
}

export function getDefaultTemplateForFormType(formType: ConfigTemplateDefinition['formType']) {
  const defaultTemplateId = DEFAULT_TEMPLATE_BY_FORM_TYPE[formType]
  return getAllConfigTemplates().find((template) => template.id === defaultTemplateId)
    || getAllConfigTemplates().find((template) => template.formType === formType)
}

export function getTemplatesByCategory(categoryId: ConfigCategoryId) {
  return getAllConfigTemplates()
    .filter((template) => template.categoryId === categoryId)
    .sort((left, right) => left.order - right.order)
}

export function getOfficialTemplates() {
  return getConfigTemplates()
    .filter((template) => template.officialTemplate)
    .sort((left, right) => left.order - right.order)
}

export function getOfficialTemplateBySlug(slug: string) {
  const normalizedSlug = String(slug ?? '').trim().toLocaleLowerCase()
  return getOfficialTemplates().find((template) => {
    const fileSlug = template.officialTemplate?.fileSlug || template.id
    const normalizedFileSlug = String(fileSlug ?? '').trim().toLocaleLowerCase()
    const normalizedTemplateId = String(template.id ?? '').trim().toLocaleLowerCase()
    return normalizedFileSlug === normalizedSlug || normalizedTemplateId === normalizedSlug
  })
}

export function searchConfigTemplates(query: string, categoryId?: ConfigCategoryId | 'all') {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  return getAllConfigTemplates().filter((template) => {
    if (categoryId && categoryId !== 'all' && template.categoryId !== categoryId) return false
    if (!normalizedQuery) return true
    const category = getConfigCategory(template.categoryId)
    const haystack = [
      template.name, template.description, category?.name, ...template.keywords, ...template.tags,
      ...template.fields.flatMap((field) => [field.key, field.label, ...(field.aliases || [])]),
      ...(template.providers || []).flatMap((provider) => [
        provider.value, provider.label,
        ...provider.fields.flatMap((field) => [field.key, field.label, ...(field.aliases || [])]),
      ]),
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase()
    return haystack.includes(normalizedQuery)
  })
}

export function createTemplateSelection(template: ConfigTemplateDefinition): ConfigTemplateSelection {
  return {
    templateId: template.id,
    categoryId: template.categoryId,
    type: template.formType,
    defaultValues: {
      templateId: template.id,
      categoryId: template.categoryId,
      ...template.defaultValues,
    },
  }
}
