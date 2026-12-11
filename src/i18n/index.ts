import { createI18n } from 'vue-i18n'
import { browserStorage } from '../services/browser-storage'
import { host } from '@/platform/host'
import zhCN from '../locales/zh-CN.json'
import enUS from '../locales/en-US.json'

const zhMessages: Record<string, unknown> = {
  ...zhCN,
  tableMenu: (zhCN as any).tableMenu ?? (zhCN as any).editor?.tableMenu,
  projectManager: (zhCN as any).devWorkspace?.projectManager,
}

const enMessages: Record<string, unknown> = {
  ...enUS,
  projectManager: (enUS as any).devWorkspace?.projectManager,
}
const LANGUAGE_STORAGE_KEY = 'nokuo-language'
const LEGACY_LANGUAGE_STORAGE_KEY = 'melon-language'
export type AppLocale = 'zh-CN' | 'en-US'

function resolveInitialLocale(): AppLocale {
  const stored = browserStorage.getStringWithFallback(LANGUAGE_STORAGE_KEY, LEGACY_LANGUAGE_STORAGE_KEY)
  return stored === 'en-US' ? 'en-US' : 'zh-CN'
}

const i18n = createI18n({
  legacy: false, // Use Composition API
  locale: resolveInitialLocale(), // Default locale
  fallbackLocale: 'en-US',
  messages: {
    'zh-CN': zhMessages,
    'en-US': enMessages,
    'zh': zhMessages,
    'en': enMessages
  }
})

export const t = i18n.global.t
export const supportedLocales: Array<{ value: AppLocale; label: string }> = [
  { value: 'zh-CN', label: '中文' },
  { value: 'en-US', label: 'English' },
]

function setI18nLocale(locale: AppLocale) {
  const globalLocale = i18n.global.locale as unknown
  if (globalLocale && typeof globalLocale === 'object' && 'value' in globalLocale) {
    ;(globalLocale as { value: AppLocale }).value = locale
    return
  }

  ;(i18n.global as unknown as { locale: AppLocale }).locale = locale
}

function readI18nLocale(): string {
  const globalLocale = i18n.global.locale as unknown
  if (globalLocale && typeof globalLocale === 'object' && 'value' in globalLocale) {
    return String((globalLocale as { value: unknown }).value)
  }
  return String(globalLocale)
}

export function setAppLocale(locale: AppLocale) {
  setI18nLocale(locale)
  browserStorage.setString(LANGUAGE_STORAGE_KEY, locale)
  if (host.runtime.isDesktop) {
    void host.storage.setValue(LANGUAGE_STORAGE_KEY, locale)
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale
  }
}

export function getAppLocale(): AppLocale {
  const current = readI18nLocale()
  return current === 'en-US' ? 'en-US' : 'zh-CN'
}

setAppLocale(resolveInitialLocale())
export default i18n
