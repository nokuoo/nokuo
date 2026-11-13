import { getAppLocale } from '@/i18n'
import { getAllConfigTemplates } from './templates/registry'
import { isSensitiveTemplateField, type ProviderFieldDefinition } from './templates/types'

export type PlatformType =
  | 'cloud'
  | 'payment'
  | 'social'
  | 'messaging'
  | 'analytics'
  | 'monitoring'
  | 'map'
  | 'push'
  | 'captcha'
  | 'custom'

export type FieldDef = ProviderFieldDefinition

export interface ProviderOption {
  value: string
  label: string
  summaryKeys?: string[]
  fields: FieldDef[]
}

export interface PlatformTypeOption {
  value: PlatformType
  label: string
  providers: ProviderOption[]
}

type LocalizedText = { zh: string; en: string }
type LocalizedFieldDef = {
  key: string
  label: LocalizedText
  placeholder: LocalizedText
  type?: 'text' | 'password'
}
type LocalizedProviderOption = {
  value: string
  label: LocalizedText
  fields: LocalizedFieldDef[]
}
type LocalizedPlatformTypeOption = {
  value: PlatformType
  label: LocalizedText
  providers: LocalizedProviderOption[]
}

function tr(text: LocalizedText) {
  return getAppLocale() === 'zh-CN' ? text.zh : text.en
}

function field(
  key: string,
  labelZh: string,
  labelEn: string,
  placeholderZh: string,
  placeholderEn: string,
  type?: 'text' | 'password',
): LocalizedFieldDef {
  return {
    key,
    label: { zh: labelZh, en: labelEn },
    placeholder: { zh: placeholderZh, en: placeholderEn },
    type,
  }
}

function provider(value: string, labelZh: string, labelEn: string, fields: LocalizedFieldDef[]): LocalizedProviderOption {
  return { value, label: { zh: labelZh, en: labelEn }, fields }
}

function platformType(value: PlatformType, labelZh: string, labelEn: string, providers: LocalizedProviderOption[]): LocalizedPlatformTypeOption {
  return { value, label: { zh: labelZh, en: labelEn }, providers }
}

