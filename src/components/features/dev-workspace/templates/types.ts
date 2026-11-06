export type ConfigCategoryId =
  | 'project-entry'
  | 'credentials'
  | 'infrastructure'
  | 'external-services'
  | 'delivery'

export type TemplateFormType =
  | 'website'
  | 'panel'
  | 'account'
  | 'database'
  | 'server'
  | 'apikey'
  | 'aiprovider'
  | 'platform'
  | 'devaccess'

export type TemplateFieldType =
  | 'text'
  | 'password'
  | 'number'
  | 'url'
  | 'textarea'
  | 'select'
  | 'date'
  | 'key-value'

export interface ConfigCategoryDefinition {
  id: ConfigCategoryId
  name: string
  description: string
  order: number
}

export interface VisibleWhenCondition {
  field: string
  equals?: string | number | boolean
  notEquals?: string | number | boolean
  in?: Array<string | number | boolean>
  notIn?: Array<string | number | boolean>
  and?: VisibleWhenCondition[]
}

export interface TemplateFieldDefinition {
  key: string
  label: string
  type: TemplateFieldType
  required?: boolean
  secret?: boolean
  placeholder?: string
  aliases?: string[]
  options?: Array<{ label: string; value: string | number }>
  visibleWhen?: VisibleWhenCondition
}

function checkCondition(condition: VisibleWhenCondition, values: Record<string, unknown>): boolean {
  const value = values[condition.field]

  let result = true
  if (condition.in) result = condition.in.includes(value as string | number | boolean)
  else if (condition.notIn) result = !condition.notIn.includes(value as string | number | boolean)
  else if (condition.equals !== undefined) result = value === condition.equals
  else if (condition.notEquals !== undefined) result = value !== condition.notEquals

  if (result && condition.and) {
    for (const sub of condition.and) {
      if (!checkCondition(sub, values)) return false
    }
  }

  return result
}

export function isTemplateFieldVisible(field: TemplateFieldDefinition, values: Record<string, unknown>) {
  const condition = field.visibleWhen
  if (!condition) return true
  return checkCondition(condition, values)
}

export type TemplateExportProfile =
  | 'website'
  | 'panel'
  | 'account'
  | 'database'
  | 'server'
  | 'access-credential'
  | 'webhook'
  | 'ai-provider'
  | 'object-storage'
  | 'oauth-application'
  | 'platform'
  | 'devaccess'
  | 'env-file'
  | 'ssh-config'
  | 'tls-certificate'

export type DbType = 'mysql' | 'postgresql' | 'mongodb' | 'sqlite' | 'oracle' | 'sqlserver' | 'other'
export type ServerType = 'ssh' | 'docker' | 'kubernetes' | 'other'
export type WebsiteType = 'production' | 'staging' | 'admin' | 'api' | 'docs' | 'custom'
export type PanelType = 'bt' | '1panel' | 'aapanel' | 'cpanel' | 'plesk' | 'custom'
export type AccountType = 'admin' | 'backend' | 'test' | 'support' | 'demo' | 'dbadmin' | 'panel' | 'platform' | 'custom'
export type AccessType = 'git' | 'package' | 'cicd' | 'registry' | 'sshconfig' | 'env' | 'debug' | 'custom'
export type AuthType = 'password' | 'key'

export const DB_TYPES: DbType[] = ['mysql', 'postgresql', 'mongodb', 'sqlite', 'oracle', 'sqlserver', 'other']
export const SERVER_TYPES: ServerType[] = ['ssh', 'docker', 'kubernetes', 'other']
export const WEBSITE_TYPES: WebsiteType[] = ['production', 'staging', 'admin', 'api', 'docs', 'custom']
export const PANEL_TYPES: PanelType[] = ['bt', '1panel', 'aapanel', 'cpanel', 'plesk', 'custom']
export const ACCOUNT_TYPES: AccountType[] = ['admin', 'backend', 'test', 'support', 'demo', 'dbadmin', 'panel', 'platform', 'custom']
export const ACCESS_TYPES: AccessType[] = ['git', 'package', 'cicd', 'registry', 'sshconfig', 'env', 'debug', 'custom']
export const AUTH_TYPES: AuthType[] = ['password', 'key']

export function isDbType(value: unknown): value is DbType {
  return typeof value === 'string' && DB_TYPES.includes(value as DbType)
}
export function isServerType(value: unknown): value is ServerType {
  return typeof value === 'string' && SERVER_TYPES.includes(value as ServerType)
}
export function isWebsiteType(value: unknown): value is WebsiteType {
  return typeof value === 'string' && WEBSITE_TYPES.includes(value as WebsiteType)
}
export function isPanelType(value: unknown): value is PanelType {
  return typeof value === 'string' && PANEL_TYPES.includes(value as PanelType)
}
export function isAccountType(value: unknown): value is AccountType {
  return typeof value === 'string' && ACCOUNT_TYPES.includes(value as AccountType)
}
export function isAccessType(value: unknown): value is AccessType {
  return typeof value === 'string' && ACCESS_TYPES.includes(value as AccessType)
}
export function isAuthType(value: unknown): value is AuthType {
  return typeof value === 'string' && AUTH_TYPES.includes(value as AuthType)
}

export interface TemplateOfficialTemplateDefinition {
  fileSlug?: string
  sampleRows: Array<Record<string, string | number>>
}

export interface ProviderPreset {
  value: string
  label: string
  fields: Array<{
    key: string
    label: string
    placeholder: string
    type?: 'text' | 'password'
  }>
}

export interface ConfigTemplateDefinition {
  id: string
  categoryId: ConfigCategoryId
  formType: TemplateFormType
  name: string
  description: string
  keywords: string[]
  tags: string[]
  icon: string
  order: number
  defaultValues?: Record<string, unknown>
  fields: TemplateFieldDefinition[]
  capabilities?: Array<'test-url' | 'test-s3'>
  exportProfile?: TemplateExportProfile
  providers?: ProviderPreset[]
  officialTemplate?: TemplateOfficialTemplateDefinition
  source?: 'builtin' | 'custom'
  createdAt?: number
  updatedAt?: number
}

export interface ConfigTemplateSelection {
  templateId: string
  categoryId: ConfigCategoryId
  type: TemplateFormType
  defaultValues: Record<string, unknown>
}
