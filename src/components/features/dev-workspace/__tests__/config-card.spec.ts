import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import i18n, { setAppLocale } from '@/i18n'
import ConfigCard from '../ConfigCard.vue'
import { normalizeConfigItem } from '../devWorkspaceSchema'

const notificationMock = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@/services/notification-service', () => ({ notificationService: notificationMock }))
vi.mock('@/services/clipboard-service', () => ({ clipboardService: { writeText: vi.fn() } }))
vi.mock('@/services/confirm-dialog-service', () => ({ confirmDialogService: { confirm: vi.fn(async () => true) } }))
vi.mock('@/platform/host', () => ({
  host: {
    runtime: { hasNativeHost: true },
    window: { openUrl: vi.fn() },
    s3: { testConnection: vi.fn(async () => ({ success: true, message: 'ok' })) },
  },
}))

function makeCredential() {
  return normalizeConfigItem({
    id: 'credential-1',
    type: 'apikey',
    templateId: 'access-credential',
    name: 'Aliyun production credential',
    credentialMode: 'access-key',
    provider: 'aliyun',
    key: 'LTAI-example-key',
    secret: 'secret-example-value',
    endpoint: 'https://example.com',
    note: '',
    environment: 'production',
    status: 'active',
      tags: ['Cloud service', 'Production'],
    workspaceId: 'project:test',
    projectId: 'test',
    createdAt: 1,
    updatedAt: 1,
  })!
}

function makeSshServer(serverType = 'ssh') {
  return normalizeConfigItem({
    id: 'server-1',
    type: 'server',
    templateId: 'server',
    name: 'Production server',
    fields: {
      serverType,
      host: 'server.example.com',
      port: 22,
      username: 'deploy',
      authType: 'password',
      password: 'secret',
    },
    workspaceId: 'project:test',
    projectId: 'test',
    createdAt: 1,
    updatedAt: 1,
  })!
}

