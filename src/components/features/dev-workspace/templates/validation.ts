import { t } from '@/i18n'
import { getConfigTemplate } from './registry'
import { isTemplateFieldVisible } from './types'

function toText(value: unknown) {
  return String(value ?? '').trim()
}

function readDraftValue(draft: Record<string, any>, key: string): unknown {
  const fields = draft.fields
  if (fields && typeof fields === 'object' && Object.prototype.hasOwnProperty.call(fields, key)) {
    return (fields as Record<string, unknown>)[key]
  }
  return draft[key]
}

export function validateTemplateDraft(draft: Record<string, any>): string | null {
  const name = toText(draft.name)
  const type = toText(draft.type)

  if (!name) {
    return t('devWorkspace.validation.configNameRequired')
  }

  if (!type) {
    return t('devWorkspace.validation.configTypeRequired')
  }

  const template = getConfigTemplate(toText(draft.templateId))
  if (!template) return null

  for (const field of template.fields) {
    if (!isTemplateFieldVisible(field, draft)) continue
    if (!field.required) continue
    const value = readDraftValue(draft, field.key)
    if (value === null || value === undefined || toText(value) === '') {
      return t('devWorkspace.validation.fillInField', { field: field.label })
    }
  }

  if (template.formType === 'platform' && !toText(readDraftValue(draft, 'provider'))) {
    return t('devWorkspace.validation.providerRequired')
  }

  return null
}
