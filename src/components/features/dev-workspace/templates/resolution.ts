import type { ConfigTemplateDefinition } from './types'
import { getConfigTemplate, getDefaultTemplateForFormType } from './registry'

function normalizeText(value: unknown) {
  return String(value ?? '').trim().toLocaleLowerCase()
}

function containsAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword))
}

export function resolveConfigTemplateForDraft(
  formType: ConfigTemplateDefinition['formType'],
  draft: Record<string, unknown>,
  rawText = '',
) {
  const explicitTemplate = getConfigTemplate(normalizeText(draft.templateId))
  if (explicitTemplate) return explicitTemplate

  const text = [
    rawText,
    draft.name,
    draft.provider,
    draft.url,
    draft.loginUrl,
    draft.consoleUrl,
    draft.endpoint,
    draft.content,
  ]
    .map(normalizeText)
    .filter(Boolean)
    .join(' ')

  switch (formType) {
    case 'website':
      if (containsAny(text, ['dns', 'domain', '域名', '解析', 'nameserver', 'cloudflare'])) {
        return getConfigTemplate('domain-dns')
      }
      return getConfigTemplate('project-website')
    case 'panel':
      return getConfigTemplate('admin-panel')
    case 'account':
      return getConfigTemplate('login-account')
    case 'database':
      if (containsAny(text, ['redis', 'memcached', '缓存'])) return getConfigTemplate('cache-service')
      if (containsAny(text, ['rabbitmq', 'kafka', 'rocketmq', 'mqtt', 'broker', '消息队列'])) return getConfigTemplate('message-broker')
      return getConfigTemplate('database')
    case 'server':
      return getConfigTemplate('server')
    case 'apikey':
      if (containsAny(text, ['oauth', 'sso', 'client id', 'client_id'])) return getConfigTemplate('oauth-application')
      if (containsAny(text, ['webhook', 'callback', '回调', '签名'])) return getConfigTemplate('webhook')
      return getConfigTemplate('access-credential')
    case 'aiprovider':
      return getConfigTemplate('ai-provider')
    case 'platform': {
      const platformType = normalizeText(draft.platformType)
      if (containsAny(text, ['s3', 'oss', 'cos', 'r2', 'bucket', 'region', '对象存储'])) return getConfigTemplate('object-storage')
      if (platformType === 'payment') return getConfigTemplate('payment')
      if (platformType === 'messaging') return getConfigTemplate('messaging')
      if (platformType === 'social') return getConfigTemplate('social-platform')
      if (platformType === 'monitoring' || platformType === 'analytics') return getConfigTemplate('observability')
      if (platformType === 'map') return getConfigTemplate('map-service')
      if (platformType === 'push') return getConfigTemplate('push-service')
      if (platformType === 'captcha') return getConfigTemplate('captcha-service')
      return getDefaultTemplateForFormType('platform')
    }
    case 'devaccess': {
      const accessType = normalizeText(draft.accessType)
      if (containsAny(text, ['ssl', 'tls', '证书', 'private key'])) return getConfigTemplate('tls-certificate')
      if (accessType === 'sshconfig') return getConfigTemplate('ssh-config')
      if (accessType === 'env') return getConfigTemplate('environment-config')
      if (accessType === 'cicd' || containsAny(text, ['ci', 'cd', 'pipeline', 'jenkins', 'actions'])) return getConfigTemplate('cicd')
      if (accessType === 'registry' || accessType === 'package' || containsAny(text, ['registry', 'docker hub', 'npm', 'maven', '镜像'])) return getConfigTemplate('registry')
      return getConfigTemplate('git-repository')
    }
    default:
      return getDefaultTemplateForFormType(formType)
  }
}
