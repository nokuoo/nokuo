import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSlashDropdownMenu } from '../use-slash-dropdown-menu'

const locale = ref<'en' | 'zh'>('zh')

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const messages: Record<string, Record<'en' | 'zh', string>> = {
        'editor.slash.continue_writing.title': { en: 'Continue Writing', zh: '继续写作' },
        'editor.slash.continue_writing.subtext': { en: 'Continue writing from the current position', zh: '从当前位置继续写作' },
        'editor.slash.ai_ask_button.title': { en: 'Ask AI', zh: '询问 AI' },
        'editor.slash.ai_ask_button.subtext': { en: 'Ask AI to generate content', zh: '让 AI 生成内容' },
        'editor.slash.heading_1.title': { en: 'Heading 1', zh: '标题 1' },
        'editor.slash.heading_1.subtext': { en: 'Top-level heading', zh: '一级标题' },
        'editor.slash.groups.ai': { en: 'AI', zh: 'AI' },
        'editor.slash.groups.style': { en: 'Style', zh: '样式' },
        'editor.slash.noResults': { en: 'No results', zh: '没有结果' },
        'editor.slash.prompts.continueWriting': {
          en: `Context: ${String(params?.context ?? '')}\n\nContinue writing from where the text above ends. Write only one sentence. Do not repeat the text.`,
          zh: `上下文：${String(params?.context ?? '')}\n\n请从上文结尾继续写作，只写一句话，不要重复原文。`,
        },
        'editor.slash.prompts.startWriting': {
          en: 'Start writing a new paragraph. Write only one sentence.',
          zh: '开始写一个新段落，只写一句话。',
        },
      }
      return messages[key]?.[locale.value] || key
    },
    locale,
  }),
}))

vi.mock('@/lib/tiptap-utils', () => ({
  isExtensionAvailable: vi.fn(() => true),
  isNodeInSchema: vi.fn(() => true),
}))

vi.mock('@/components/editor/extensions/table-v3/lib/table-cell-guards', () => ({
  isSelectionInsideTable: vi.fn(() => false),
}))

vi.mock('@/lib/tiptap-advanced-utils', () => ({
  findSelectionPosition: vi.fn(() => 3),
  hasContentAbove: vi.fn(() => ({ hasContent: true, content: 'previous paragraph' })),
}))

const createEditor = () => {
  const chain = {
    focus: vi.fn(() => chain),
    setNodeSelection: vi.fn(() => chain),
    aiGenerationShow: vi.fn(() => chain),
    aiTextPrompt: vi.fn(() => chain),
    run: vi.fn(() => chain),
    toggleHeading: vi.fn(() => chain),
    setParagraph: vi.fn(() => chain),
    toggleBulletList: vi.fn(() => chain),
    toggleOrderedList: vi.fn(() => chain),
    toggleTaskList: vi.fn(() => chain),
    toggleBlockquote: vi.fn(() => chain),
    toggleNode: vi.fn(() => chain),
    insertContent: vi.fn(() => chain),
    setHorizontalRule: vi.fn(() => chain),
    insertTable: vi.fn(() => chain),
  }

  return {
    chain: () => chain,
    commands: {
      aiGenerationShow: true,
      aiTextPrompt: true,
    },
  }
}

describe('useSlashDropdownMenu', () => {
  afterEach(() => {
    locale.value = 'zh'
    vi.restoreAllMocks()
  })

  it('rebuilds visible labels and prompt text when locale changes', async () => {
    const wrapper = mount(defineComponent({
      setup() {
        const api = useSlashDropdownMenu({ enabledItems: ['continue_writing', 'heading_1'], showGroups: true })
        return { api }
      },
      render: () => null,
    }))

    const api = wrapper.vm.api as ReturnType<typeof useSlashDropdownMenu>
    const zhItems = api.getSlashMenuItems(createEditor())

    expect(zhItems.map((item) => item.title)).toContain('继续写作')
    expect(zhItems.map((item) => item.group)).toContain('样式')
    expect(zhItems.find((item) => item.title === '继续写作')?.subtext).toBe('从当前位置继续写作')

    locale.value = 'en'
    await nextTick()

    const enItems = api.getSlashMenuItems(createEditor())
    expect(enItems.map((item) => item.title)).toContain('Continue Writing')
    expect(enItems.map((item) => item.group)).toContain('Style')
    expect(enItems.find((item) => item.title === 'Continue Writing')?.subtext).toBe('Continue writing from the current position')

    const editor = createEditor()
    const chain = editor.chain()
    const continueWriting = enItems.find((item) => item.title === 'Continue Writing')
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 0
    })
    continueWriting?.onSelect({ editor })
    expect(chain.aiTextPrompt).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Context: previous paragraph'),
    }))
    rafSpy.mockRestore()

    wrapper.unmount()
  })
})
