import type { ConfigItem } from '@/stores/devWorkspace'
import { t } from '@/i18n'
import { readItemValue } from './devWorkspaceSchema'
import { getConfigTemplate } from './templates'
import { getExportFormatPrefix } from './export-format-labels'
import { getConfigTypeLabel } from './labels'

export interface ExportFormatOption {
  id: string
  label: string
  value: string
  disabledReason?: string
}

export type ExportFormatProvider = (item: ConfigItem) => ExportFormatOption[]

const enc = encodeURIComponent

const toJson = (obj: Record<string, unknown>): string => JSON.stringify(obj, null, 2)

const toYamlScalar = (value: unknown): string => {
  if (value === null) return 'null'
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  const text = String(value)
  return /^[A-Za-z0-9_./:@-]+$/.test(text) ? text : JSON.stringify(text)
}

function toYaml(value: unknown, indent = 0): string {
  const prefix = ' '.repeat(indent)
  if (Array.isArray(value)) {
    return value.map((item) => `${prefix}- ${toYamlScalar(item)}`).join('\n')
  }
  if (!value || typeof value !== 'object') return `${prefix}${toYamlScalar(value)}`

  return Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined && item !== '')
    .map(([key, item]) => {
      if (item && typeof item === 'object') {
        return `${prefix}${key}:\n${toYaml(item, indent + 2)}`
      }
      return `${prefix}${key}: ${toYamlScalar(item)}`
    })
    .join('\n')
}

function buildDockerComposeEnvironment(item: ConfigItem) {
  return buildProjectEnvAggregate([item], { format: 'docker-compose' })
}

const toEnvLine = (key: string, value: string | number | boolean | undefined | null): string => {
  if (value === undefined || value === null || value === '') return ''
  const str = String(value)
  const needsQuote = /[\s"#'\\$`!]/.test(str)
  return `${key}=${needsQuote ? `"${str.replace(/"/g, '\\"')}"` : str}`
}

const toEnvBlock = (entries: Array<[string, string | number | boolean | undefined | null]>) => {
  return entries.map(([key, value]) => toEnvLine(key, value)).filter(Boolean).join('\n')
}

/** Read a field from item.fields as string | number | boolean | undefined — typed accessor replacing `as Record<string, any>` casts. */
function fieldVal(item: ConfigItem, key: string): string | number | boolean | undefined {
  const v = item.fields[key]
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v === 'object') return JSON.stringify(v)
  return v
}

function pick(item: ConfigItem, keys: string[]) {
  const result: Record<string, unknown> = {}
  for (const key of keys) {
    const value = readItemValue(item, key)
    if (value !== undefined && value !== '') {
      result[key] = value
    }
  }
  return result
}

function buildJson(item: ConfigItem, keys: string[]) {
  const reserved = new Set(['type', 'name', 'templateId', 'categoryId', 'fields'])
  const fields = Object.entries(item.fields || {}).filter(([, value]) => value !== undefined && value !== '')
  const additional = Object.fromEntries(fields.filter(([key]) => !reserved.has(key)))
  const conflicts = Object.fromEntries(fields.filter(([key]) => reserved.has(key)))
  return toJson({
    type: item.type,
    name: item.name,
    templateId: item.templateId,
    categoryId: item.categoryId,
    ...pick(item, keys),
    ...additional,
    ...(Object.keys(conflicts).length ? { fields: conflicts } : {}),
  })
}

