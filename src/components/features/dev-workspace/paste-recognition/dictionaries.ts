import type { ConfigType } from '@/stores/devWorkspace'
import { t } from '@/i18n'
import type {
  AccessType,
  AccountType,
  DbType,
  PanelType,
  ServerType,
  WebsiteType,
} from '../templates/types'
import type { ParsedPasteDraftFields } from './types'
import { normalizeKey } from './text-utils'

export const FIELD_ALIASES: Array<{ key: keyof ParsedPasteDraftFields; aliases: string[] }> = [
  { key: 'name', aliases: ['名称', '标题', '配置名称', '项目', '系统', '备注名', '项目名', '配置名', '实例名', '服务器名', '服务名', '别名', '站点名', '小程序名称'] },
  { key: 'url', aliases: ['地址', '网址', '链接', '外部地址', '外网地址', '外部链接', 'url', 'uri', 'site', 'website', '访问地址', '地址url', '公共地址', '服务器地址', '项目地址', '主页', '首页', '域名'] },
  { key: 'loginUrl', aliases: ['登录地址', '登录链接', '登录页', '登录页地址', '登录网址', '登录入口', 'loginurl', '登录地址url'] },
  { key: 'consoleUrl', aliases: ['控制台地址', '控制台链接', '后台地址', '后台链接', '内部地址', '内网地址', '内部链接', '面板地址', '管理地址', '管理中心', '管理后台', '管理面板', '面板入口'] },
  { key: 'host', aliases: ['主机', '主机地址', '服务器地址', 'host', 'hostname', 'ip', 'ip地址', '服务器ip', 'server', '服务器', '主机号', '主机ip'] },
  { key: 'port', aliases: ['端口', 'port', '端口号', 'port号'] },
  { key: 'database', aliases: ['数据库', '库名', 'db', 'database', 'dbname', '数据库名', '数据库实例', 'db名', '数据库名称', 'schema'] },
  { key: 'username', aliases: ['用户名', '账号', '账户', '面板用户', '登录用户', '账户名', '账号名', '登录账号', 'user', 'username', 'login', '用户', '管理员', 'admin用户', '登录名', '邮箱', 'email', '邮箱地址', '账号邮箱'] },
  { key: 'password', aliases: ['密码', '面板密码', '登录密码', '访问密码', 'pass', 'password', 'pwd', '口令', '登录口令', '访问口令', '密码secret', '凭证', '凭证密码', 'passwd', '密码p', '密码pwd'] },
  { key: 'provider', aliases: ['服务商', '平台', '提供方', 'provider', '供应商', '云厂商', '运营商', '厂商'] },
  { key: 'key', aliases: ['api key', 'key', '密钥', '访问密钥', 'accesskey', 'key密钥', 'api密钥', 'access key', '应用key', 'appid', 'appkey', '小程序id', '小程序appid', 'app id'] },
  { key: 'secret', aliases: ['secret', 'api secret', '令牌', 'token', '密匙', '访问令牌', 'secretkey', 'secret key', '应用secret', 'appsecret', 'app secret', '小程序secret', '小程序密钥'] },
  { key: 'endpoint', aliases: ['endpoint', '接口地址', 'api地址', 'baseurl', 'base_url', 'api base', 'api端点', '接口端点'] },
  { key: 'note', aliases: ['备注', '说明', '描述', '注释', '备忘', '注释说明'] },
  { key: 'systemName', aliases: ['所属系统', '系统名', '系统名称', '所属项目', '关联系统'] },
  { key: 'mfaNote', aliases: ['二次验证', 'mfa', 'otp', '验证码说明', '2fa', '两步验证', '双重验证', '动态口令'] },
  { key: 'content', aliases: ['内容', '模板', '配置内容', '配置', '正文', 'config'] },
  { key: 'privateKey', aliases: ['私钥', 'private key', 'ssh私钥', '密钥文件', 'key文件', 'identity file'] },
  { key: 'apiKey', aliases: ['apikey', 'api密钥', 'api密匙', 'api token', '应用密钥', '应用token'] },
]

