import { getAppLocale } from '@/i18n'
import type { ProviderPreset } from '../types'

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

export function getCloudProviders(): ProviderPreset[] {
  return [
    {
      value: 'aliyun',
      label: tr('阿里云', 'Aliyun'),
      fields: [
        { key: 'accessKeyId', label: tr('AccessKey ID', 'AccessKey ID'), placeholder: 'LTAI...' },
        { key: 'accessKeySecret', label: tr('AccessKey Secret', 'AccessKey Secret'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'tencent',
      label: tr('腾讯云', 'Tencent Cloud'),
      fields: [
        { key: 'secretId', label: tr('SecretId', 'SecretId'), placeholder: 'AKID...' },
        { key: 'secretKey', label: tr('SecretKey', 'SecretKey'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'aws',
      label: tr('AWS', 'AWS'),
      fields: [
        { key: 'accessKeyId', label: tr('Access Key ID', 'Access Key ID'), placeholder: 'AKIA...' },
        { key: 'secretAccessKey', label: tr('Secret Access Key', 'Secret Access Key'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'gcp',
      label: tr('Google Cloud', 'Google Cloud'),
      fields: [
        { key: 'projectId', label: tr('项目 ID', 'Project ID'), placeholder: 'my-project' },
        { key: 'serviceAccountJson', label: tr('服务账号 JSON', 'Service Account JSON'), placeholder: tr('粘贴 JSON 内容', 'Paste JSON content') },
      ],
    },
    {
      value: 'azure',
      label: tr('Azure', 'Azure'),
      fields: [
        { key: 'tenantId', label: tr('租户 ID', 'Tenant ID'), placeholder: 'xxxxxxxx-xxxx-...' },
        { key: 'clientId', label: tr('客户端 ID', 'Client ID'), placeholder: 'xxxxxxxx-xxxx-...' },
        { key: 'clientSecret', label: tr('客户端密钥', 'Client Secret'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'cloudflare',
      label: tr('Cloudflare', 'Cloudflare'),
      fields: [
        { key: 'accountId', label: tr('账户 ID', 'Account ID'), placeholder: tr('32 位十六进制字符', '32 hex characters') },
        { key: 'apiToken', label: tr('API 令牌', 'API Token'), placeholder: '••••••••', type: 'password' },
      ],
    },
  ]
}

export function getPaymentProviders(): ProviderPreset[] {
  return [
    {
      value: 'wechat-pay',
      label: tr('微信支付', 'WeChat Pay'),
      fields: [
        { key: 'mchId', label: tr('商户号', 'Merchant ID'), placeholder: tr('19 位数字', '19 digits') },
        { key: 'appId', label: 'App ID', placeholder: 'wx...' },
        { key: 'serialNo', label: tr('证书序列号', 'Certificate serial number'), placeholder: tr('CA 证书序列号', 'CA certificate serial number') },
        { key: 'privateKey', label: tr('商户私钥', 'Merchant private key'), placeholder: '-----BEGIN PRIVATE KEY-----', type: 'password' },
        { key: 'apiv3Key', label: tr('APIv3 密钥', 'APIv3 key'), placeholder: '••••••••', type: 'password' },
        { key: 'notifyUrl', label: tr('回调地址', 'Callback URL'), placeholder: 'https://your-domain.com/notify' },
      ],
    },
    {
      value: 'alipay',
      label: tr('支付宝', 'Alipay'),
      fields: [
        { key: 'appId', label: 'AppID', placeholder: '2021...' },
        { key: 'privateKey', label: tr('应用私钥', 'App private key'), placeholder: '-----BEGIN RSA PRIVATE KEY-----', type: 'password' },
        { key: 'alipayPublicKey', label: tr('支付宝公钥', 'Alipay public key'), placeholder: '-----BEGIN PUBLIC KEY-----', type: 'password' },
        { key: 'notifyUrl', label: tr('异步回调地址', 'Async callback URL'), placeholder: 'https://your-domain.com/notify' },
      ],
    },
    {
      value: 'stripe',
      label: 'Stripe',
      fields: [
        { key: 'publishableKey', label: tr('可发布密钥', 'Publishable Key'), placeholder: 'pk_...' },
        { key: 'secretKey', label: tr('私钥', 'Secret Key'), placeholder: 'sk_...', type: 'password' },
        { key: 'webhookSecret', label: tr('Webhook 签名密钥', 'Webhook Signing Secret'), placeholder: 'whsec_...', type: 'password' },
      ],
    },
    {
      value: 'paypal',
      label: 'PayPal',
      fields: [
        { key: 'clientId', label: 'Client ID', placeholder: 'AX...' },
        { key: 'clientSecret', label: 'Client Secret', placeholder: '••••••••', type: 'password' },
      ],
    },
  ]
}

export function getMessagingProviders(): ProviderPreset[] {
  return [
    {
      value: 'smtp',
      label: tr('自建 SMTP', 'Self-hosted SMTP'),
      fields: [
        { key: 'smtpHost', label: tr('SMTP 主机', 'SMTP host'), placeholder: 'smtp.example.com' },
        { key: 'smtpPort', label: tr('端口', 'Port'), placeholder: '465' },
        { key: 'fromEmail', label: tr('发件邮箱', 'From email'), placeholder: 'noreply@example.com' },
        { key: 'password', label: tr('密码 / 认证码', 'Password / auth code'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'sendgrid',
      label: 'SendGrid',
      fields: [
        { key: 'apiKey', label: 'API Key', placeholder: 'SG.xxx', type: 'password' },
        { key: 'fromEmail', label: tr('发件邮箱', 'From email'), placeholder: 'noreply@example.com' },
      ],
    },
    {
      value: 'aliyun-sms',
      label: tr('阿里云短信', 'Aliyun SMS'),
      fields: [
        { key: 'accessKeyId', label: tr('AccessKey ID', 'AccessKey ID'), placeholder: 'LTAI...' },
        { key: 'accessKeySecret', label: tr('AccessKey Secret', 'AccessKey Secret'), placeholder: '••••••••', type: 'password' },
        { key: 'signName', label: tr('签名', 'Sign name'), placeholder: tr('阿里云签名', 'Aliyun sign name') },
        { key: 'templateCode', label: tr('模板代码', 'Template code'), placeholder: 'SMS_123456' },
      ],
    },
    {
      value: 'tencent-sms',
      label: tr('腾讯短信', 'Tencent SMS'),
      fields: [
        { key: 'secretId', label: 'SecretId', placeholder: 'AKID...' },
        { key: 'secretKey', label: 'SecretKey', placeholder: '••••••••', type: 'password' },
        { key: 'sdkAppId', label: tr('SDK AppID', 'SDK AppID'), placeholder: '140...' },
        { key: 'signName', label: tr('签名', 'Sign name'), placeholder: tr('腾讯云签名', 'Tencent sign name') },
        { key: 'templateId', label: tr('模板 ID', 'Template ID'), placeholder: '123456' },
      ],
    },
    {
      value: 'twilio',
      label: 'Twilio',
      fields: [
        { key: 'accountSid', label: 'Account SID', placeholder: 'AC...' },
        { key: 'authToken', label: 'Auth Token', placeholder: '••••••••', type: 'password' },
        { key: 'fromNumber', label: tr('发送号码', 'Sender number'), placeholder: '+1234567890' },
      ],
    },
  ]
}

export function getSocialProviders(): ProviderPreset[] {
  return [
    {
      value: 'wechat-official',
      label: tr('微信公众号', 'WeChat Official Account'),
      fields: [
        { key: 'appId', label: 'AppID', placeholder: 'wx...' },
        { key: 'appSecret', label: 'AppSecret', placeholder: '••••••••', type: 'password' },
        { key: 'token', label: tr('Token（消息校验）', 'Token (message verification)'), placeholder: tr('自定义 Token', 'Custom token') },
        { key: 'encodingAesKey', label: 'EncodingAESKey', placeholder: '43 characters' },
      ],
    },
    {
      value: 'wechat-miniprogram',
      label: tr('微信小程序', 'WeChat Mini Program'),
      fields: [
        { key: 'appId', label: 'AppID', placeholder: 'wx...' },
        { key: 'appSecret', label: 'AppSecret', placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'wechat-work',
      label: tr('企业微信', 'WeCom'),
      fields: [
        { key: 'corpId', label: 'CorpID', placeholder: 'ww...' },
        { key: 'agentId', label: 'AgentID', placeholder: '1000002' },
        { key: 'secret', label: 'Secret', placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'dingtalk',
      label: tr('钉钉', 'DingTalk'),
      fields: [
        { key: 'appKey', label: 'AppKey', placeholder: 'ding...' },
        { key: 'appSecret', label: 'AppSecret', placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'feishu',
      label: tr('飞书', 'Feishu'),
      fields: [
        { key: 'appId', label: 'AppID', placeholder: 'cli...' },
        { key: 'appSecret', label: 'AppSecret', placeholder: '••••••••', type: 'password' },
      ],
    },
  ]
}

export function getMonitoringProviders(): ProviderPreset[] {
  return [
    {
      value: 'sentry',
      label: 'Sentry',
      fields: [
        { key: 'dsn', label: 'DSN', placeholder: 'https://xxx@sentry.io/...' },
        { key: 'orgSlug', label: tr('组织 Slug', 'Organization Slug'), placeholder: 'my-org' },
        { key: 'authToken', label: tr('认证令牌', 'Auth Token'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'datadog',
      label: 'Datadog',
      fields: [
        { key: 'apiKey', label: 'API Key', placeholder: '••••••••', type: 'password' },
        { key: 'appKey', label: tr('应用密钥', 'Application Key'), placeholder: '••••••••', type: 'password' },
      ],
    },
    {
      value: 'grafana',
      label: 'Grafana',
      fields: [
        { key: 'serviceAccountToken', label: tr('服务账号令牌', 'Service Account Token'), placeholder: 'glsa_...', type: 'password' },
      ],
    },
    {
      value: 'ga4',
      label: 'Google Analytics 4',
      fields: [
        { key: 'measurementId', label: tr('衡量 ID', 'Measurement ID'), placeholder: 'G-XXXXXXXXXX' },
        { key: 'streamId', label: tr('流 ID', 'Stream ID'), placeholder: tr('数字 ID', 'Numeric ID') },
      ],
    },
    {
      value: 'baidu',
      label: tr('百度统计', 'Baidu Analytics'),
      fields: [
        { key: 'siteId', label: tr('站点 ID', 'Site ID'), placeholder: tr('数字 ID', 'Numeric ID') },
      ],
    },
    {
      value: 'mixpanel',
      label: 'Mixpanel',
      fields: [
        { key: 'projectToken', label: tr('项目令牌', 'Project Token'), placeholder: '••••••••', type: 'password' },
      ],
    },
  ]
}
