import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useEditorMock = vi.fn()

vi.mock('@tiptap/vue-3', () => ({
  useEditor: useEditorMock,
}))

vi.mock('@/extensions', () => ({
  getExtensions: vi.fn(() => []),
}))

vi.mock('@/stores/vault', () => ({
  useVaultStore: vi.fn(() => ({
    refreshVaultConfig: vi.fn(),
  })),
}))

describe('useEditorRuntime', () => {
  beforeEach(() => {
    useEditorMock.mockReset()
    useEditorMock.mockReturnValue(ref({ id: 'internal-editor' }))
  })

  it('does not create an internal editor when an external editor is provided', async () => {
    const { useEditorRuntime } = await import('../use-editor-runtime')
    const externalEditor = { id: 'external-editor' } as any

    const { editor } = useEditorRuntime({
      modelValue: computed(() => undefined),
      editable: computed(() => true),
      placeholder: computed(() => undefined),
      externalEditor: computed(() => externalEditor),
      handlePaste: vi.fn(),
      handleDrop: vi.fn(),
      onTocUpdate: vi.fn(),
      scrollContainerRef: ref(null),
      bindAiMenuListener: vi.fn(() => vi.fn()),
      onContentUpdate: vi.fn(),
    })

    expect(useEditorMock).not.toHaveBeenCalled()
    expect(editor.value).toBe(externalEditor)
  })
})
