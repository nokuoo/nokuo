import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setAppLocale } from '@/i18n'
import ImportWizardDialog from '../ImportWizardDialog.vue'

const mocks = vi.hoisted(() => ({ store: null as any, error: vi.fn() }))
vi.mock('@/stores/devWorkspace', () => ({ useDevWorkspaceStore: () => mocks.store }))
vi.mock('@/services/notification-service', () => ({ notificationService: { error: mocks.error, success: vi.fn() } }))

describe('personal workspace import', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
    vi.clearAllMocks()
    mocks.store = reactive({
      currentWorkspaceScope: 'personal', currentProjectId: null,
      workspaceData: { personalItems: [], projectItems: { 'project-1': [] } },
      projectSpace: { projects: [{ id: 'project-1', name: 'Project', items: [] }] },
      getCurrentWorkspaceContext: () => ({ scope: 'personal', workspaceId: 'personal', projectId: null }),
      addItemsToWorkspace: vi.fn().mockRejectedValueOnce(new Error('sync failed')).mockResolvedValue([]),
      updateItemInWorkspace: vi.fn(),
    })
  })

  it('keeps the target and creation IDs on retry after a partial failure', async () => {
    const wrapper = mount(ImportWizardDialog, {
      props: { modelValue: false, presetSource: 'password-csv' },
      global: {
        plugins: [i18n],
        stubs: { AppDialog: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /><slot name="footer" /></div>' } },
      },
    })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.text()).toContain('仅个人空间')

    const file = new File([], 'test.csv', { type: 'text/csv' })
    Object.defineProperty(file, 'text', { value: async () => 'name,url,username,password\nTest,https://example.com,alice,synthetic-value' })
    const input = wrapper.get('input[accept=".csv"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()

    const execute = () => wrapper.findAll('button').find((button) => button.text() === '执行导入')!
    expect(execute().attributes('disabled')).toBeUndefined()
    await execute().trigger('click')
    await flushPromises()
    expect(mocks.error).toHaveBeenCalledOnce()
    mocks.store.currentWorkspaceScope = 'project'
    mocks.store.currentProjectId = 'project-1'
    await execute().trigger('click')
    await flushPromises()

    expect(mocks.store.addItemsToWorkspace).toHaveBeenCalledTimes(2)
    const [first, second] = mocks.store.addItemsToWorkspace.mock.calls
    expect(first[0]).toEqual({ scope: 'personal', workspaceId: 'personal', projectId: null })
    expect(second[0]).toEqual(first[0])
    expect(second[2]).toEqual(first[2])
    expect(first[2]).toHaveLength(1)
    expect(wrapper.emitted('completed')).toHaveLength(1)
    wrapper.unmount()
  })
})