function buildDatabaseConnectionString(item: ConfigItem): string {
  const dbType = fieldVal(item, 'dbType') as string | undefined
  const host = fieldVal(item, 'host') as string | undefined
  const port = fieldVal(item, 'port') as number | string | undefined
  const database = fieldVal(item, 'database') as string | undefined
  const username = fieldVal(item, 'username') as string | undefined
  const password = fieldVal(item, 'password') as string | undefined

  const user = enc(username || '')
  const pass = enc(password || '')
  const hostPort = `${enc(host || 'localhost')}:${port || 3306}`
  const db = enc(database || '')

  switch (dbType) {
    case 'mysql':
      return `mysql://${user}:${pass}@${hostPort}/${db}`
    case 'postgresql':
      return `postgresql://${user}:${pass}@${hostPort}/${db}`
    case 'mongodb':
      return `mongodb://${user}:${pass}@${hostPort}/${db}`
    case 'sqlserver':
      return `sqlserver://${enc(host || 'localhost')}:${port || 1433};database=${db};user=${user};password=${pass}`
    case 'oracle':
      return `oracle://${user}:${pass}@${hostPort}/${db}`
    default:
      return `db://${user}:${pass}@${hostPort}/${db}`
  }
}

function getDatabaseFormats(item: ConfigItem): ExportFormatOption[] {
  const host = fieldVal(item, 'host')
  const port = fieldVal(item, 'port')
  const username = fieldVal(item, 'username')
  const password = fieldVal(item, 'password')

  if (item.templateId === 'cache-service') {
    return [
      {
        id: 'env',
        label: t('devWorkspace.exportFormats.envWithSecrets'),
        value: toEnvBlock([
          ['CACHE_TYPE', fieldVal(item, 'cacheType')],
          ['CACHE_HOST', host],
          ['CACHE_PORT', port],
          ['CACHE_DATABASE', fieldVal(item, 'databaseIndex')],
          ['CACHE_USERNAME', username],
          ['CACHE_PASSWORD', password],
          ['CACHE_TLS', fieldVal(item, 'tlsEnabled')],
        ]),
      },
      {
        id: 'json',
        label: t('devWorkspace.exportFormats.jsonObject'),
        value: buildJson(item, ['cacheType', 'host', 'port', 'databaseIndex', 'username', 'password', 'tlsEnabled', 'note']),
      },
    ]
  }

  if (item.templateId === 'message-broker') {
    return [
      {
        id: 'env',
        label: t('devWorkspace.exportFormats.envWithSecrets'),
        value: toEnvBlock([
          ['BROKER_TYPE', fieldVal(item, 'brokerType')],
          ['BROKER_HOST', host],
          ['BROKER_PORT', port],
          ['BROKER_USERNAME', username],
          ['BROKER_PASSWORD', password],
          ['BROKER_TLS', fieldVal(item, 'tlsEnabled')],
        ]),
      },
      {
        id: 'json',
        label: t('devWorkspace.exportFormats.jsonObject'),
        value: buildJson(item, ['brokerType', 'host', 'port', 'username', 'password', 'tlsEnabled', 'note']),
      },
    ]
  }

  const database = fieldVal(item, 'database')
  const missingConnFields = []
  if (!host) missingConnFields.push('host')
  if (!database) missingConnFields.push('database')
  const connDisabled = missingConnFields.length > 0
    ? t('devWorkspace.exportFormats.missingFields', { fields: missingConnFields.join(', ') })
    : undefined

  return [
    {
      id: 'connection-string',
      label: t('devWorkspace.exportFormats.databaseConnectionString'),
      value: connDisabled ? '' : buildDatabaseConnectionString(item),
      disabledReason: connDisabled,
    },
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['DB_TYPE', fieldVal(item, 'dbType')],
        ['DB_HOST', host],
        ['DB_PORT', port],
        ['DB_NAME', database],
        ['DB_USER', username],
        ['DB_PASSWORD', password],
        ['DATABASE_URL', connDisabled ? '' : buildDatabaseConnectionString(item)],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['dbType', 'host', 'port', 'database', 'username', 'password', 'note']),
    },
  ]
}