const basePlatformTypeOptions: LocalizedPlatformTypeOption[] = [
  platformType('social', '社交媒体 / 小程序', 'Social media / mini programs', [
    provider('wechat-official', '微信公众号', 'WeChat Official Account', [
      field('appId', 'AppID', 'AppID', 'wx...', 'wx...'),
      field('appSecret', 'AppSecret', 'AppSecret', '••••••••', '••••••••', 'password'),
      field('token', 'Token (消息验证)', 'Token (message verification)', '自定义 Token', 'Custom token'),
      field('encodingAesKey', 'EncodingAESKey', 'EncodingAESKey', '43 位字符', '43 characters'),
    ]),
    provider('wechat-miniprogram', '微信小程序', 'WeChat Mini Program', [
      field('appId', 'AppID', 'AppID', 'wx...', 'wx...'),
      field('appSecret', 'AppSecret', 'AppSecret', '••••••••', '••••••••', 'password'),
    ]),
    provider('wechat-work', '企业微信', 'WeCom', [
      field('corpId', 'CorpID', 'CorpID', 'ww...', 'ww...'),
      field('agentId', 'AgentID', 'Agent ID', '1000002', '1000002'),
      field('secret', 'Secret', 'Secret', '••••••••', '••••••••', 'password'),
    ]),
    provider('dingtalk', '钉钉', 'DingTalk', [
      field('appKey', 'AppKey', 'AppKey', 'ding...', 'ding...'),
      field('appSecret', 'AppSecret', 'AppSecret', '••••••••', '••••••••', 'password'),
    ]),
    provider('feishu', '飞书', 'Feishu', [
      field('appId', 'AppID', 'AppID', 'cli...', 'cli...'),
      field('appSecret', 'AppSecret', 'AppSecret', '••••••••', '••••••••', 'password'),
    ]),
  ]),
  platformType('cloud', '云厂商 / 存储', 'Cloud providers / storage', [
    provider('aliyun', '阿里云', 'Alibaba Cloud', [
      field('accessKeyId', 'AccessKey ID', 'AccessKey ID', 'LTAI...', 'LTAI...'),
      field('accessKeySecret', 'AccessKey Secret', 'AccessKey Secret', '••••••••', '••••••••', 'password'),
    ]),
    provider('tencent', '腾讯云', 'Tencent Cloud', [
      field('secretId', 'SecretId', 'SecretId', 'AKID...', 'AKID...'),
      field('secretKey', 'SecretKey', 'SecretKey', '••••••••', '••••••••', 'password'),
    ]),
    provider('aws', 'AWS', 'AWS', [
      field('accessKeyId', 'Access Key ID', 'Access Key ID', 'AKIA...', 'AKIA...'),
      field('secretAccessKey', 'Secret Access Key', 'Secret Access Key', '••••••••', '••••••••', 'password'),
    ]),
    provider('gcp', 'Google Cloud', 'Google Cloud', [
      field('projectId', 'Project ID', 'Project ID', 'my-project', 'my-project'),
      field('serviceAccountJson', 'Service Account JSON', 'Service Account JSON', '粘贴 JSON 内容', 'Paste JSON content'),
    ]),
    provider('azure', 'Azure', 'Azure', [
      field('tenantId', 'Tenant ID', 'Tenant ID', 'xxxxxxxx-xxxx-...', 'xxxxxxxx-xxxx-...'),
      field('clientId', 'Client ID', 'Client ID', 'xxxxxxxx-xxxx-...', 'xxxxxxxx-xxxx-...'),
      field('clientSecret', 'Client Secret', 'Client Secret', '••••••••', '••••••••', 'password'),
    ]),
    provider('cloudflare', 'Cloudflare', 'Cloudflare', [
      field('accountId', 'Account ID', 'Account ID', '32 位十六进制', '32 hex characters'),
      field('apiToken', 'API Token', 'API Token', '••••••••', '••••••••', 'password'),
    ]),
  ]),
  platformType('payment', '支付平台', 'Payment platforms', [
    provider('wechat-pay', '微信支付', 'WeChat Pay', [
      field('mchId', '商户号', 'Merchant ID', '19 位数字', '19 digits'),
      field('appId', '应用 ID', 'App ID', 'wx...', 'wx...'),
      field('serialNo', '证书序列号', 'Certificate serial number', 'CA 证书序列号', 'CA certificate serial number'),
      field('privateKey', '商户私钥', 'Merchant private key', '-----BEGIN PRIVATE KEY-----', '-----BEGIN PRIVATE KEY-----', 'password'),
      field('apiv3Key', 'APIv3 密钥', 'APIv3 key', '••••••••', '••••••••', 'password'),
      field('notifyUrl', '回调 URL', 'Callback URL', 'https://your-domain.com/notify', 'https://your-domain.com/notify'),
    ]),
    provider('alipay', '支付宝', 'Alipay', [
      field('appId', 'AppID', 'App ID', '2021...', '2021...'),
      field('privateKey', '应用私钥', 'App private key', '-----BEGIN RSA PRIVATE KEY-----', '-----BEGIN RSA PRIVATE KEY-----', 'password'),
      field('alipayPublicKey', '支付宝公钥', 'Alipay public key', '-----BEGIN PUBLIC KEY-----', '-----BEGIN PUBLIC KEY-----', 'password'),
      field('notifyUrl', '异步回调 URL', 'Async callback URL', 'https://your-domain.com/notify', 'https://your-domain.com/notify'),
    ]),
    provider('stripe', 'Stripe', 'Stripe', [
      field('publishableKey', 'Publishable Key', 'Publishable key', 'pk_...', 'pk_...'),
      field('secretKey', 'Secret Key', 'Secret key', 'sk_...', 'sk_...', 'password'),
      field('webhookSecret', 'Webhook Signing Secret', 'Webhook signing secret', 'whsec_...', 'whsec_...', 'password'),
    ]),
    provider('paypal', 'PayPal', 'PayPal', [
      field('clientId', 'Client ID', 'Client ID', 'AX...', 'AX...'),
      field('clientSecret', 'Client Secret', 'Client Secret', '••••••••', '••••••••', 'password'),
    ]),
  ]),
  platformType('messaging', '消息通知 (邮件/短信)', 'Messaging (email / SMS)', [
    provider('smtp', '自建 SMTP', 'Self-hosted SMTP', [
      field('smtpHost', 'SMTP 主机', 'SMTP host', 'smtp.example.com', 'smtp.example.com'),
      field('smtpPort', '端口', 'Port', '465', '465'),
      field('fromEmail', '发件邮箱', 'From email', 'noreply@example.com', 'noreply@example.com'),
      field('password', '密码 / 授权码', 'Password / app password', '••••••••', '••••••••', 'password'),
    ]),
    provider('sendgrid', 'SendGrid', 'SendGrid', [
      field('apiKey', 'API Key', 'API key', 'SG.xxx', 'SG.xxx', 'password'),
      field('fromEmail', '发件邮箱', 'From email', 'noreply@example.com', 'noreply@example.com'),
    ]),
    provider('aliyun-sms', '阿里云短信', 'Alibaba Cloud SMS', [
      field('accessKeyId', 'AccessKey ID', 'AccessKey ID', 'LTAI...', 'LTAI...'),
      field('accessKeySecret', 'AccessKey Secret', 'AccessKey Secret', '••••••••', '••••••••', 'password'),
      field('signName', '签名', 'Sign name', '阿里云签名名称', 'Alibaba Cloud sign name'),
      field('templateCode', '模板 Code', 'Template code', 'SMS_123456', 'SMS_123456'),
    ]),
    provider('tencent-sms', '腾讯云短信', 'Tencent Cloud SMS', [
      field('secretId', 'SecretId', 'SecretId', 'AKID...', 'AKID...'),
      field('secretKey', 'SecretKey', 'SecretKey', '••••••••', '••••••••', 'password'),
      field('sdkAppId', 'SDK AppID', 'SDK App ID', '140...', '140...'),
      field('signName', '签名', 'Sign name', '腾讯云签名名称', 'Tencent Cloud sign name'),
      field('templateId', '模板 ID', 'Template ID', '123456', '123456'),
    ]),
    provider('twilio', 'Twilio', 'Twilio', [
      field('accountSid', 'Account SID', 'Account SID', 'AC...', 'AC...'),
      field('authToken', 'Auth Token', 'Auth token', '••••••••', '••••••••', 'password'),
      field('fromNumber', '发送号码', 'From number', '+1234567890', '+1234567890'),
    ]),
  ]),
  platformType('analytics', '数据分析', 'Analytics', [
    provider('ga4', 'Google Analytics 4', 'Google Analytics 4', [
      field('measurementId', 'Measurement ID', 'Measurement ID', 'G-XXXXXXXXXX', 'G-XXXXXXXXXX'),
      field('streamId', '数据流 ID', 'Stream ID', '数字 ID', 'Numeric ID'),
    ]),
    provider('baidu', '百度统计', 'Baidu Analytics', [
      field('siteId', '站点 ID', 'Site ID', '数字 ID', 'Numeric ID'),
    ]),
    provider('umeng', '友盟', 'Umeng', [
      field('appKey', 'AppKey', 'AppKey', '5...', '5...'),
    ]),
    provider('mixpanel', 'Mixpanel', 'Mixpanel', [
      field('projectToken', 'Project Token', 'Project token', '••••••••', '••••••••', 'password'),
    ]),
  ]),
  platformType('monitoring', '监控告警', 'Monitoring', [
    provider('sentry', 'Sentry', 'Sentry', [
      field('dsn', 'DSN', 'DSN', 'https://xxx@sentry.io/...', 'https://xxx@sentry.io/...'),
      field('orgSlug', 'Organization Slug', 'Organization slug', 'my-org', 'my-org'),
      field('authToken', 'Auth Token', 'Auth token', '••••••••', '••••••••', 'password'),
    ]),
    provider('datadog', 'Datadog', 'Datadog', [
      field('apiKey', 'API Key', 'API key', '••••••••', '••••••••', 'password'),
      field('appKey', 'Application Key', 'Application key', '••••••••', '••••••••', 'password'),
    ]),
    provider('grafana', 'Grafana', 'Grafana', [
      field('serviceAccountToken', 'Service Account Token', 'Service account token', 'glsa_...', 'glsa_...', 'password'),
    ]),
  ]),
  platformType('map', '地图服务', 'Map services', [
    provider('amap', '高德地图', 'Amap', [
      field('webKey', 'Web 服务 Key', 'Web service key', '高德开放平台 Key', 'Amap Open Platform key'),
      field('secretKey', '安全密钥', 'Secret key', '••••••••', '••••••••', 'password'),
    ]),
    provider('baidu-map', '百度地图', 'Baidu Maps', [
      field('ak', 'AK', 'AK', '百度地图开放平台 AK', 'Baidu Maps open platform AK'),
      field('sk', 'SK', 'SK', '••••••••', '••••••••', 'password'),
    ]),
    provider('tencent-map', '腾讯地图', 'Tencent Maps', [
      field('key', 'Key', 'Key', '腾讯地图 Key', 'Tencent Maps key'),
    ]),
    provider('google-map', 'Google Maps', 'Google Maps', [
      field('apiKey', 'API Key', 'API key', 'AIza...', 'AIza...', 'password'),
    ]),
  ]),
  platformType('push', '推送通知', 'Push notifications', [
    provider('jpush', '极光推送', 'JPush', [
      field('appKey', 'AppKey', 'AppKey', '数字 AppKey', 'Numeric AppKey'),
      field('masterSecret', 'MasterSecret', 'Master secret', '••••••••', '••••••••', 'password'),
    ]),
    provider('getui', '个推', 'Getui', [
      field('appId', 'AppID', 'App ID', '数字 AppID', 'Numeric App ID'),
      field('appKey', 'AppKey', 'AppKey', '数字 AppKey', 'Numeric AppKey'),
      field('masterSecret', 'MasterSecret', 'Master secret', '••••••••', '••••••••', 'password'),
    ]),
    provider('apns', 'APNs (Apple)', 'APNs (Apple)', [
      field('keyId', 'Key ID', 'Key ID', 'ABCDEFGHIJ', 'ABCDEFGHIJ'),
      field('teamId', 'Team ID', 'Team ID', '10 位字符', '10 characters'),
      field('bundleId', 'Bundle ID', 'Bundle ID', 'com.example.app', 'com.example.app'),
      field('privateKey', 'APNs Auth Key (.p8)', 'APNs auth key (.p8)', '-----BEGIN PRIVATE KEY-----', '-----BEGIN PRIVATE KEY-----', 'password'),
    ]),
    provider('fcm', 'FCM (Firebase)', 'FCM (Firebase)', [
      field('serverKey', 'Server Key', 'Server key', 'AAAA...', 'AAAA...', 'password'),
      field('senderId', 'Sender ID', 'Sender ID', '数字项目 ID', 'Numeric project ID'),
    ]),
  ]),
  platformType('captcha', '验证码服务', 'Captcha services', [
    provider('geetest', '极验 (GeeTest)', 'GeeTest', [
      field('captchaId', 'Captcha ID', 'Captcha ID', '极验 ID', 'GeeTest ID'),
      field('captchaKey', 'Captcha Key', 'Captcha key', '••••••••', '••••••••', 'password'),
    ]),
    provider('recaptcha', 'reCAPTCHA (Google)', 'reCAPTCHA (Google)', [
      field('siteKey', 'Site Key', 'Site key', '6L...', '6L...'),
      field('secretKey', 'Secret Key', 'Secret key', '6L...', '6L...', 'password'),
    ]),
    provider('hcaptcha', 'hCaptcha', 'hCaptcha', [
      field('siteKey', 'Site Key', 'Site key', '10000000-...', '10000000-...'),
      field('secretKey', 'Secret Key', 'Secret key', 'ES_', 'ES_', 'password'),
    ]),
  ]),
]

