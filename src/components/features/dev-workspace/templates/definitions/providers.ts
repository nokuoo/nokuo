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
        { key: 'serviceAccountJson', label: tr('服务账号 JSON', 'Service Account JSON'), placeholder: tr('粘贴 JSON 内容', 'Paste JSON content'), type: 'textarea', secret: true, accept: '.json,.txt' },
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
      summaryKeys: ['metadata.mchId', 'metadata.appId', 'metadata.apiv3Key', 'credential'],
      fields: [
        { key: 'mchId', label: tr('商户号', 'Merchant ID'), placeholder: tr('微信支付商户号', 'WeChat Pay merchant ID'), recommended: true, group: tr('商户与应用', 'Merchant and app') },
        { key: 'appId', label: 'AppID', placeholder: 'wx...', recommended: true, group: tr('商户与应用', 'Merchant and app') },
        { key: 'serialNo', label: tr('商户 API 证书序列号', 'Merchant API certificate serial number'), placeholder: tr('商户 API 证书序列号', 'Merchant API certificate serial number'), recommended: true, group: tr('请求签名', 'Request signing') },
        { key: 'privateKey', label: tr('商户 API 私钥', 'Merchant API private key'), placeholder: '-----BEGIN PRIVATE KEY-----', type: 'textarea', secret: true, recommended: true, accept: '.pem,.key,.txt', group: tr('请求签名', 'Request signing') },
        { key: 'wechatpayPublicKeyId', label: tr('微信支付公钥 ID', 'WeChat Pay public key ID'), placeholder: 'PUB_KEY_ID_...', group: tr('平台验签', 'Platform verification') },
        { key: 'wechatpayPublicKey', label: tr('微信支付公钥', 'WeChat Pay public key'), placeholder: '-----BEGIN PUBLIC KEY-----', type: 'textarea', accept: '.pem,.crt,.txt', group: tr('平台验签', 'Platform verification') },
        { key: 'platformCertificate', label: tr('微信支付平台证书', 'WeChat Pay platform certificate'), placeholder: '-----BEGIN CERTIFICATE-----', type: 'textarea', accept: '.pem,.crt,.txt', group: tr('平台验签', 'Platform verification') },
        { key: 'apiv3Key', label: tr('APIv3 密钥', 'APIv3 key'), placeholder: tr('32 位字母和数字', '32 letters and digits'), type: 'password', recommended: true, group: tr('回调与解密', 'Callback and decryption') },
        { key: 'notifyUrl', label: tr('回调地址', 'Callback URL'), placeholder: 'https://example.com/notify', type: 'url', group: tr('回调与解密', 'Callback and decryption') },
      ],
    },
    {
      value: 'alipay',
      label: tr('支付宝', 'Alipay'),
      summaryKeys: ['metadata.appId', 'metadata.keyMode', 'credential'],
      fields: [
        { key: 'appId', label: 'AppID', placeholder: '2021...', recommended: true, group: tr('应用信息', 'Application') },
        { key: 'privateKey', label: tr('应用私钥', 'App private key'), placeholder: '-----BEGIN PRIVATE KEY-----', type: 'textarea', secret: true, recommended: true, accept: '.pem,.key,.txt', group: tr('应用签名', 'Application signing') },
        { key: 'keyMode', label: tr('验签方式', 'Verification mode'), placeholder: tr('选择验签方式', 'Choose verification mode'), type: 'select', defaultValue: 'public-key', options: [{ label: tr('普通公钥', 'Public key'), value: 'public-key' }, { label: tr('公钥证书', 'Certificates'), value: 'certificate' }], group: tr('支付宝验签', 'Alipay verification') },
        { key: 'alipayPublicKey', label: tr('支付宝公钥', 'Alipay public key'), placeholder: '-----BEGIN PUBLIC KEY-----', type: 'textarea', recommended: true, accept: '.pem,.key,.txt', visibleWhen: { field: 'keyMode', notEquals: 'certificate' }, group: tr('支付宝验签', 'Alipay verification') },
        { key: 'appPublicCert', label: tr('应用公钥证书', 'Application public certificate'), placeholder: '-----BEGIN CERTIFICATE-----', type: 'textarea', recommended: true, accept: '.crt,.pem,.txt', visibleWhen: { field: 'keyMode', equals: 'certificate' }, group: tr('支付宝验签', 'Alipay verification') },
        { key: 'alipayPublicCert', label: tr('支付宝公钥证书', 'Alipay public certificate'), placeholder: '-----BEGIN CERTIFICATE-----', type: 'textarea', recommended: true, accept: '.crt,.pem,.txt', visibleWhen: { field: 'keyMode', equals: 'certificate' }, group: tr('支付宝验签', 'Alipay verification') },
        { key: 'alipayRootCert', label: tr('支付宝根证书', 'Alipay root certificate'), placeholder: '-----BEGIN CERTIFICATE-----', type: 'textarea', recommended: true, accept: '.crt,.pem,.txt', visibleWhen: { field: 'keyMode', equals: 'certificate' }, group: tr('支付宝验签', 'Alipay verification') },
        { key: 'notifyUrl', label: tr('异步回调地址', 'Async callback URL'), placeholder: 'https://example.com/notify', type: 'url', group: tr('回调配置', 'Callback') },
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
        { key: 'token', label: tr('Token（消息校验）', 'Token (message verification)'), placeholder: tr('自定义 Token', 'Custom token'), type: 'password' },
        { key: 'encodingAesKey', label: 'EncodingAESKey', placeholder: '43 characters', type: 'password' },
      ],
    },
    {
      value: 'wechat-miniprogram',
      label: tr('微信小程序', 'WeChat Mini Program'),
      summaryKeys: ['metadata.appId', 'metadata.appSecret', 'credential'],
      fields: [
        { key: 'appId', label: 'AppID', placeholder: 'wx...', recommended: true },
        { key: 'appSecret', label: 'AppSecret', placeholder: '••••••••', type: 'password', recommended: true },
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
    {
      value: 'umeng', label: tr('友盟', 'Umeng'),
      fields: [{ key: 'appKey', label: 'AppKey', placeholder: '5...' }],
    },
  ]
}

