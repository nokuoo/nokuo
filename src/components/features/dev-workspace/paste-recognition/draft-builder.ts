import { createDefaultConfig } from '../devWorkspaceSchema'
import { resolveConfigTemplateForDraft } from '../templates'
import { t } from '@/i18n'
import type { ConfigType } from '@/stores/devWorkspace'
import type {
  AccessType,
  AccountType,
  DbType,
  PanelType,
  ServerType,
  WebsiteType,
} from '../templates/types'
import {
  ACCESS_TYPE_KEYWORDS,
  ACCOUNT_KEYWORDS,
  AI_PROVIDER_KEYWORDS,
  DB_TYPE_BY_PROTOCOL,
  PANEL_KEYWORDS,
  SERVER_KEYWORDS,
  getTypeLabel,
  WEBSITE_KEYWORDS,
} from './dictionaries'
import { getUrlHost, getUrlPath, getUrlPort, safeUrl } from './text-utils'
import type { AiProviderLike, ParsedPasteDraftFields, PasteRecognitionResult } from './types'

function getLocalizedFallbackLabel(type: ConfigType) {
  switch (type) {
    case 'database':
      return t('devWorkspace.pasteRecognitionFallbacks.database')
    case 'panel':
      return t('devWorkspace.pasteRecognitionFallbacks.panel')
    case 'server':
      return t('devWorkspace.pasteRecognitionFallbacks.server')
    case 'website':
      return t('devWorkspace.pasteRecognitionFallbacks.website')
    case 'account':
      return t('devWorkspace.pasteRecognitionFallbacks.account')
    case 'apikey':
      return t('devWorkspace.pasteRecognitionFallbacks.apiKey')
    case 'aiprovider':
      return t('devWorkspace.pasteRecognitionFallbacks.aiConfig')
    case 'platform':
      return t('devWorkspace.pasteRecognitionFallbacks.platform')
    case 'devaccess':
    default:
      return t('devWorkspace.pasteRecognitionFallbacks.devAccess')
  }
}

function getLocalizedConfigSuffix() {
  return t('devWorkspace.pasteRecognitionFallbacks.config')
}

export function finalizeDraftFields(fields: ParsedPasteDraftFields, type: ConfigType) {
  const fallbackHost = fields.host || getUrlHost(fields.url || fields.loginUrl || fields.consoleUrl || '')
  const fallbackPath = getUrlPath(fields.url || fields.loginUrl || fields.consoleUrl || '')

  if (!fields.name) {
    switch (type) {
      case 'database': {
        const dbType = fields.dbType || 'mysql'
        fields.name = fields.database ? `${dbType.toUpperCase()} ${fields.database}` : `${dbType.toUpperCase()} ${fallbackHost || getLocalizedFallbackLabel(type)}`
        break
      }
      case 'panel':
        fields.name = `${getLocalizedFallbackLabel(type)} ${fallbackHost || fallbackPath || getLocalizedConfigSuffix()}`
        break
      case 'server':
        fields.name = `${getLocalizedFallbackLabel(type)} ${fallbackHost || getLocalizedConfigSuffix()}`
        break
      case 'website':
        fields.name = `${getLocalizedFallbackLabel(type)} ${fallbackHost || fallbackPath || getLocalizedConfigSuffix()}`
        break
      case 'account':
        fields.name = `${getLocalizedFallbackLabel(type)} ${fields.systemName || fallbackHost || getLocalizedConfigSuffix()}`
        break
      case 'apikey':
        fields.name = `${fields.provider || getLocalizedFallbackLabel(type)}`
        break
      case 'aiprovider':
        fields.name = `${fields.provider || getLocalizedFallbackLabel(type)}`
        break
      case 'platform':
        fields.name = `${fields.provider || getLocalizedFallbackLabel(type)}`
        break
      case 'devaccess':
      default:
        fields.name = `${fields.provider || getTypeLabel(type)}`
        break
    }
  }

  if (!fields.url) {
    if (fields.loginUrl) fields.url = fields.loginUrl
    if (fields.consoleUrl && !fields.url) fields.url = fields.consoleUrl
  }
  if (!fields.loginUrl && fields.url && type === 'account') fields.loginUrl = fields.url
  if (!fields.consoleUrl && fields.url && type === 'platform') fields.consoleUrl = fields.url
  if (!fields.host && fallbackHost && (type === 'database' || type === 'server' || type === 'panel')) fields.host = fallbackHost

  if (!fields.port && (type === 'database' || type === 'server')) {
    const url = safeUrl(fields.url || fields.loginUrl || fields.consoleUrl || '')
    if (url?.port) {
      const port = Number(url.port)
      if (Number.isFinite(port)) fields.port = port
    }
  }

  if (!fields.dbType && type === 'database') fields.dbType = 'mysql'
  if (!fields.serverType && type === 'server') fields.serverType = 'ssh'
  if (!fields.panelType && type === 'panel') fields.panelType = 'bt'
  if (!fields.accountType && type === 'account') fields.accountType = 'backend'
  if (!fields.websiteType && type === 'website') fields.websiteType = 'production'
  if (!fields.authType && type === 'server') fields.authType = fields.privateKey ? 'key' : 'password'
}