export function getFieldLabel(field: keyof ParsedPasteDraftFields): string {
  return t(`devWorkspace.pasteRecognitionMessages.fieldLabels.${field}`)
}

export function getTypeLabel(type: ConfigType): string {
  return t(`devWorkspace.pasteRecognitionMessages.typeLabels.${type}`)
}

export const DB_TYPE_BY_PROTOCOL: Record<string, DbType> = {
  mysql: 'mysql',
  mariadb: 'mysql',
  mysql2: 'mysql',
  postgresql: 'postgresql',
  postgres: 'postgresql',
  mongodb: 'mongodb',
  mongo: 'mongodb',
  sqlite: 'sqlite',
  oracle: 'oracle',
  sqlserver: 'sqlserver',
  mssql: 'sqlserver',
  redis: 'other',
  rediss: 'other',
  amqp: 'other',
  rabbitmq: 'other',
}

export const ENV_KEY_MAPPING: Record<string, keyof ParsedPasteDraftFields> = {
  db_host: 'host',
  db_port: 'port',
  db_name: 'database',
  db_user: 'username',
  db_username: 'username',
  db_password: 'password',
  db_pass: 'password',
  db_passwd: 'password',
  database_host: 'host',
  database_port: 'port',
  database_name: 'database',
  database_user: 'username',
  database_username: 'username',
  database_password: 'password',
  database_url: 'url',
  mysql_host: 'host',
  mysql_port: 'port',
  mysql_database: 'database',
  mysql_db: 'database',
  mysql_user: 'username',
  mysql_password: 'password',
  mysql_url: 'url',
  pg_host: 'host',
  pg_port: 'port',
  pg_database: 'database',
  pg_user: 'username',
  pg_password: 'password',
  pg_url: 'url',
  postgres_url: 'url',
  postgresql_url: 'url',
  mongo_host: 'host',
  mongo_port: 'port',
  mongo_db: 'database',
  mongo_database: 'database',
  mongo_user: 'username',
  mongo_password: 'password',
  mongo_url: 'url',
  mongodb_uri: 'url',
  redis_host: 'host',
  redis_port: 'port',
  redis_password: 'password',
  redis_url: 'url',
  redis_db: 'database',
  server_host: 'host',
  server_port: 'port',
  server_name: 'name',
  app_host: 'host',
  app_port: 'port',
  app_name: 'name',
  app_url: 'url',
  site_url: 'url',
  site_name: 'name',
  base_url: 'url',
  api_url: 'url',
  api_endpoint: 'endpoint',
  api_base_url: 'endpoint',
  admin_url: 'consoleUrl',
  admin_user: 'username',
  admin_password: 'password',
  admin_email: 'username',
  ssh_host: 'host',
  ssh_port: 'port',
  ssh_user: 'username',
  ssh_username: 'username',
  ssh_password: 'password',
  host: 'host',
  hostname: 'host',
  port: 'port',
  username: 'username',
  user: 'username',
  login: 'username',
  password: 'password',
  passwd: 'password',
  pwd: 'password',
  pass: 'password',
  secret_key: 'secret',
  secret_key_base: 'secret',
  access_key: 'key',
  access_secret: 'secret',
  token: 'secret',
  auth_token: 'secret',
  bearer_token: 'secret',
  private_key: 'privateKey',
  ssh_private_key: 'privateKey',
  identity_file: 'privateKey',
  note: 'note',
  remark: 'note',
  description: 'note',
  name: 'name',
  title: 'name',
  provider: 'provider',
  service: 'provider',
  platform: 'provider',
  api_key: 'apiKey',
  apikey: 'apiKey',
  app_id: 'key',
  appid: 'key',
  app_key: 'key',
  appkey: 'key',
  app_secret: 'secret',
  appsecret: 'secret',
}

