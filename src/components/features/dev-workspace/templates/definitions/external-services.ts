import { getAppLocale } from '@/i18n'
import { getCommonNameField, getNoteField, type TemplateDef } from './fields'
import { getCaptchaProviders, getMapProviders, getMonitoringProviders, getMessagingProviders, getPaymentProviders, getPushProviders, getSocialProviders } from './providers'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

function getIntegrationFields() {
  return [
    getCommonNameField(),
    { key: 'provider', label: tr('服务商', 'Provider'), type: 'text' as const, required: true },
    { key: 'consoleUrl', label: tr('控制台地址', 'Console URL'), type: 'url' as const },
    { key: 'username', label: tr('账号 / 应用 ID', 'Account / app ID'), type: 'text' as const },
    { key: 'credential', label: tr('密钥', 'Secret'), type: 'password' as const, secret: true },
    getNoteField(),
  ]
}

export function getExternalServicesTemplates(): TemplateDef[] {
  return [
  {
    id: 'ai-provider', categoryId: 'external-services', formType: 'aiprovider', name: tr('AI 服务', 'AI service'),
    description: tr('OpenAI、Anthropic、Gemini 及兼容 API。', 'OpenAI, Anthropic, Gemini, and compatible APIs.'), keywords: ['openai', 'anthropic', 'gemini', 'llm', 'ai', 'model', 'AI'],
    tags: ['OpenAI', 'Anthropic', 'Gemini'], icon: 'bot', order: 10,
    exportProfile: 'ai-provider',
    officialTemplate: {
      fileSlug: 'ai-provider',
      sampleRows: [
        { name: 'OpenAI production', provider: 'OpenAI', apiKey: 'sk-proj-xxx', endpoint: 'https://api.openai.com/v1', defaultModel: 'gpt-4o', note: 'Production AI API', environment: 'production', status: 'active', tags: 'ai,llm' },
      ],
    },
    fields: [getCommonNameField(), { key: 'provider', label: tr('服务商', 'Provider'), type: 'text', required: true }, { key: 'apiKey', label: tr('API Key', 'API key'), type: 'password', required: true, secret: true }, { key: 'endpoint', label: tr('接口地址', 'Endpoint'), type: 'url' }, { key: 'defaultModel', label: tr('默认模型', 'Default model'), type: 'text' }, getNoteField()],
  },
  {
    id: 'payment', categoryId: 'external-services', formType: 'platform', name: tr('支付平台', 'Payment platform'),
    description: tr('微信支付、支付宝、Stripe 和 PayPal。', 'WeChat Pay, Alipay, Stripe, and PayPal.'), keywords: ['payment', 'wechat pay', 'alipay', 'stripe', 'paypal', '支付'],
    tags: ['WeChat Pay', 'Alipay', 'Stripe'], icon: 'credit-card', order: 20,
    exportProfile: 'platform',
    officialTemplate: { sampleRows: [{ name: 'Stripe production', provider: 'Stripe', consoleUrl: 'https://dashboard.stripe.com', username: 'acct_xxx', credential: 'sk_live_xxx', environment: 'production', status: 'active', tags: 'payment,stripe' }] },
    defaultValues: { platformType: 'payment' },
    providers: getPaymentProviders(),
    fields: [getCommonNameField(), { key: 'provider', label: tr('服务商', 'Provider'), type: 'text', required: true }, { key: 'consoleUrl', label: tr('控制台地址', 'Console URL'), type: 'url' }, { key: 'username', label: tr('商户号 / App ID', 'Merchant ID / App ID'), type: 'text' }, { key: 'credential', label: tr('商户密钥 / Secret', 'Merchant secret / Secret'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'messaging', categoryId: 'external-services', formType: 'platform', name: tr('短信 / 邮件', 'SMS / email'),
    description: tr('短信、事务邮件和通知服务。', 'SMS, transactional email, and notification services.'), keywords: ['sms', 'email', 'notification', 'smtp', 'sendgrid', '短信', '邮件'],
    tags: ['SMS', 'Email', 'SMTP'], icon: 'mails', order: 30,
    exportProfile: 'platform',
    officialTemplate: { sampleRows: [{ name: 'SendGrid production', provider: 'SendGrid', consoleUrl: 'https://app.sendgrid.com', username: 'apikey', credential: 'SG.xxx', environment: 'production', status: 'active', tags: 'email,message' }] },
    defaultValues: { platformType: 'messaging' },
    providers: getMessagingProviders(),
    fields: [getCommonNameField(), { key: 'provider', label: tr('服务商', 'Provider'), type: 'text', required: true }, { key: 'consoleUrl', label: tr('控制台地址', 'Console URL'), type: 'url' }, { key: 'username', label: tr('账号 / 发件人', 'Account / sender'), type: 'text' }, { key: 'credential', label: tr('API key / SMTP password', 'API key / SMTP password'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'social-platform', categoryId: 'external-services', formType: 'platform', name: tr('开放平台 / 小程序', 'Platforms / mini programs'),
    description: tr('微信、企业微信、钉钉、飞书和小程序。', 'WeChat, WeCom, DingTalk, Feishu, and mini programs.'), keywords: ['wechat', 'mini program', 'wecom', 'dingtalk', 'feishu', '小程序'],
    tags: ['WeChat', 'Mini program', 'Feishu'], icon: 'messages-square', order: 40,
    exportProfile: 'platform',
    officialTemplate: { legacySheetNames: ['社交 小程序'], sampleRows: [{ name: 'WeChat mini program', provider: 'WeChat', consoleUrl: 'https://mp.weixin.qq.com', username: 'wx_appid', credential: 'app-secret', environment: 'production', status: 'active', tags: 'wechat,miniprogram' }] },
    defaultValues: { platformType: 'social' },
    providers: getSocialProviders(),
    fields: [getCommonNameField(), { key: 'provider', label: tr('平台', 'Platform'), type: 'text', required: true }, { key: 'consoleUrl', label: tr('管理地址', 'Admin URL'), type: 'url' }, { key: 'username', label: tr('App ID / Corp ID', 'App ID / Corp ID'), type: 'text' }, { key: 'credential', label: tr('App secret', 'App secret'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'observability', categoryId: 'external-services', formType: 'platform', name: tr('监控 / 分析', 'Monitoring / analytics'),
    description: tr('错误监控、日志、性能和产品分析。', 'Error monitoring, logs, performance, and product analytics.'), keywords: ['monitoring', 'logs', 'sentry', 'analytics', 'grafana', '监控', '分析'],
    tags: ['Sentry', 'Logs', 'Analytics'], icon: 'activity', order: 50,
    exportProfile: 'platform',
    officialTemplate: { sampleRows: [{ name: 'Sentry production', provider: 'Sentry', consoleUrl: 'https://sentry.io', credential: 'https://public@sentry.io/1', environment: 'production', status: 'active', tags: 'monitoring,sentry' }] },
    defaultValues: { platformType: 'monitoring' },
    providers: getMonitoringProviders(),
    fields: [getCommonNameField(), { key: 'provider', label: tr('服务商', 'Provider'), type: 'text', required: true }, { key: 'consoleUrl', label: tr('控制台地址', 'Console URL'), type: 'url' }, { key: 'username', label: tr('组织 / 项目', 'Organization / project'), type: 'text' }, { key: 'credential', label: tr('DSN / token', 'DSN / token'), type: 'password', secret: true }, getNoteField()],
  },
  {
    id: 'map-service', categoryId: 'external-services', formType: 'platform', name: tr('地图服务', 'Map services'),
    description: tr('高德、百度、腾讯和 Google 地图应用凭据。', 'Credentials for Amap, Baidu, Tencent and Google Maps.'),
    keywords: ['map', 'amap', 'maps', '地图', '高德', '百度地图', '腾讯地图'], tags: ['Amap', 'Maps'], icon: 'map', order: 52,
    exportProfile: 'platform', defaultValues: { platformType: 'map' }, providers: getMapProviders(), fields: getIntegrationFields(),
    officialTemplate: { sampleRows: [{ name: 'Map application', provider: 'amap', 'metadata.webKey': 'example-key' }] },
  },
  {
    id: 'push-service', categoryId: 'external-services', formType: 'platform', name: tr('推送通知', 'Push notifications'),
    description: tr('极光推送、个推、APNs 和 Firebase 推送。', 'JPush, Getui, APNs and Firebase push notifications.'),
    keywords: ['push', 'jpush', 'getui', 'apns', 'fcm', '推送', '极光', '个推'], tags: ['APNs', 'FCM'], icon: 'bell', order: 54,
    exportProfile: 'platform', defaultValues: { platformType: 'push' }, providers: getPushProviders(), fields: getIntegrationFields(),
    officialTemplate: { sampleRows: [{ name: 'Push application', provider: 'jpush', 'metadata.appKey': 'example-app' }] },
  },
  {
    id: 'captcha-service', categoryId: 'external-services', formType: 'platform', name: tr('验证码服务', 'Captcha services'),
    description: tr('极验、reCAPTCHA 和 hCaptcha 的站点与密钥。', 'Site keys and secrets for GeeTest, reCAPTCHA and hCaptcha.'),
    keywords: ['captcha', 'geetest', 'recaptcha', 'hcaptcha', '验证码', '极验'], tags: ['CAPTCHA', 'GeeTest'], icon: 'shield-check', order: 56,
    exportProfile: 'platform', defaultValues: { platformType: 'captcha' }, providers: getCaptchaProviders(), fields: getIntegrationFields(),
    officialTemplate: { sampleRows: [{ name: 'Captcha application', provider: 'recaptcha', 'metadata.siteKey': 'example-site-key' }] },
  },
  {
    id: 'webhook', categoryId: 'external-services', formType: 'apikey', name: tr('Webhook / 回调', 'Webhook / callback'),
    description: tr('回调地址、签名密钥、事件和验证信息。', 'Callback URLs, signing secrets, events, and verification info.'), keywords: ['webhook', 'callback', 'signature', 'events', '回调'],
    tags: ['Webhook', 'Callback', 'Signature'], icon: 'webhook', order: 60,
    capabilities: ['test-url'],
    exportProfile: 'webhook',
    officialTemplate: {
      fileSlug: 'webhook',
      sampleRows: [
        { name: 'Stripe webhook', endpoint: 'https://api.example.com/webhooks/stripe', secret: 'whsec_xxx', note: 'Payment callback', environment: 'production', status: 'active', tags: 'webhook,callback' },
      ],
    },
    fields: [getCommonNameField(), { key: 'endpoint', label: tr('回调地址', 'Callback URL'), type: 'url', required: true }, { key: 'secret', label: tr('签名密钥', 'Signing secret'), type: 'password', secret: true }, getNoteField()],
  },
  ]
}
