import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useEditorMock = vi.fn()
const useVaultStoreMock = vi.fn()

vi.mock('@tiptap/vue-3', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiptap/vue-3')>()
  const NodeViewWrapper = defineComponent({
    name: 'NodeViewWrapper',
    setup(_, { slots }) {
      return () => h('div', slots.default?.())
    },
  })

  const EditorContent = defineComponent({
    name: 'EditorContent',
    setup(_, { slots }) {
      return () => h('div', slots.default?.())
    },
  })

  return {
    ...actual,
    useEditor: useEditorMock,
    NodeViewWrapper,
    EditorContent,
  }
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('@/stores/vault', () => ({
  useVaultStore: useVaultStoreMock,
}))

vi.mock('@/extensions/SlashCommand', () => ({
  SlashCommand: {},
}))

vi.mock('@/components/features/settings/PasswordPrompt.vue', () => ({
  default: defineComponent({
    name: 'PasswordPrompt',
    setup() {
      return () => null
    },
  }),
}))

vi.mock('@/components/editor/ui/EditorBubbleMenu.vue', () => ({
  default: defineComponent({
    name: 'EditorBubbleMenu',
    setup() {
      return () => null
    },
  }),
}))

describe('SecretBlock', () => {
  beforeEach(() => {
    useEditorMock.mockReset()
    useVaultStoreMock.mockReset()
    useVaultStoreMock.mockReturnValue({
      state: {
        isUnlocked: false,
        currentDocId: 'doc-1',
      },
      isSessionActive: vi.fn(() => false),
      verifyPassword: vi.fn(),
      getBlockKey: vi.fn(),
    })
  })

  it('destroys the nested editor when unmounted', async () => {
    const destroy = vi.fn()
    useEditorMock.mockReturnValue(ref({
      commands: {
        setContent: vi.fn(),
      },
      getText: vi.fn(() => ''),
      destroy,
    }))

    const { default: SecretBlock } = await import('../SecretBlock.vue')
    const wrapper = mount(SecretBlock, {
      props: {
        node: {
          attrs: {
            id: 'secret-1',
          },
        },
        updateAttributes: vi.fn(),
        selected: false,
        extension: {},
        editor: {},
        getPos: vi.fn(),
        decorations: [],
        innerDecorations: {},
        deleteNode: vi.fn(),
      } as any,
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    })

    await nextTick()
    wrapper.unmount()

    expect(destroy).toHaveBeenCalledTimes(1)
  })
})
