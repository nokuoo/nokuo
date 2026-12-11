import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import ProjectEnvExportDialog from '../ProjectEnvExportDialog.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import type { ConfigItem } from '@/stores/devWorkspace'

const AppDialogStub = {
  name: 'AppDialog',
  template: '<div class="app-dialog-stub"><slot /><slot name="footer" /></div>',
  props: ['modelValue', 'title', 'width'],
}

const clipboardWriteText = vi.hoisted(() => vi.fn())
const notificationMock = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))
const exportFileMock = vi.hoisted(() => vi.fn(async () => {}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const labels: Record<string, string> = {
        'devWorkspace.exportDialog.title': '导出环境变量',
        'devWorkspace.exportDialog.ariaLabel': '导出格式',
        'devWorkspace.exportDialog.groupByConfig': '按配置分组',
        'devWorkspace.exportDialog.summary': '聚合了 2 个配置的 5 个环境变量',
        'devWorkspace.exportDialog.copy': '复制',
        'devWorkspace.exportDialog.saveFile': '保存文件',
        'devWorkspace.exportDialog.noExportable': '没有可导出的内容',
        'devWorkspace.exportDialog.copied': '已复制到剪贴板',
        'devWorkspace.exportDialog.saved': '已保存文件',
        'devWorkspace.exportDialog.saveFailed': '保存文件失败',
      }
      return labels[key] || key
    },
  }),
  createI18n: () => ({
    global: { t: (key: string) => key },
  }),
}))

vi.mock('@/services/clipboard-service', () => ({
  clipboardService: { writeText: clipboardWriteText },
}))

vi.mock('@/services/notification-service', () => ({
  notificationService: notificationMock,
}))

vi.mock('@/platform/host', () => ({
  host: {
    runtime: { hasNativeHost: true },
    dialog: { exportFile: exportFileMock },
  },
}))

const baseItem: ConfigItem = {
  id: '',
  name: '',
  type: 'database',
  templateId: 'database',
  categoryId: 'infrastructure',
  environment: 'production',
  status: 'active',
  tags: [],
  fields: {},
  workspaceId: 'project:test',
  projectId: 'test',
  createdAt: 1,
  updatedAt: 1,
}

function makeItems(): ConfigItem[] {
  return [
    {
      ...baseItem,
      id: 'db-1',
      name: '生产数据库',
      type: 'database',
      fields: { host: 'db.example.com', port: 3306, password: 'secret' },
    },
    {
      ...baseItem,
      id: 'srv-1',
      name: '生产服务器',
      type: 'server',
      fields: { host: '10.0.0.8', username: 'root' },
    },
  ]
}

describe('ProjectEnvExportDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders aggregated env output for given items', () => {
    const wrapper = mount(ProjectEnvExportDialog, {
      props: { modelValue: true, items: makeItems() },
      global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: AppDialogStub } },
    })

    const pre = wrapper.find('pre')
    expect(pre.exists()).toBe(true)
    expect(pre.text()).toContain('DB_HOST=db.example.com')
    expect(pre.text()).toContain('DB_PORT=3306')
    expect(pre.text()).toContain('SSH_HOST=10.0.0.8')
  })

  it('shows correct env variable count', () => {
    const wrapper = mount(ProjectEnvExportDialog, {
      props: { modelValue: true, items: makeItems() },
      global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: AppDialogStub } },
    })

    expect(wrapper.text()).toContain('聚合了 2 个配置的 5 个环境变量')
  })

  it('switches to docker-compose format', async () => {
    const wrapper = mount(ProjectEnvExportDialog, {
      props: { modelValue: true, items: makeItems() },
      global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: AppDialogStub } },
    })

    const dockerBtn = wrapper.findAll('.format-btn')[1]
    await dockerBtn.trigger('click')

    const pre = wrapper.find('pre')
    expect(pre.text()).toContain('environment:')
    expect(pre.text()).toContain('  DB_HOST: db.example.com')
    // groupByConfig checkbox should be hidden in docker-compose mode
    expect(wrapper.find('.env-export__group-toggle').exists()).toBe(false)
  })

  it('copies output to clipboard', async () => {
    const wrapper = mount(ProjectEnvExportDialog, {
      props: { modelValue: true, items: makeItems() },
      global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: AppDialogStub } },
    })

    // Find the copy button (first footer button)
    const buttons = wrapper.findAll('button')
    const copyBtn = buttons.find((btn) => btn.text().includes('复制'))
    expect(copyBtn).toBeTruthy()
    await copyBtn!.trigger('click')

    expect(clipboardWriteText).toHaveBeenCalledTimes(1)
    const copiedText = clipboardWriteText.mock.calls[0][0] as string
    expect(copiedText).toContain('DB_HOST=db.example.com')
    expect(notificationMock.success).toHaveBeenCalledWith('已复制到剪贴板')
  })

  it('saves file with correct name via host.dialog.exportFile', async () => {
    const wrapper = mount(ProjectEnvExportDialog, {
      props: { modelValue: true, items: makeItems(), projectName: 'myproject' },
      global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: AppDialogStub } },
    })

    const buttons = wrapper.findAll('button')
    const saveBtn = buttons.find((btn) => btn.text().includes('保存文件'))
    expect(saveBtn).toBeTruthy()
    await saveBtn!.trigger('click')

    expect(exportFileMock).toHaveBeenCalledTimes(1)
    const [content, fileName] = exportFileMock.mock.calls[0] as unknown as [string, string]
    expect(content).toContain('DB_HOST=db.example.com')
    expect(fileName).toBe('myproject.env')
  })

  it('uses docker-compose filename when format is docker-compose', async () => {
    const wrapper = mount(ProjectEnvExportDialog, {
      props: { modelValue: true, items: makeItems(), projectName: 'myproject' },
      global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: AppDialogStub } },
    })

    // Switch to docker-compose
    const dockerBtn = wrapper.findAll('.format-btn')[1]
    await dockerBtn.trigger('click')

    const saveBtn = wrapper.findAll('button').find((btn) => btn.text().includes('保存文件'))
    await saveBtn!.trigger('click')

    const [, fileName] = exportFileMock.mock.calls[0] as unknown as [string, string]
    expect(fileName).toBe('myproject-docker-compose.yml')
  })
})
