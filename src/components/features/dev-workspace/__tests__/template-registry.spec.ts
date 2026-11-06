import { describe, expect, it } from 'vitest'
import {
  createTemplateSelection,
  getConfigCategories,
  getConfigTemplate,
  getConfigTemplates,
  searchConfigTemplates,
  getOfficialTemplates,
  setCustomConfigTemplates,
} from '../templates'
import { resolveConfigTemplateForDraft } from '../templates/resolution'
import { buildConfigPayload, createDefaultConfig, hasSecretContent, matchesConfigSearch, normalizeConfigItem } from '../devWorkspaceSchema'
import { validateTemplateDraft } from '../templates/validation'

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