export function getMapProviders(): ProviderPreset[] {
  return [
    { value: 'amap', label: tr('高德地图', 'Amap'), fields: [
      { key: 'webKey', label: tr('Web 服务 Key', 'Web service key'), placeholder: '••••••••', type: 'password' },
      { key: 'secretKey', label: tr('安全密钥', 'Secret key'), placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'baidu-map', label: tr('百度地图', 'Baidu Maps'), fields: [
      { key: 'ak', label: 'AK', placeholder: '••••••••', type: 'password' },
      { key: 'sk', label: 'SK', placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'tencent-map', label: tr('腾讯地图', 'Tencent Maps'), fields: [
      { key: 'key', label: 'Key', placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'google-map', label: 'Google Maps', fields: [
      { key: 'apiKey', label: 'API Key', placeholder: '••••••••', type: 'password' },
    ] },
  ]
}

export function getPushProviders(): ProviderPreset[] {
  return [
    { value: 'jpush', label: tr('极光推送', 'JPush'), fields: [
      { key: 'appKey', label: 'AppKey', placeholder: 'AppKey' },
      { key: 'masterSecret', label: 'MasterSecret', placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'getui', label: tr('个推', 'Getui'), fields: [
      { key: 'appId', label: 'AppID', placeholder: 'AppID' },
      { key: 'appKey', label: 'AppKey', placeholder: 'AppKey' },
      { key: 'masterSecret', label: 'MasterSecret', placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'apns', label: 'APNs (Apple)', fields: [
      { key: 'keyId', label: 'Key ID', placeholder: 'ABCDEFGHIJ' },
      { key: 'teamId', label: 'Team ID', placeholder: 'ABCDEFGHIJ' },
      { key: 'bundleId', label: 'Bundle ID', placeholder: 'com.example.app' },
      { key: 'privateKey', label: 'APNs Auth Key (.p8)', placeholder: '-----BEGIN PRIVATE KEY-----', type: 'textarea', secret: true, accept: '.p8,.pem,.key,.txt' },
    ] },
    { value: 'fcm', label: 'FCM (Firebase)', fields: [
      { key: 'projectId', label: tr('Firebase 项目 ID', 'Firebase project ID'), placeholder: 'my-firebase-project' },
      { key: 'serviceAccountJson', label: tr('服务账号 JSON', 'Service account JSON'), placeholder: '{ ... }', type: 'textarea', secret: true, accept: '.json,.txt' },
      { key: 'senderId', label: 'Sender ID', placeholder: tr('数字项目 ID', 'Numeric project ID') },
      { key: 'serverKey', label: tr('旧版 Server Key（仅兼容）', 'Legacy server key (compatibility only)'), placeholder: '••••••••', type: 'password' },
    ] },
  ]
}

export function getCaptchaProviders(): ProviderPreset[] {
  return [
    { value: 'geetest', label: tr('极验 (GeeTest)', 'GeeTest'), fields: [
      { key: 'captchaId', label: 'Captcha ID', placeholder: 'Captcha ID' },
      { key: 'captchaKey', label: 'Captcha Key', placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'recaptcha', label: 'reCAPTCHA (Google)', fields: [
      { key: 'siteKey', label: 'Site Key', placeholder: '6L...' },
      { key: 'secretKey', label: 'Secret Key', placeholder: '••••••••', type: 'password' },
    ] },
    { value: 'hcaptcha', label: 'hCaptcha', fields: [
      { key: 'siteKey', label: 'Site Key', placeholder: '10000000-...' },
      { key: 'secretKey', label: 'Secret Key', placeholder: '••••••••', type: 'password' },
    ] },
  ]
}