describe('ConfigCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setAppLocale('zh-CN')
    vi.clearAllMocks()
  })

  it('renders template metadata and masks secret fields', () => {
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item: makeCredential() } })

    expect(wrapper.text()).toContain('访问凭证')
    expect(wrapper.text()).toContain('生产')
    expect(wrapper.text()).not.toContain('生效中')
    expect(wrapper.text()).not.toContain('Cloud service')
    expect(wrapper.text()).not.toContain('secret-example-value')
  })

  it('emits clone, move, status and rotation actions', async () => {
    const item = makeCredential()
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    await wrapper.get('button[title="更多操作"]').trigger('click')
    await wrapper.get('button[title="克隆配置"]').trigger('click')
    await wrapper.get('button[title="更多操作"]').trigger('click')
    await wrapper.get('button[title="移动到其他项目"]').trigger('click')
    await wrapper.get('button[title="更多操作"]').trigger('click')
    await wrapper.get('button[title="禁用配置"]').trigger('click')
    await wrapper.get('button[title="更多操作"]').trigger('click')
    await wrapper.get('button[title="标记已轮换"]').trigger('click')

    expect(wrapper.emitted('clone')?.[0]).toEqual([item])
    expect(wrapper.emitted('move')?.[0]).toEqual([item])
    expect(wrapper.emitted('toggle-status')?.[0]).toEqual([item])
    expect(wrapper.emitted('rotate')?.[0]).toEqual([item])
  })

  it('emits open-detail when the card body is clicked', async () => {
    const item = makeCredential()
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    await wrapper.get('.config-card').trigger('click')

    expect(wrapper.emitted('open-detail')?.[0]).toEqual([item])
  })

  it('opens the SSH terminal action only for SSH server configs', async () => {
    const item = makeSshServer()
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    await wrapper.get('button[title="更多操作"]').trigger('click')
    await wrapper.get('button[title="连接 SSH 终端"]').trigger('click')

    expect(wrapper.emitted('connect-ssh')?.[0]).toEqual([item])

    const dockerItem = makeSshServer('docker')
    const dockerCard = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item: dockerItem } })
    await dockerCard.get('button[title="更多操作"]').trigger('click')
    expect(dockerCard.find('button[title="连接 SSH 终端"]').exists()).toBe(false)
  })

  it('tests URL reachability for templates with the capability', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }))
    const item = normalizeConfigItem({
      id: 'website-1',
      type: 'website',
      templateId: 'project-website',
      name: 'Production website',
      websiteType: 'production',
      url: 'https://example.com',
      note: '',
      workspaceId: 'project:test',
      projectId: 'test',
      createdAt: 1,
      updatedAt: 1,
    })!
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    await wrapper.get('button[title="更多操作"]').trigger('click')
    await wrapper.get('button[title="检查连通性"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('https://example.com', expect.objectContaining({ method: 'HEAD' }))
    expect(notificationMock.success).toHaveBeenCalledWith('连通性检查成功')
    fetchMock.mockRestore()
  })

  it('renders provider metadata from canonical fields-only platform items', () => {
    const item = normalizeConfigItem({
      id: 'platform-1',
      type: 'platform',
      templateId: 'payment',
      name: 'WeChat Pay',
      fields: {
        platformType: 'payment',
        provider: 'wechat-pay',
        metadata: { mchId: '1900000109', apiv3Key: 'secret-v3' },
      },
      workspaceId: 'project:test',
      projectId: 'test',
      createdAt: 1,
      updatedAt: 1,
    })!
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    expect(wrapper.text()).toContain('商户号')
    expect(wrapper.text()).not.toContain('secret-v3')
  })

  it('shows and copies the useful mini-program fields while masking the secret', () => {
    const item = normalizeConfigItem({
      id: 'mini-1', type: 'platform', templateId: 'social-platform', name: 'Mini program',
      fields: { platformType: 'social', provider: 'wechat-miniprogram', metadata: { appId: 'wx-test', appSecret: 'secret-test' } },
      workspaceId: 'personal', projectId: null, createdAt: 1, updatedAt: 1,
    })!
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })
    expect(wrapper.text()).toContain('微信小程序')
    expect(wrapper.text()).toContain('wx-test')
    expect(wrapper.text()).not.toContain('secret-test')
    expect(wrapper.find('button[title="复制 AppSecret"]').exists()).toBe(true)

    const list = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item, layout: 'list' } })
    expect(list.find('button[title="复制 AppSecret"]').exists()).toBe(true)
  })

  it('shows at most three summary rows and keeps overflow details out of the card', () => {
    const item = normalizeConfigItem({
      id: 'database-1',
      type: 'database',
      templateId: 'database',
      name: 'Production DB',
      fields: {
        host: 'db.internal',
        port: 3306,
        database: 'app_prod',
        username: 'root',
        password: 'secret-pass',
      },
      workspaceId: 'project:test',
      projectId: 'test',
      createdAt: 1,
      updatedAt: 1,
    })!
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    expect(wrapper.findAll('.card-field-row')).toHaveLength(3)
    expect(wrapper.text()).not.toContain('username')
    expect(wrapper.text()).not.toContain('secret-pass')
  })

  it('does not pad empty field rows when a config has fewer summary fields', () => {
    const item = normalizeConfigItem({
      id: 'website-compact',
      type: 'website',
      templateId: 'project-website',
      name: 'Inventory system',
      fields: {
        url: 'https://example.com',
      },
      workspaceId: 'project:test',
      projectId: 'test',
      createdAt: 1,
      updatedAt: 1,
    })!
    const wrapper = mount(ConfigCard, { global: { plugins: [i18n] }, props: { item } })

    expect(wrapper.findAll('.card-field-row')).toHaveLength(1)
  })

  it('renders list layout as inline summary rows instead of preview tiles', () => {
    const wrapper = mount(ConfigCard, {
      global: { plugins: [i18n] },
      props: { item: makeCredential(), layout: 'list' },
    })

    expect(wrapper.find('.list-card-row').exists()).toBe(true)
    expect(wrapper.text()).toContain('Aliyun production credential')
    expect(wrapper.find('.card-fields').exists()).toBe(false)
  })
})
