import type { ConfigTemplateDefinition } from '../types'
import { getAppLocale } from '@/i18n'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

export function getCommonNameField() {
  return { key: 'name', label: tr('配置名称', 'Config name'), type: 'text' as const, required: true }
}

export function getNoteField() {
  return { key: 'note', label: tr('备注', 'Notes'), type: 'textarea' as const }
}

export type TemplateDef = ConfigTemplateDefinition
