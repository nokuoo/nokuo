import { shallowRef } from 'vue'
import { getConfigCategories } from './categories'
import type { ConfigCategoryId, ConfigTemplateDefinition } from './types'
import { getBuiltinConfigTemplates } from './definitions'

export function getConfigTemplates(): ConfigTemplateDefinition[] {
  return getBuiltinConfigTemplates()
}

const customTemplatesRef = shallowRef<ConfigTemplateDefinition[]>([])

export function getConfigCategory(categoryId: ConfigCategoryId) {
  return getConfigCategories().find((category) => category.id === categoryId)
}

export function getConfigTemplate(templateId?: string | null) {
  if (!templateId) return undefined
  return getConfigTemplates().find((template) => template.id === templateId) || customTemplatesRef.value.find((template) => template.id === templateId)
}

export function getAllConfigTemplates() {
  return [...getConfigTemplates(), ...customTemplatesRef.value]
}

export function setCustomConfigTemplates(templates: ConfigTemplateDefinition[]) {
  customTemplatesRef.value = templates.map((template) => ({ ...template, source: 'custom' }))
}

export function getOfficialTemplate(templateId?: string | null) {
  return templateId ? getConfigTemplates().find((template) => template.id === templateId && Boolean(template.officialTemplate)) : undefined
}
