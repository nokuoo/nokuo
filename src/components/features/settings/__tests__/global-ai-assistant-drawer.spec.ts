import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, ref } from 'vue'
import GlobalAiAssistantDrawer from '../GlobalAiAssistantDrawer.vue'

const hoisted = vi.hoisted(() => {
  const items = [
    { id: 'item-1', name: '内网面板', type: 'database', tags: ['面板'] },
    { id: 'item-2', name: '外网面板', type: 'database', tags: [] },
    { id: 'item-3', name: 'fastadmin', type: 'database', tags: ['后台'] },
  ]
  const messages: Record<string, string> = {
    'aiAssistant.title': 'AI 助手',
    'aiAssistant.statusReady': '已就绪 · {name} ({model})',
    'aiAssistant.quick.envLabel': '.env 模板',
    'aiAssistant.quick.envPrompt': 'ENV_PROMPT',
    'aiAssistant.quick.handoffLabel': '交接说明',
    'aiAssistant.quick.handoffPrompt': 'HANDOFF_PROMPT',
    'aiAssistant.quick.organizeLabel': '整理杂乱配置',
    'aiAssistant.quick.organizePrompt': 'ORGANIZE_PROMPT\n\n',
    'aiAssistant.quick.infraLabel': '生成 Nginx / Docker 模板',
    'aiAssistant.quick.infraPrompt': 'INFRA_PROMPT',
    'aiAssistant.quick.diagnoseLabel': '排查服务 / 命令报错',
    'aiAssistant.quick.diagnosePrompt': 'DIAGNOSE_PROMPT\n\n',
    'aiAssistant.quick.healthAuditLabel': '全局配置体检',
    'aiAssistant.quick.healthAuditPrompt': 'HEALTH_PROMPT',
    'aiAssistant.quick.envDiffLabel': '跨环境对齐检查',
    'aiAssistant.quick.envDiffPrompt': 'ENVDIFF_PROMPT',
  }
  const t = (key: string, params?: Record<string, string>) => {
    let text = messages[key] ?? key
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        text = text.replace(`{${name}}`, value)
      }
    }
    return text
  }
  return { items, t }
})

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: hoisted.t, locale: ref('zh-CN') }),
  }
})

vi.mock('@/stores/devWorkspace', () => ({
  useDevWorkspaceStore: () => ({
    currentItems: hoisted.items,
    projects: [],
    currentWorkspaceScope: 'personal',
    currentProjectId: null,
    workspaceData: null,
    updateProjectNotes: vi.fn(async () => undefined),
  }),
}))

vi.mock('@/stores/teamWorkspace', () => ({
  useTeamWorkspaceStore: () => ({
    isTeamScopeActive: false,
    currentItems: [],
    currentProjectId: null,
    data: { projects: [] },
  }),
}))

vi.mock('@/stores/vault', () => ({
  useVaultStore: () => ({ state: { isUnlocked: true } }),
}))

vi.mock('@/components/features/settings/useAiProviders', () => ({
  useAiProviders: () => ({
    settingsStore: { setDefaultAiProvider: vi.fn() },
    readyProviders: ref([{ id: 'p1', name: 'Test Gateway', model: 'test-model' }]),
    canUseAi: ref(true),
    defaultProvider: computed(() => ({ id: 'p1', name: 'Test Gateway', model: 'test-model' })),
    shouldConfirmBeforeSend: ref(false),
    runAiOrConfirm: vi.fn(),
  }),
}))

vi.mock('@/services/ai-service', () => ({
  aiService: {
    isSupported: () => true,
    complete: vi.fn(async () => ({ content: '' })),
    completeStream: undefined,
  },
}))

vi.mock('@/services/clipboard-service', () => ({
  clipboardService: { writeText: vi.fn(async () => undefined) },
}))

vi.mock('@/services/notification-service', () => ({
  notificationService: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}))

vi.mock('@/components/features/settings/AiActionConfirmDialog.vue', () => ({
  default: defineComponent({ name: 'AiActionConfirmDialog', render: () => h('div') }),
}))

vi.mock('@/components/ui/dialog/AppDialog.vue', () => ({
  default: defineComponent({
    name: 'AppDialog',
    setup: (_props, { slots }) => () => h('div', slots.default?.()),
  }),
}))

vi.mock('@/components/ui/button/AppButton.vue', () => ({
  default: defineComponent({
    name: 'AppButton',
    setup: (_props, { slots }) => () => h('button', slots.default?.()),
  }),
}))

vi.mock('@/components/ui/alert/AppAlert.vue', () => ({
  default: defineComponent({ name: 'AppAlert', render: () => h('div') }),
}))

async function setComposerText(textarea: ReturnType<ReturnType<typeof mountDrawer>['find']>, value: string) {
  const el = textarea.element as HTMLTextAreaElement
  el.value = value
  el.selectionStart = value.length
  el.selectionEnd = value.length
  await textarea.trigger('input')
}

function mountDrawer() {
  return mount(GlobalAiAssistantDrawer, {
    // A Teleport stub recreates the textarea when the menu opens. Exercise the real dock.
    props: { modelValue: true, availableWidth: 940 },
    attachTo: document.body,
  })
}