function inferDatabaseTypeFromFields(fields: ParsedPasteDraftFields): DbType {
  const text = `${fields.dbType || ''} ${fields.url || fields.loginUrl || fields.consoleUrl || ''}`.toLowerCase()
  const matched = Object.entries(DB_TYPE_BY_PROTOCOL).find(([protocol]) => text.includes(protocol))
  return (matched?.[1] || fields.dbType || 'mysql') as DbType
}

function inferPanelTypeFromText(fields: ParsedPasteDraftFields, rawText: string): PanelType {
  const matched = PANEL_KEYWORDS.find((item) => item.pattern.test(`${fields.name || ''} ${rawText} ${fields.url || fields.loginUrl || fields.consoleUrl || ''}`))
  return matched?.value || fields.panelType || 'bt'
}

function inferWebsiteTypeFromText(fields: ParsedPasteDraftFields, rawText: string): WebsiteType {
  const matched = WEBSITE_KEYWORDS.find((item) => item.pattern.test(`${fields.name || ''} ${rawText}`))
  return matched?.value || fields.websiteType || 'production'
}

function inferAccountTypeFromText(fields: ParsedPasteDraftFields, rawText: string): AccountType {
  const matched = ACCOUNT_KEYWORDS.find((item) => item.pattern.test(`${fields.name || ''} ${rawText}`))
  return matched?.value || fields.accountType || 'backend'
}

function inferServerTypeFromText(fields: ParsedPasteDraftFields, rawText: string): ServerType {
  const matched = SERVER_KEYWORDS.find((item) => item.pattern.test(`${fields.name || ''} ${rawText}`))
  return matched?.value || fields.serverType || 'ssh'
}

function inferAccessTypeFromText(fields: ParsedPasteDraftFields, rawText: string): AccessType {
  const matched = ACCESS_TYPE_KEYWORDS.find((item) => item.pattern.test(`${fields.name || ''} ${rawText}`))
  return matched?.value || fields.accessType || 'git'
}

function inferAiProviderType(fields: ParsedPasteDraftFields, rawText: string): AiProviderLike {
  const matched = AI_PROVIDER_KEYWORDS.find((item) => item.pattern.test(`${fields.provider || ''} ${rawText}`))
  return matched?.value || 'custom'
}

function appendNote(note: string | undefined, extra: string) {
  const base = String(note || '').trim()
  const next = String(extra || '').trim()
  if (!base) return next
  if (!next) return base
  if (base === next || base.split('\n').includes(next)) return base
  return `${base}\n${next}`
}