export const ACCESS_TYPE_KEYWORDS: Array<{ pattern: RegExp; value: AccessType }> = [
  { pattern: /git|github|gitlab|gitee/i, value: 'git' },
  { pattern: /npm|pnpm|yarn|package/i, value: 'package' },
  { pattern: /ci\/cd|cicd|jenkins|github actions|gitlab ci/i, value: 'cicd' },
  { pattern: /registry|harbor|docker registry/i, value: 'registry' },
  { pattern: /ssh config|sshconfig|ssh\s+config/i, value: 'sshconfig' },
  { pattern: /\.env|env\b|environment/i, value: 'env' },
  { pattern: /debug|调试/i, value: 'debug' },
]

export const PANEL_KEYWORDS: Array<{ pattern: RegExp; value: PanelType }> = [
  { pattern: /1panel/i, value: '1panel' },
  { pattern: /aapanel/i, value: 'aapanel' },
  { pattern: /cpanel/i, value: 'cpanel' },
  { pattern: /plesk/i, value: 'plesk' },
  { pattern: /宝塔|bt panel|bt/i, value: 'bt' },
]

export const WEBSITE_KEYWORDS: Array<{ pattern: RegExp; value: WebsiteType }> = [
  { pattern: /测试|staging|pre/i, value: 'staging' },
  { pattern: /后台|admin/i, value: 'admin' },
  { pattern: /api/i, value: 'api' },
  { pattern: /文档|docs/i, value: 'docs' },
]

export const ACCOUNT_KEYWORDS: Array<{ pattern: RegExp; value: AccountType }> = [
  { pattern: /管理员|admin/i, value: 'admin' },
  { pattern: /后台|backend/i, value: 'backend' },
  { pattern: /测试|test/i, value: 'test' },
  { pattern: /客服|support/i, value: 'support' },
  { pattern: /演示|demo/i, value: 'demo' },
  { pattern: /数据库后台|dbadmin/i, value: 'dbadmin' },
  { pattern: /面板|panel/i, value: 'panel' },
  { pattern: /平台|platform/i, value: 'platform' },
]

export const SERVER_KEYWORDS: Array<{ pattern: RegExp; value: ServerType }> = [
  { pattern: /docker/i, value: 'docker' },
  { pattern: /kubernetes|k8s/i, value: 'kubernetes' },
]

export const AI_PROVIDER_KEYWORDS = [
  { pattern: /openai/i, value: 'openai' },
  { pattern: /anthropic|claude/i, value: 'anthropic' },
  { pattern: /google|gemini/i, value: 'google' },
  { pattern: /azure/i, value: 'azure' },
] as const

export function resolveFieldByKey(rawKey: string): keyof ParsedPasteDraftFields | null {
  const key = normalizeKey(rawKey)
  const aliases = FIELD_ALIASES.flatMap((entry) =>
    entry.aliases.map((alias) => ({
      field: entry.key,
      alias: normalizeKey(alias),
    })),
  )

  const exact = aliases.find((entry) => key === entry.alias)
  if (exact) return exact.field

  aliases.sort((left, right) => right.alias.length - left.alias.length)
  for (const entry of aliases) {
    if (entry.alias.length < 2) continue
    if (key.includes(entry.alias)) return entry.field
  }

  return null
}

export function isExactFieldAlias(rawKey: string): boolean {
  const key = normalizeKey(rawKey)
  return FIELD_ALIASES.some((entry) => entry.aliases.some((alias) => normalizeKey(alias) === key))
}

export function resolveEnvField(rawKey: string): keyof ParsedPasteDraftFields | null {
  const key = normalizeKey(rawKey)
  const compactKey = key.replace(/[^a-z0-9]/g, '')
  for (const [mappingKey, field] of Object.entries(ENV_KEY_MAPPING)) {
    const normalizedMappingKey = normalizeKey(mappingKey)
    if (key === normalizedMappingKey || compactKey === normalizedMappingKey.replace(/[^a-z0-9]/g, '')) {
      return field
    }
  }
  return null
}