describe('GlobalAiAssistantDrawer / and @ composer menus', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('keeps the draft when docking, resizing and switching to the narrow overlay', async () => {
    const wrapper = mount(GlobalAiAssistantDrawer, {
      props: { modelValue: true, availableWidth: 940 },
      attachTo: document.body,
    })
    try {
      expect(wrapper.get('aside').attributes('role')).toBe('complementary')
      const separator = wrapper.get('[role="separator"]')
      expect(separator.attributes('aria-valuenow')).toBe('360')
      await separator.trigger('keydown', { key: 'ArrowLeft' })
      expect(separator.attributes('aria-valuenow')).toBe('376')
      await separator.trigger('keydown', { key: 'End' })
      expect(separator.attributes('aria-valuenow')).toBe('420')
      await wrapper.get('textarea').setValue('pending question')
      await wrapper.get('.ai-layout-toggle').trigger('click')
      expect(document.body.querySelector('.ai-drawer-panel')?.getAttribute('aria-modal')).toBe('true')
      await wrapper.setProps({ modelValue: false })
      await wrapper.setProps({ modelValue: true })
      expect(wrapper.get('aside').attributes('role')).toBe('complementary')
      await wrapper.setProps({ availableWidth: 540 })
      expect(document.body.querySelector('.ai-drawer-layer.is-docked')).toBeNull()
      expect(document.body.querySelector('.ai-drawer-panel')?.getAttribute('role')).toBe('dialog')
      await wrapper.setProps({ availableWidth: 940 })
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('pending question')
      expect(wrapper.get('[role="separator"]').attributes('aria-valuenow')).toBe('420')
    } finally {
      wrapper.unmount()
    }
  })

  it('shows reference prompts without sending and leaves the dock open on workspace Escape', async () => {
    const wrapper = mountDrawer()
    try {
      await wrapper.setProps({ presetRefs: { ids: ['item-1'], nonce: 1 } })
      expect(wrapper.emitted('referencesChange')?.at(-1)).toEqual([['item-1']])
      const actions = wrapper.findAll('.global-ai-quick-chip')
      expect(actions.slice(0, 2).map(action => action.text())).toEqual(['.env 模板', '交接说明'])
      await actions[0].trigger('click')
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('ENV_PROMPT')
      await actions[1].trigger('click')
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('HANDOFF_PROMPT')
      expect(wrapper.findAll('.global-ai-msg')).toHaveLength(0)
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      await wrapper.get('textarea').trigger('keydown', { key: 'Escape' })
      expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    } finally {
      wrapper.unmount()
    }
  })

  it('opens the capability menu on /, filters by label, and inserts the prompt with Enter', async () => {
    const wrapper = mountDrawer()
    const textarea = wrapper.find('textarea.global-ai-textarea')
    expect(textarea.exists()).toBe(true)

    await setComposerText(textarea, '/')
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(true)
    expect(wrapper.findAll('[data-trigger-row]')).toHaveLength(5)

    await setComposerText(textarea, '/排查')
    const filtered = wrapper.findAll('[data-trigger-row]')
    expect(filtered).toHaveLength(1)
    expect(filtered[0].text()).toContain('排查服务 / 命令报错')

    await textarea.trigger('keydown', { key: 'Enter' })
    expect((textarea.element as HTMLTextAreaElement).value).toBe('DIAGNOSE_PROMPT\n\n')
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(false)
    wrapper.unmount()
  })

  it('moves selection with arrow keys inside the slash menu', async () => {
    const wrapper = mountDrawer()
    const textarea = wrapper.find('textarea.global-ai-textarea')

    await setComposerText(textarea, '/')
    await textarea.trigger('keydown', { key: 'ArrowDown' })
    const rows = wrapper.findAll('[data-trigger-row]')
    expect(rows[1].classes()).toContain('active')

    await textarea.trigger('keydown', { key: 'Enter' })
    expect((textarea.element as HTMLTextAreaElement).value).toBe('INFRA_PROMPT')
    wrapper.unmount()
  })

  it('references a config item via @, inserts @name text, and shows the reference chip', async () => {
    const wrapper = mountDrawer()
    const textarea = wrapper.find('textarea.global-ai-textarea')

    await setComposerText(textarea, '看看 @内网')
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(true)
    const rows = wrapper.findAll('[data-trigger-row]')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('内网面板')

    await textarea.trigger('keydown', { key: 'Enter' })
    expect((textarea.element as HTMLTextAreaElement).value).toBe('看看 @内网面板 ')
    expect(wrapper.find('.global-ai-ref-chip').text()).toContain('内网面板')

    // Esc 关闭当前菜单，继续输入后重新唤起
    await setComposerText(textarea, '@外')
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(true)
    await textarea.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(false)
    await setComposerText(textarea, '@外网')
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(true)
    wrapper.unmount()
  })

  it('does not open the slash menu for a mid-sentence path', async () => {
    const wrapper = mountDrawer()
    const textarea = wrapper.find('textarea.global-ai-textarea')

    await setComposerText(textarea, '打开 /etc/nginx 看看')
    expect(wrapper.find('.global-ai-trigger-menu').exists()).toBe(false)
    wrapper.unmount()
  })
})
