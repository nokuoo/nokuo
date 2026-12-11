import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setAppLocale } from '@/i18n'
import ConfigDetailDrawer from '../ConfigDetailDrawer.vue'
import { normalizeConfigItem } from '../devWorkspaceSchema'

vi.mock('@/stores/devWorkspace', () => ({ useDevWorkspaceStore: () => ({ updateConfigNotes: vi.fn() }) }))
vi.mock('@/stores/sync', () => ({ useSyncStore: () => ({ markWorkspaceActivity: vi.fn() }) }))
vi.mock('@/services/clipboard-service', () => ({ clipboardService: { writeText: vi.fn() } }))
vi.mock('@/services/notification-service', () => ({ notificationService: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock('@/services/confirm-dialog-service', () => ({ confirmDialogService: { confirm: vi.fn(async () => true) } }))
vi.mock('@/platform/host', () => ({ host: { runtime: { hasNativeHost: true }, window: { openUrl: vi.fn() } } }))

describe('ConfigDetailDrawer', () => {
  beforeEach(() => setAppLocale('zh-CN'))

  it('groups payment fields and reveals only the selected secret, resetting on close', async () => {
    const item = normalizeConfigItem({
      id: 'payment', type: 'platform', templateId: 'payment', name: 'WeChat Pay',
      fields: { platformType: 'payment', provider: 'wechat-pay', metadata: {
        mchId: 'merchant-test', privateKey: 'private-test', apiv3Key: 'api-test',
      } },
      workspaceId: 'personal', projectId: null, createdAt: 1, updatedAt: 1,
    })!
    const wrapper = mount(ConfigDetailDrawer, {
      props: { modelValue: true, item },
      global: { plugins: [i18n], stubs: { Teleport: true, NotesDrawer: true } },
    })
    expect(wrapper.text()).toContain('商户与应用')
    expect(wrapper.text()).toContain('请求签名')
    expect(wrapper.text()).toContain('状态是本地记录，不代表远程服务已验证可用。')
    expect(wrapper.text()).toContain('常用资料尚未填写')
    expect(wrapper.text()).not.toContain('private-test')
    expect(wrapper.text()).not.toContain('api-test')

    await wrapper.get('button[title="显示 商户 API 私钥"]').trigger('click')
    expect(wrapper.text()).toContain('private-test')
    expect(wrapper.text()).not.toContain('api-test')
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.text()).not.toContain('private-test')
  })
})