function localizeField(fieldDef: LocalizedFieldDef): FieldDef {
  return {
    key: fieldDef.key,
    label: tr(fieldDef.label),
    placeholder: tr(fieldDef.placeholder),
    type: fieldDef.type,
  }
}

function localizeProvider(providerDef: LocalizedProviderOption): ProviderOption {
  return {
    value: providerDef.value,
    label: tr(providerDef.label),
    fields: providerDef.fields.map(localizeField),
  }
}

function localizePlatformType(option: LocalizedPlatformTypeOption): PlatformTypeOption {
  return {
    value: option.value,
    label: tr(option.label),
    providers: option.providers.map(localizeProvider),
  }
}

export function getPlatformTypeOptions(): PlatformTypeOption[] {
  return basePlatformTypeOptions.map(localizePlatformType)
}

export function getPlatformTypeLabelMap(): Record<string, string> {
  return Object.fromEntries(getPlatformTypeOptions().map((opt) => [opt.value, opt.label]))
}

/**
 * Look up a provider option by platform type and provider value.
 * Template definitions are the primary source; platformConfig is a fallback
 * for categories not yet moved to templates.
 */
export function getProviderOption(platformType: string, providerValue: string): ProviderOption | undefined {
  if (!providerValue) return undefined

  for (const template of getAllConfigTemplates()) {
    if (String(template.defaultValues?.platformType || '') !== platformType) continue
    if (!template.providers?.length) continue
    const match = template.providers.find(
      (provider) => provider.value === providerValue || provider.label === providerValue,
    )
    if (match) return match
  }

  const typeOpt = getPlatformTypeOptions().find((opt) => opt.value === platformType)
  return typeOpt?.providers.find((provider) => provider.value === providerValue || provider.label === providerValue)
}

export function getProviderDisplayLabel(platformType: string, providerValue: string): string {
  const provider = getProviderOption(platformType, providerValue)
  return provider?.label || providerValue || '-'
}

export function getSensitiveMetadataKeys(platformType: PlatformType, providerValue: string): string[] {
  const provider = getProviderOption(platformType, providerValue)
  if (!provider) return []
  return provider.fields.filter(isSensitiveTemplateField).map((fieldDef) => fieldDef.key)
}