function buildServerSshConfig(item: ConfigItem): string {
  const lines: string[] = []
  lines.push(`Host ${item.name || fieldVal(item, 'host') || 'server'}`)
  lines.push(`  HostName ${fieldVal(item, 'host') || 'localhost'}`)
  lines.push(`  User ${fieldVal(item, 'username') || ''}`)
  lines.push(`  Port ${fieldVal(item, 'port') || 22}`)
  if (fieldVal(item, 'authType') === 'key' && fieldVal(item, 'privateKey')) {
    const privateKey = String(fieldVal(item, 'privateKey'))
    if (/-----BEGIN [^-]*PRIVATE KEY-----|[\r\n]/.test(privateKey)) {
      lines.push(`  # ${t('devWorkspace.exportFormats.sshPrivateKeyNeedsFile')}`)
    } else {
      lines.push(`  IdentityFile ${privateKey}`)
    }
  } else if (fieldVal(item, 'authType') === 'password' && fieldVal(item, 'password')) {
    lines.push('  # Auth method: password')
  }
  return lines.join('\n')
}

function buildServerSshCommand(item: ConfigItem): string {
  const port = fieldVal(item, 'port') || 22
  const user = fieldVal(item, 'username') || 'root'
  const host = fieldVal(item, 'host') || 'localhost'
  const sshArgs = port === 22
    ? `ssh ${user}@${host}`
    : `ssh -p ${port} ${user}@${host}`
  const password = fieldVal(item, 'password')

  if (fieldVal(item, 'authType') !== 'password' || !password) return sshArgs

  // ssh 本身不支持从命令行传密码；sshpass 通过 SSHPASS 环境变量读取密码。
  const shellQuotedPassword = `'${String(password).replace(/'/g, `'\\''`)}'`
  return `SSHPASS=${shellQuotedPassword} sshpass -e ${sshArgs}`
}

function getServerFormats(item: ConfigItem): ExportFormatOption[] {
  const host = fieldVal(item, 'host')
  const port = fieldVal(item, 'port')
  const username = fieldVal(item, 'username')
  const serverType = String(fieldVal(item, 'serverType') || 'ssh')

  // Docker / Kubernetes: no SSH-style exports
  if (serverType !== 'ssh' && serverType !== 'other') {
    return [
      {
        id: 'env',
        label: t('devWorkspace.exportFormats.envWithSecrets'),
        value: toEnvBlock([
          ['SERVER_TYPE', serverType],
          ['SERVER_HOST', host],
          ['SERVER_PORT', port],
        ]),
      },
      {
        id: 'json',
        label: t('devWorkspace.exportFormats.jsonObject'),
        value: buildJson(item, ['serverType', 'host', 'port', 'username', 'authType', 'password', 'privateKey', 'note']),
      },
    ]
  }

  // SSH / other: full SSH exports
  const missingSshFields = []
  if (!host) missingSshFields.push('host')
  if (!username) missingSshFields.push('username')
  const sshDisabled = missingSshFields.length > 0
    ? t('devWorkspace.exportFormats.missingFields', { fields: missingSshFields.join(', ') })
    : undefined

  return [
    {
      id: 'ssh-config',
      label: t('devWorkspace.exportFormats.sshConfig'),
      value: sshDisabled ? '' : buildServerSshConfig(item),
      disabledReason: sshDisabled,
    },
    {
      id: 'ssh-command',
      label: t('devWorkspace.exportFormats.sshCommand'),
      value: sshDisabled ? '' : buildServerSshCommand(item),
      disabledReason: sshDisabled,
    },
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['SSH_HOST', host],
        ['SSH_PORT', port],
        ['SSH_USER', username],
        ['SSH_AUTH_TYPE', fieldVal(item, 'authType')],
        ...(fieldVal(item, 'authType') === 'password'
          ? [['SSH_PASSWORD', fieldVal(item, 'password')] as [string, string]]
          : [['SSH_PRIVATE_KEY', fieldVal(item, 'privateKey')] as [string, string]]),
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['serverType', 'host', 'port', 'username', 'authType', 'password', 'privateKey', 'note']),
    },
  ]
}

function getAccessCredentialFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['API_PROVIDER', fieldVal(item, 'provider')],
        ['API_KEY', fieldVal(item, 'key')],
        ['API_SECRET', fieldVal(item, 'secret')],
        ['API_ENDPOINT', fieldVal(item, 'endpoint')],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['provider', 'key', 'secret', 'endpoint', 'note']),
    },
  ]
}

function getWebhookFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['WEBHOOK_URL', fieldVal(item, 'endpoint')],
        ['WEBHOOK_SECRET', fieldVal(item, 'secret')],
        ['WEBHOOK_NAME', item.name],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['endpoint', 'secret', 'note']),
    },
  ]
}

function getAiProviderFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['AI_PROVIDER', fieldVal(item, 'provider')],
        ['AI_API_KEY', fieldVal(item, 'apiKey')],
        ['AI_ENDPOINT', fieldVal(item, 'endpoint')],
        ['AI_DEFAULT_MODEL', fieldVal(item, 'defaultModel')],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['provider', 'apiKey', 'endpoint', 'defaultModel', 'note']),
    },
  ]
}

function getWebsiteFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envPairs'),
      value: toEnvBlock([
        ['WEBSITE_URL', fieldVal(item, 'url')],
        ['WEBSITE_TYPE', fieldVal(item, 'websiteType')],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['websiteType', 'url', 'note']),
    },
  ]
}

function getPanelFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['PANEL_URL', fieldVal(item, 'url')],
        ['PANEL_USERNAME', fieldVal(item, 'username')],
        ['PANEL_PASSWORD', fieldVal(item, 'password')],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['url', 'username', 'password', 'note']),
    },
  ]
}

function getAccountFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['ACCOUNT_LOGIN_URL', fieldVal(item, 'loginUrl')],
        ['ACCOUNT_USERNAME', fieldVal(item, 'username')],
        ['ACCOUNT_PASSWORD', fieldVal(item, 'password')],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['loginUrl', 'username', 'password', 'note']),
    },
  ]
}

function getPlatformFormats(item: ConfigItem): ExportFormatOption[] {
  const metadata = readItemValue(item, 'metadata') as Record<string, unknown> | undefined

  const envEntries: Array<[string, string | number | boolean | undefined | null]> = [
    ['PLATFORM_TYPE', fieldVal(item, 'platformType')],
    ['PLATFORM_PROVIDER', fieldVal(item, 'provider')],
    ['PLATFORM_CONSOLE_URL', fieldVal(item, 'consoleUrl')],
    ['PLATFORM_USERNAME', fieldVal(item, 'username')],
    ['PLATFORM_CREDENTIAL', fieldVal(item, 'credential')],
  ]

  if (metadata && typeof metadata === 'object') {
    for (const [key, value] of Object.entries(metadata)) {
      if (typeof value === 'string' || typeof value === 'number') {
        envEntries.push([`PLATFORM_META_${key.toUpperCase()}`, value])
      }
    }
  }

  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock(envEntries),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['platformType', 'provider', 'consoleUrl', 'username', 'credential', 'note', 'metadata']),
    },
  ]
}

function getOAuthFormats(item: ConfigItem): ExportFormatOption[] {
  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['OAUTH_CLIENT_ID', fieldVal(item, 'clientId')],
        ['OAUTH_CLIENT_SECRET', fieldVal(item, 'clientSecret')],
        ['OAUTH_CONSOLE_URL', fieldVal(item, 'consoleUrl')],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['clientId', 'clientSecret', 'consoleUrl', 'note']),
    },
  ]
}

function getObjectStorageSecret(item: ConfigItem) {
  const metadata = readItemValue(item, 'metadata') as Record<string, any> | undefined
  return metadata?.secretAccessKey
    || metadata?.accessKeySecret
    || metadata?.secretKey
    || fieldVal(item, 'accessKeySecret')
    || fieldVal(item, 'credential')
    || ''
}

function getObjectStorageAccessKeyId(item: ConfigItem) {
  const metadata = readItemValue(item, 'metadata') as Record<string, any> | undefined
  return metadata?.accessKeyId
    || metadata?.accessKeyID
    || metadata?.secretId
    || fieldVal(item, 'accessKeyId')
    || fieldVal(item, 'username')
    || ''
}

function getObjectStorageFormats(item: ConfigItem): ExportFormatOption[] {
  const endpoint = String(fieldVal(item, 'endpoint') || '')
  const region = String(fieldVal(item, 'region') || '')
  const bucket = String(fieldVal(item, 'bucket') || '')

  return [
    {
      id: 'env',
      label: t('devWorkspace.exportFormats.envWithSecrets'),
      value: toEnvBlock([
        ['STORAGE_PROVIDER', fieldVal(item, 'provider')],
        ['S3_ENDPOINT', endpoint],
        ['S3_REGION', region],
        ['S3_BUCKET', bucket],
        ['S3_ACCESS_KEY_ID', getObjectStorageAccessKeyId(item)],
        ['S3_SECRET_ACCESS_KEY', getObjectStorageSecret(item)],
      ]),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['provider', 'endpoint', 'region', 'bucket', 'consoleUrl', 'metadata', 'note']),
    },
  ]
}

function getDevAccessFormats(item: ConfigItem): ExportFormatOption[] {
  const accessType = fieldVal(item, 'accessType') as string | undefined
  const content = fieldVal(item, 'content') as string | undefined
  const formats: ExportFormatOption[] = []

    if (accessType === 'sshconfig' && content) {
    formats.push({
      id: 'ssh-config',
      label: t('devWorkspace.exportFormats.sshConfig'),
      value: content,
    })
  }

  if (accessType === 'env' && content) {
    formats.push({
      id: 'raw-env',
      label: t('devWorkspace.exportFormats.envPairs'),
      value: content,
    })
  }

  formats.push({
    id: 'env',
    label: t('devWorkspace.exportFormats.envWithSecrets'),
    value: toEnvBlock([
      ['DEVACCESS_TYPE', accessType],
      ['DEVACCESS_PROVIDER', fieldVal(item, 'provider')],
      ['DEVACCESS_URL', fieldVal(item, 'url')],
      ['DEVACCESS_USERNAME', fieldVal(item, 'username')],
      ['DEVACCESS_SECRET', fieldVal(item, 'secret')],
    ]),
  })

  formats.push({
    id: 'json',
    label: t('devWorkspace.exportFormats.jsonObject'),
    value: buildJson(item, ['accessType', 'provider', 'url', 'username', 'secret', 'content', 'note']),
  })

  return formats
}

function getEnvFileFormats(item: ConfigItem): ExportFormatOption[] {
  const content = fieldVal(item, 'content') as string | undefined
  const formats = getDevAccessFormats(item)
  if (!formats.some((format) => format.id === 'raw-env') && content) {
    formats.unshift({
      id: 'raw-env',
      label: t('devWorkspace.exportFormats.rawEnvText'),
      value: content,
    })
  }
  return formats
}

function getTlsCertificateFormats(item: ConfigItem): ExportFormatOption[] {
  const content = fieldVal(item, 'content') as string | undefined
  const secret = fieldVal(item, 'secret') as string | undefined
  return [
    {
      id: 'certificate',
      label: t('devWorkspace.exportFormats.certificateContent'),
      value: content,
      disabledReason: content ? undefined : t('devWorkspace.exportFormats.missingCertificateContent'),
    },
    {
      id: 'private-key',
      label: t('devWorkspace.exportFormats.privateKeyContent'),
      value: secret,
      disabledReason: secret ? undefined : t('devWorkspace.exportFormats.missingPrivateKey'),
    },
    {
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, ['content', 'secret', 'note']),
    },
  ]
}

const defaultExportFormatProviders: Record<string, ExportFormatProvider> = {
  database: getDatabaseFormats,
  server: getServerFormats,
  'access-credential': getAccessCredentialFormats,
  webhook: getWebhookFormats,
  'ai-provider': getAiProviderFormats,
  aiprovider: getAiProviderFormats,
  website: getWebsiteFormats,
  panel: getPanelFormats,
  account: getAccountFormats,
  'oauth-application': getOAuthFormats,
  'object-storage': getObjectStorageFormats,
  'env-file': getEnvFileFormats,
  'ssh-config': getDevAccessFormats,
  'tls-certificate': getTlsCertificateFormats,
  platform: getPlatformFormats,
  devaccess: getDevAccessFormats,
  apikey: getAccessCredentialFormats,
}

const exportFormatProviders = new Map<string, ExportFormatProvider>(Object.entries(defaultExportFormatProviders))

export function registerExportFormatProvider(profile: string, provider: ExportFormatProvider) {
  exportFormatProviders.set(profile, provider)
}

export function resetExportFormatProviders() {
  exportFormatProviders.clear()
  for (const [profile, provider] of Object.entries(defaultExportFormatProviders)) {
    exportFormatProviders.set(profile, provider)
  }
}

function buildPlainText(item: ConfigItem): string {
  const lines: string[] = []
  const template = getConfigTemplate(item.templateId)

  lines.push(item.name)
  lines.push(t('devWorkspace.exportFormats.typeLine', { type: getConfigTypeLabel(item.type) }))
  if (template) lines.push(t('devWorkspace.exportFormats.templateLine', { name: template.name }))
  lines.push('')

  const fields = item.fields || {}
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null || value === '') continue
    if (typeof value === 'object' && !Array.isArray(value)) {
      const sub = value as Record<string, unknown>
      if (Object.keys(sub).length === 0) continue
      lines.push(`${key}:`)
      for (const [subKey, subValue] of Object.entries(sub)) {
        if (subValue !== undefined && subValue !== null && subValue !== '') {
          lines.push(`  ${subKey}: ${subValue}`)
        }
      }
    } else {
      lines.push(`${key}: ${value}`)
    }
  }

  return lines.join('\n')
}

export function getExportFormats(item: ConfigItem): ExportFormatOption[] {
  const template = getConfigTemplate(item.templateId)
  const profile = template?.exportProfile || item.type
  const provider = profile ? exportFormatProviders.get(profile) : undefined
  const defaultProvider = profile ? defaultExportFormatProviders[profile] : undefined
  const fallbackProvider = defaultProvider || defaultExportFormatProviders[item.type]

  const baseFormats = provider
    ? provider(item)
    : fallbackProvider
      ? fallbackProvider(item)
      : [{ id: 'json', label: t('devWorkspace.exportFormats.jsonObject'), value: toJson(item as unknown as Record<string, unknown>) }]

  const finalFormats = [...baseFormats]

  if (template?.source === 'custom' && !finalFormats.some((format) => format.id === 'json')) {
    finalFormats.push({
      id: 'json',
      label: t('devWorkspace.exportFormats.jsonObject'),
      value: buildJson(item, []),
    })
  }

  finalFormats.push({
    id: 'plain-text',
    label: t('devWorkspace.exportFormats.plainText'),
    value: buildPlainText(item),
  })
  finalFormats.push({
    id: 'yaml',
    label: t('devWorkspace.exportFormats.yamlObject'),
    value: toYaml({
      type: item.type,
      name: item.name,
      templateId: item.templateId,
      categoryId: item.categoryId,
      ...item.fields,
    }),
  })
  finalFormats.push({
    id: 'docker-compose-env',
    label: t('devWorkspace.exportFormats.dockerComposeEnv'),
    value: buildDockerComposeEnvironment(item),
    disabledReason: collectConfigEnvEntries(item).length > 0 ? undefined : t('devWorkspace.exportFormats.noExportableFields'),
  })

  return finalFormats
}

export function hasAvailableFormats(item: ConfigItem): boolean {
  return getExportFormats(item).some((option) => !option.disabledReason)
}

/**
 * 项目级环境变量聚合导出。
 *
 * 把一组配置（通常是某个项目的全部配置）聚合成一份 .env 文件。
 * 每条配置的字段按 `${TYPE_PREFIX}_${FIELD}` 规范化为大写键，同名键冲突时
 * 用配置名作为前缀消歧。metadata 子字段展开到顶层。
 */
export interface ProjectEnvAggregateOptions {
  /** 键命名风格：flat = KEY=value（默认）；docker-compose = environment: 块 */
  format?: 'flat' | 'docker-compose'
  /** 是否在每条配置前插入分组注释 */
  groupByConfig?: boolean
}

function normalizeEnvKey(raw: string): string {
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
}

function sanitizeNamePrefix(name: string): string {
  let result = ''
  for (const ch of name) {
    const code = ch.charCodeAt(0)
    const isAsciiLetterOrDigit = (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
    if (isAsciiLetterOrDigit || code > 127) {
      result += ch
    } else {
      result += '_'
    }
  }
  return result.replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24)
}

function configNamePrefix(name: string): string {
  return sanitizeNamePrefix(name)
}

function collectConfigEnvEntries(item: ConfigItem): Array<[string, string | number | boolean]> {
  const entries: Array<[string, string | number | boolean]> = []
  const prefix = getExportFormatPrefix(item.type)
  const fields = item.fields || {}

  for (const [key, value] of Object.entries(fields)) {
    if (key === 'metadata') {
      const metadata = value as Record<string, unknown> | undefined
      if (!metadata) continue
      for (const [metaKey, metaValue] of Object.entries(metadata)) {
        if (['string', 'number', 'boolean'].includes(typeof metaValue) && metaValue !== '') {
          entries.push([`${prefix}_${normalizeEnvKey(metaKey)}`, metaValue as string | number | boolean])
        }
      }
      continue
    }
    if (['string', 'number', 'boolean'].includes(typeof value) && value !== '') {
      entries.push([`${prefix}_${normalizeEnvKey(key)}`, value as string | number | boolean])
    }
  }

  return entries
}

export function buildProjectEnvAggregate(
  items: ConfigItem[],
  options: ProjectEnvAggregateOptions = {},
): string {
  const { format = 'flat', groupByConfig = true } = options
  const seen = new Map<string, { value: string | number | boolean; owner: string }>()
  const sections: Array<{ name: string; entries: Array<[string, string | number | boolean]> }> = []

  for (const item of items) {
    const rawEntries = collectConfigEnvEntries(item)
    if (rawEntries.length === 0) continue

    // 全局去重 + 冲突消歧（同名键不同值时，后来者用自身配置名前缀消歧）
    const resolvedEntries: Array<[string, string | number | boolean]> = []
    const localSeen = new Set<string>()

    for (const [key, value] of rawEntries) {
      const existing = seen.get(key)

      if (existing && existing.value === value) {
        // 相同值：全局去重，跳过
        continue
      }

      let finalKey = key

      if (existing) {
        // 冲突：后来者用自身配置名前缀消歧
        finalKey = `${configNamePrefix(item.name)}_${key}`
        let dedupeCounter = 2
        while (seen.has(finalKey)) {
          finalKey = `${configNamePrefix(item.name)}_${key}_${dedupeCounter}`
          dedupeCounter += 1
        }
      }

      if (localSeen.has(finalKey)) continue
      localSeen.add(finalKey)
      seen.set(finalKey, { value, owner: item.name })
      resolvedEntries.push([finalKey, value])
    }

    if (resolvedEntries.length > 0) {
      sections.push({ name: item.name, entries: resolvedEntries })
    }
  }

  if (sections.length === 0) return ''

  if (format === 'docker-compose') {
    const allEntries = sections.flatMap((section) => section.entries)
    const lines = allEntries.map(([key, value]) => `  ${key}: ${toYamlScalar(value)}`)
    return ['environment:', ...lines].join('\n')
  }

  // flat .env
  const blocks: string[] = []
  for (const section of sections) {
    if (groupByConfig) {
      blocks.push(`# ${section.name}`)
    }
    blocks.push(toEnvBlock(section.entries))
  }
  return blocks.join('\n')
}