export function buildConfigDraftFromParsedPaste(
  result: PasteRecognitionResult,
  targetType: ConfigType = result.suggestedType,
): Record<string, any> {
  const fields = result.fields
  // createDefaultConfig 会把模板默认值同时写进 fields 和顶层。这里清空 fields，
  // 让顶层字段成为唯一来源——否则 normalize 时 readDraftValue 会优先读到
  // 模板默认值（例如 authType=password），把识别到的密钥配置覆盖掉。
  const base: Record<string, any> = { ...createDefaultConfig(targetType), fields: {} }
  const rawText = result.rawText
  const template = resolveConfigTemplateForDraft(targetType, fields as Record<string, unknown>, rawText)

  const metaFields = fields as ParsedPasteDraftFields & {
    environment?: string
    expiresAt?: number
    tags?: string[]
  }
  const withTemplate = <T extends Record<string, any>>(draft: T) => ({
    ...draft,
    templateId: template?.id || draft.templateId || '',
    categoryId: template?.categoryId || draft.categoryId || '',
    ...(metaFields.environment ? { environment: metaFields.environment } : {}),
    ...(typeof metaFields.expiresAt === 'number' && Number.isFinite(metaFields.expiresAt)
      ? { expiresAt: metaFields.expiresAt }
      : {}),
    ...(Array.isArray(metaFields.tags) && metaFields.tags.length > 0
      ? { tags: metaFields.tags }
      : {}),
  })

  switch (targetType) {
    case 'database': {
      const host = fields.host || getUrlHost(fields.url || fields.loginUrl || '')
      const port = fields.port || getUrlPort(fields.url || fields.loginUrl || '') || base.port
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${getLocalizedFallbackLabel('database')} ${fields.database || host || getLocalizedConfigSuffix()}`, dbType: inferDatabaseTypeFromFields(fields), host: host || base.host, port, database: fields.database || getUrlPath(fields.url || fields.loginUrl || '') || '', username: fields.username || '', password: fields.password || '', note })
    }
    case 'server': {
      const host = fields.host || getUrlHost(fields.url || fields.loginUrl || fields.consoleUrl || '')
      const port = fields.port || getUrlPort(fields.url || fields.loginUrl || fields.consoleUrl || '') || base.port
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${getLocalizedFallbackLabel('server')} ${host || getLocalizedConfigSuffix()}`, serverType: inferServerTypeFromText(fields, rawText), host: host || base.host, port, username: fields.username || '', authType: fields.authType || (fields.privateKey ? 'key' : 'password'), password: fields.password || '', privateKey: fields.privateKey || '', note })
    }
    case 'panel': {
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      const url = fields.url || fields.loginUrl || fields.consoleUrl || ''
      const panelNote = fields.consoleUrl && fields.consoleUrl !== url ? appendNote(note, t('devWorkspace.pasteRecognitionInternalUrl', { url: fields.consoleUrl })) : note
      return withTemplate({ ...base, name: fields.name || `${getLocalizedFallbackLabel('panel')} ${getUrlHost(url) || getLocalizedConfigSuffix()}`, panelType: inferPanelTypeFromText(fields, rawText), url, username: fields.username || '', password: fields.password || '', note: panelNote })
    }
    case 'account': {
      const loginUrl = fields.loginUrl || fields.url || fields.consoleUrl || ''
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${getLocalizedFallbackLabel('account')} ${fields.systemName || getUrlHost(loginUrl) || getLocalizedConfigSuffix()}`, accountType: inferAccountTypeFromText(fields, rawText), loginUrl, username: fields.username || '', password: fields.password || '', mfaNote: fields.mfaNote || '', systemName: fields.systemName || '', note })
    }
    case 'website': {
      const url = fields.url || fields.loginUrl || fields.consoleUrl || ''
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${getLocalizedFallbackLabel('website')} ${getUrlHost(url) || getLocalizedConfigSuffix()}`, websiteType: inferWebsiteTypeFromText(fields, rawText), url, note })
    }
    case 'apikey': {
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${fields.provider || getLocalizedFallbackLabel('apikey')}`, provider: fields.provider || '', key: fields.apiKey || fields.key || '', secret: fields.secret || '', endpoint: fields.endpoint || fields.url || fields.consoleUrl || '', note })
    }
    case 'aiprovider': {
      return withTemplate({ ...base, name: fields.name || `${fields.provider || getLocalizedFallbackLabel('aiprovider')}`, provider: inferAiProviderType(fields, rawText), apiKey: fields.apiKey || fields.key || '', endpoint: fields.endpoint || fields.url || fields.consoleUrl || '', defaultModel: fields.content || 'gpt-4o' })
    }
    case 'platform': {
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${fields.provider || getLocalizedFallbackLabel('platform')}`, platformType: fields.platformType || 'social', provider: fields.provider || fields.name || '', consoleUrl: fields.consoleUrl || fields.url || '', username: fields.username || '', credential: fields.apiKey || fields.key || fields.secret || '', note, metadata: { ...(fields.metadata || {}) } })
    }
    case 'devaccess':
    default: {
      const note = appendNote(fields.note, result.leftoverLines.join('\n'))
      return withTemplate({ ...base, name: fields.name || `${fields.provider || getLocalizedFallbackLabel('devaccess')}`, accessType: fields.accessType || inferAccessTypeFromText(fields, rawText), provider: fields.provider || '', url: fields.url || fields.loginUrl || fields.consoleUrl || '', username: fields.username || '', secret: fields.secret || fields.key || fields.apiKey || '', content: fields.content || '', note })
    }
  }
}
