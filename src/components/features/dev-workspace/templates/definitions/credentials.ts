import { getAppLocale } from '@/i18n'
import { getCommonNameField, getNoteField, type TemplateDef } from './fields'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

export function getCredentialsTemplates(): TemplateDef[] {
  return [
  {
    id: 'login-account', categoryId: 'credentials', formType: 'account', name: tr('登录账号', 'Login account'),
    description: tr('管理员、测试、客户和平台登录账号。', 'Admin, test, customer, and platform login accounts.'), keywords: ['account', 'password', 'login', 'admin', 'user', '账号', '登录'],
    tags: ['Admin', 'Test account', 'Customer account'], icon: 'user-round', order: 10,
    exportProfile: 'account',
    officialTemplate: {
      fileSlug: 'login-account',
      sampleRows: [
        { name: 'Admin account', username: 'root', password: 'ChangeMe123!', loginUrl: 'https://admin.example.com/login', note: 'Production admin account', environment: 'production', status: 'active', tags: 'admin,login', relatedDocIds: '' },
      ],
    },
    fields: [getCommonNameField(), { key: 'username', label: tr('用户名', 'Username'), type: 'text', required: true }, { key: 'password', label: tr('密码', 'Password'), type: 'password', required: true, secret: true }, { key: 'loginUrl', label: tr('登录地址', 'Login URL'), type: 'url' }, getNoteField()],
  },
  {
    id: 'access-credential', categoryId: 'credentials', formType: 'apikey', name: tr('访问凭证', 'Access credential'),
    description: tr('API Key、AccessKey、Token 和应用密钥。', 'API keys, access keys, tokens, and app secrets.'), keywords: ['api key', 'apikey', 'accesskey', 'ak', 'sk', 'token', 'secret', '凭证', '密钥'],
    tags: ['API key', 'Access key', 'Token'], icon: 'key-round', order: 20,
    exportProfile: 'access-credential',
    officialTemplate: {
      fileSlug: 'access-credential',
      sampleRows: [
        { name: 'Stripe API', credentialMode: 'api-key', provider: 'Stripe', key: 'sk_live_xxx', secret: 'whsec_xxx', endpoint: 'https://api.stripe.com', note: 'Server-side credential', environment: 'production', status: 'active', tags: 'api,secret', relatedDocIds: '' },
      ],
    },
    defaultValues: { credentialMode: 'api-key' },
    fields: [
      getCommonNameField(),
      { key: 'credentialMode', label: tr('凭证模式', 'Credential mode'), type: 'select', required: true, options: [
        { label: tr('API Key', 'API Key'), value: 'api-key' },
        { label: tr('AccessKey 对', 'AccessKey Pair'), value: 'access-key' },
        { label: tr('Token', 'Token'), value: 'token' },
        { label: tr('自定义凭证', 'Custom credential'), value: 'custom' },
      ] },
      { key: 'provider', label: tr('服务商', 'Provider'), type: 'text', required: true },
      { key: 'key', label: tr('Key / ID / Token', 'Key / ID / Token'), type: 'password', required: true, secret: true },
      { key: 'secret', label: tr('Secret', 'Secret'), type: 'password', secret: true, visibleWhen: { field: 'credentialMode', equals: 'access-key' } },
      { key: 'endpoint', label: tr('接口地址', 'Endpoint'), type: 'url' },
      getNoteField(),
    ],
  },
  {
    id: 'oauth-application', categoryId: 'credentials', formType: 'apikey', name: tr('OAuth / SSO 应用', 'OAuth / SSO app'),
    description: tr('第三方登录、OAuth 客户端和 SSO 集成。', 'Third-party login, OAuth clients, and SSO integration.'), keywords: ['oauth', 'sso', 'client id', 'client secret', 'login', '登录'],
    tags: ['OAuth', 'SSO', 'Client ID'], icon: 'shield-check', order: 30,
    exportProfile: 'oauth-application',
    officialTemplate: { sampleRows: [{ name: 'GitHub OAuth', clientId: 'client-id', clientSecret: 'client-secret', consoleUrl: 'https://github.com/settings/developers', environment: 'production', status: 'active', tags: 'oauth,sso' }] },
    fields: [getCommonNameField(), { key: 'clientId', label: tr('Client ID', 'Client ID'), type: 'text', required: true }, { key: 'clientSecret', label: tr('Client Secret', 'Client Secret'), type: 'password', secret: true }, { key: 'consoleUrl', label: tr('控制台地址', 'Console URL'), type: 'url' }, getNoteField()],
  },
  ]
}
