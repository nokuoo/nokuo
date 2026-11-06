import { getAppLocale } from '@/i18n'
import { getCommonNameField, getNoteField, type TemplateDef } from './fields'
import { getMonitoringProviders, getMessagingProviders, getPaymentProviders, getSocialProviders } from './providers'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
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
        { name: 'OpenAI production', provider: 'OpenAI', apiKey: 'sk-proj-xxx', endpoint: 'https://api.openai.com/v1', defaultModel: 'gpt-4o', note: 'Production AI API', environment: 'production', status: 'active', tags: 'ai,llm', relatedDocIds: '' },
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
    id: 'social-platform', categoryId: 'external-services', formType: 'platform', name: tr('社交 / 小程序', 'Social / mini program'),
    description: tr('微信、企业微信、钉钉、飞书和小程序。', 'WeChat, WeCom, DingTalk, Feishu, and mini programs.'), keywords: ['wechat', 'mini program', 'wecom', 'dingtalk', 'feishu', '小程序'],
    tags: ['WeChat', 'Mini program', 'Feishu'], icon: 'messages-square', order: 40,
    exportProfile: 'platform',
    officialTemplate: { sampleRows: [{ name: 'WeChat mini program', provider: 'WeChat', consoleUrl: 'https://mp.weixin.qq.com', username: 'wx_appid', credential: 'app-secret', environment: 'production', status: 'active', tags: 'wechat,miniprogram' }] },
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
    id: 'webhook', categoryId: 'external-services', formType: 'apikey', name: tr('Webhook / 回调', 'Webhook / callback'),
    description: tr('回调地址、签名密钥、事件和验证信息。', 'Callback URLs, signing secrets, events, and verification info.'), keywords: ['webhook', 'callback', 'signature', 'events', '回调'],
    tags: ['Webhook', 'Callback', 'Signature'], icon: 'webhook', order: 60,
    capabilities: ['test-url'],
    exportProfile: 'webhook',
    officialTemplate: {
      fileSlug: 'webhook',
      sampleRows: [
        { name: 'Stripe webhook', endpoint: 'https://api.example.com/webhooks/stripe', secret: 'whsec_xxx', note: 'Payment callback', environment: 'production', status: 'active', tags: 'webhook,callback', relatedDocIds: '' },
      ],
    },
    fields: [getCommonNameField(), { key: 'endpoint', label: tr('回调地址', 'Callback URL'), type: 'url', required: true }, { key: 'secret', label: tr('签名密钥', 'Signing secret'), type: 'password', secret: true }, getNoteField()],
  },
  ]
}
