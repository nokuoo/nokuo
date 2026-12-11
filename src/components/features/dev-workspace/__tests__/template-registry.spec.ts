import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import {
  createTemplateSelection,
  getConfigCategories,
  getConfigTemplate,
  getConfigTemplates,
  getMissingRecommendedProviderFields,
  searchConfigTemplates,
  getOfficialTemplates,
  setCustomConfigTemplates,
} from '../templates'
import { resolveConfigTemplateForDraft } from '../templates/resolution'
import { migrateDevWorkspaceData } from '../migrations'
import { buildConfigPayload, createDefaultConfig, hasSecretContent, matchesConfigSearch, normalizeConfigItem } from '../devWorkspaceSchema'
import { validateTemplateDraft } from '../templates/validation'
import { createConfigSearchCache } from '../search'

describe('config template registry', () => {
  it('keeps template ids unique and category references valid', () => {
    const templateIds = getConfigTemplates().map((template) => template.id)
    const categoryIds = new Set(getConfigCategories().map((category) => category.id))

    expect(new Set(templateIds).size).toBe(templateIds.length)
    expect(getConfigTemplates().every((template) => categoryIds.has(template.categoryId))).toBe(true)
  })

  it.each([
    ['AccessKey', 'access-credential'],
    ['AK', 'access-credential'],
    ['Redis', 'cache-service'],
    ['Webhook', 'webhook'],
    ['K8s', 'server'],
    ['environment variables', 'environment-config'],
    ['AppSecret', 'social-platform'],
    ['APIv3', 'payment'],
    ['微信支付', 'payment'],
    ['高德', 'map-service'],
    ['极光推送', 'push-service'],
    ['验证码', 'captcha-service'],
    ['友盟', 'observability'],
  ])('finds %s by template keywords', (query, templateId) => {
    expect(searchConfigTemplates(query).some((template) => template.id === templateId)).toBe(true)
  })

  it('limits results to the selected scene category', () => {
    const results = searchConfigTemplates('', 'credentials')

    expect(results.length).toBeGreaterThan(0)
    expect(results.every((template) => template.categoryId === 'credentials')).toBe(true)
  })

  it('creates a selection with persisted template identity and defaults', () => {
    const template = getConfigTemplate('object-storage')!
    const selection = createTemplateSelection(template)

    expect(selection.type).toBe('platform')
    expect(selection.defaultValues).toMatchObject({
      templateId: 'object-storage',
      categoryId: 'infrastructure',
      platformType: 'cloud',
    })
  })

  it('maps explicit legacy service types without discarding provider data', () => {
    const migrated = migrateDevWorkspaceData({ schemaVersion: 3, projects: [], projectItems: {}, personalItems: [{
      id: 'legacy-map', type: 'platform', templateId: 'payment', name: 'Map',
      fields: { platformType: 'map', provider: 'amap', metadata: { webKey: 'test-key', secretKey: 'test-secret' } },
    }] })
    const item = migrated.data.personalItems?.[0]
    expect(item).toMatchObject({ templateId: 'map-service', categoryId: 'external-services' })
    expect(item?.fields.metadata).toEqual({ webKey: 'test-key', secretKey: 'test-secret' })
    expect(resolveConfigTemplateForDraft('platform', { platformType: 'push' })?.id).toBe('push-service')
    const fcm = getConfigTemplate('push-service')?.providers?.find((entry) => entry.value === 'fcm')
    expect(fcm?.fields.find((field) => field.key === 'serviceAccountJson')).toMatchObject({ type: 'textarea', secret: true, accept: '.json,.txt' })
    expect(fcm?.fields.find((field) => field.key === 'serverKey')?.label).toContain('仅兼容')
  })

  it('suggests missing payment materials without requiring them and respects certificate mode', () => {
    const provider = getConfigTemplate('payment')?.providers?.find((entry) => entry.value === 'alipay')
    const publicKeyFields = getMissingRecommendedProviderFields(provider, { appId: 'test' }).map((field) => field.key)
    expect(publicKeyFields).toContain('privateKey')
    expect(publicKeyFields).toContain('alipayPublicKey')
    expect(publicKeyFields).not.toContain('appPublicCert')
    const certFields = getMissingRecommendedProviderFields(provider, { keyMode: 'certificate' }).map((field) => field.key)
    expect(certFields).toContain('appPublicCert')
    expect(certFields).toContain('alipayRootCert')
    expect(certFields).not.toContain('alipayPublicKey')
    expect(validateTemplateDraft({ type: 'platform', templateId: 'payment', name: 'Partial', provider: 'alipay' })).toBeNull()
  })

  it('builds canonical fields and lifecycle metadata for a template config', () => {
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000
    const payload = buildConfigPayload({
      type: 'apikey',
      templateId: 'access-credential',
      name: '阿里云生产凭证',
      provider: 'aliyun',
      key: 'LTAI-test',
      secret: 'secret-test',
      environment: 'production',
      tags: ['云服务', '生产'],
      expiresAt,
    })!

    expect(payload).toMatchObject({
      templateId: 'access-credential',
      categoryId: 'credentials',
      environment: 'production',
      status: 'active',
      tags: ['云服务', '生产'],
      expiresAt,
    })
    expect(payload.fields).toMatchObject({ provider: 'aliyun', key: 'LTAI-test', secret: 'secret-test' })
  })

  it('keeps manual status and computes rotation reminders from management fields', () => {
    const lastRotatedAt = Date.UTC(2026, 0, 1)
    const payload = buildConfigPayload({
      type: 'apikey',
      templateId: 'access-credential',
      name: '轮换凭证',
      provider: 'internal',
      key: 'token',
      status: 'rotation-due',
      rotationIntervalDays: 90,
      lastRotatedAt,
    })!

    expect(payload.status).toBe('rotation-due')
    expect(payload.nextRotationAt).toBe(lastRotatedAt + 90 * 24 * 60 * 60 * 1000)
  })

  it('creates default ports for connection-oriented templates', () => {
    expect(createDefaultConfig('database')).toMatchObject({ templateId: 'database', dbType: 'mysql', port: 3306 })
    expect(createDefaultConfig('server')).toMatchObject({ templateId: 'server', serverType: 'ssh', authType: 'password', port: 22 })
  })

  it('saves edited fields and provider metadata instead of stale fields', () => {
    const existing = normalizeConfigItem({
      type: 'platform', templateId: 'payment', name: '微信支付',
      fields: {
        platformType: 'payment', provider: 'wechat-pay', consoleUrl: 'https://old.example.com',
        metadata: { mchId: 'old-merchant', appId: 'wx-old', apiv3Key: 'old-key' },
      },
    })!
    const draft = {
      ...existing,
      ...existing.fields,
      mchId: 'legacy-merchant',
      consoleUrl: 'https://new.example.com',
      metadata: { mchId: 'new-merchant', appId: 'wx-old', apiv3Key: '' },
    }

    expect(buildConfigPayload(draft)?.fields).toMatchObject({
      consoleUrl: 'https://new.example.com',
      metadata: { mchId: 'new-merchant', appId: 'wx-old', apiv3Key: '' },
    })
  })

  it('keeps canonical saved fields authoritative over legacy top-level copies', () => {
    const item = normalizeConfigItem({
      type: 'database', templateId: 'database', name: '数据库', host: 'old.example.com',
      fields: { dbType: 'mysql', host: 'saved.example.com', username: 'saved-user' },
    })!

    expect(item.fields.host).toBe('saved.example.com')
    expect(buildConfigPayload({ ...item, ...item.fields, host: 'edited.example.com' })?.fields.host).toBe('edited.example.com')
    const migrated = migrateDevWorkspaceData({ schemaVersion: 3, projects: [], projectItems: {}, personalItems: [
      { ...item, host: 'old.example.com', fields: { ...item.fields, host: 'edited.example.com' } },
    ] })
    expect(migrated.data.personalItems?.[0].fields.host).toBe('edited.example.com')
    const legacy = migrateDevWorkspaceData({ schemaVersion: 2, projects: [], projectItems: {}, personalItems: [
      { ...item, host: 'legacy-top-level.example.com', fields: { ...item.fields, host: 'old-fields.example.com' } },
    ] })
    expect(legacy.data.personalItems?.[0].fields.host).toBe('legacy-top-level.example.com')
  })

  it('validates the current draft instead of stale required field values', () => {
    expect(validateTemplateDraft({
      type: 'database', templateId: 'database', name: '数据库', dbType: 'mysql',
      host: '', database: 'app', username: 'user',
      fields: { dbType: 'mysql', host: 'old.example.com', database: 'app', username: 'user' },
    })).toContain('主机')
  })

  it('uses template metadata for search and secret detection', () => {
    const item = normalizeConfigItem({
      id: 'credential-1',
      type: 'apikey',
      templateId: 'access-credential',
      name: '生产凭证',
      provider: 'aliyun',
      key: 'LTAI-test',
      secret: 'secret-test',
      endpoint: '',
      note: '',
      createdAt: 1,
      updatedAt: 1,
    })!

    expect(matchesConfigSearch(item, 'AccessKey')).toBe(true)
    expect(hasSecretContent(item)).toBe(true)
    expect(matchesConfigSearch(item, 'secret-test')).toBe(false)
  })

  it('reuses search documents until a searchable field changes or the cache is cleared', () => {
    const item = reactive(normalizeConfigItem({
      id: 'search-cache', type: 'website', templateId: 'website', name: 'Test site',
      notes: 'Old note',
    })!)
    delete item.fields.url
    const cache = createConfigSearchCache()
    const first = cache.get(item)
    expect(cache.get(item)).toBe(first)

    item.fields.url = 'https://updated.example.test'
    expect(cache.get(item).text).toContain('updated.example.test')
    item.notes = 'New note'
    const updated = cache.get(item)
    expect(updated.text).toContain('new note')
    expect(updated.text).not.toContain('old note')

    cache.clear()
    expect(cache.get(item)).not.toBe(updated)
  })

  it('does not index secret or unknown provider metadata values', () => {
    const payment = normalizeConfigItem({
      id: 'payment-1', type: 'platform', templateId: 'payment', name: '微信支付',
      fields: { platformType: 'payment', provider: 'wechat-pay', metadata: {
        mchId: 'merchant-public-id', apiv3Key: 'private-search-value', legacyValue: 'unknown-private-value',
      } },
    })!
    expect(matchesConfigSearch(payment, 'merchant-public-id')).toBe(true)
    expect(matchesConfigSearch(payment, 'private-search-value')).toBe(false)
    expect(matchesConfigSearch(payment, 'unknown-private-value')).toBe(false)
    expect(hasSecretContent(payment)).toBe(true)

    const official = normalizeConfigItem({
      id: 'official-1', type: 'platform', templateId: 'social-platform', name: '公众号',
      fields: { platformType: 'social', provider: 'wechat-official', metadata: { encodingAesKey: 'private-aes-value' } },
    })!
    expect(matchesConfigSearch(official, 'private-aes-value')).toBe(false)
    expect(hasSecretContent(official)).toBe(true)
  })

  it('validates required fields from the concrete template instead of the renderer type', () => {
    expect(validateTemplateDraft({
      type: 'apikey',
      templateId: 'webhook',
      name: '支付回调',
      endpoint: 'https://example.com/webhook',
      secret: '',
    })).toBeNull()

    expect(validateTemplateDraft({
      type: 'apikey',
      templateId: 'webhook',
      name: '支付回调',
      endpoint: '',
    })).toBe('请填写 回调地址')
  })

  it('provides an official import sheet for every built-in template', () => {
    expect(getOfficialTemplates()).toHaveLength(getConfigTemplates().length)
  })

  it('merges runtime custom templates into search and lookup', () => {
    setCustomConfigTemplates([{
      id: 'custom-cos', source: 'custom', categoryId: 'infrastructure', formType: 'platform',
      name: '腾讯云 COS', description: '自定义对象存储', keywords: ['cos'], tags: ['COS'], icon: 'settings-2', order: 1000,
      fields: [{ key: 'name', label: 'Config name', type: 'text', required: true }],
    }])

    expect(getConfigTemplate('custom-cos')?.source).toBe('custom')
    expect(searchConfigTemplates('腾讯云').map((template) => template.id)).toContain('custom-cos')
    setCustomConfigTemplates([])
  })

  it('resolves a specialized template from draft content', () => {
    expect(resolveConfigTemplateForDraft('website', {
      name: 'Cloudflare DNS',
      url: 'https://dash.cloudflare.com',
    })?.id).toBe('domain-dns')

    expect(resolveConfigTemplateForDraft('server', {
      name: 'SSH 服务器',
      privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----',
    })?.id).toBe('server')
  })
})
