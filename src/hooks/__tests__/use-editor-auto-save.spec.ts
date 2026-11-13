import { computed, effectScope, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditorAutoSave } from '../use-editor-auto-save'
import type { FileNode } from '@/stores/files'

const syncStoreMock = vi.hoisted(() => ({
  markEditorActivity: vi.fn(),
  isFileLocked: vi.fn(() => false),
}))

vi.mock('@/stores/sync', () => ({
  useSyncStore: () => syncStoreMock,
}))

const createFile = (): FileNode => ({
  id: 'doc-1',
  name: 'Doc.md',
  type: 'file',
  path: 'Doc.md',
  content: 'old',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
})

describe('useEditorAutoSave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    syncStoreMock.markEditorActivity.mockClear()
    syncStoreMock.isFileLocked.mockReset().mockReturnValue(false)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('marks editor activity before queuing autosave', () => {
    const currentFile = ref<FileNode | null>(createFile())
    const filesStore = {
      updateFileContent: vi.fn(async () => {}),
    }
    const scope = effectScope()

    scope.run(() => {
      const { handleEditorUpdate } = useEditorAutoSave({
        currentFile: computed(() => currentFile.value),
        editorContent: ref('old'),
        hasUnsavedChanges: ref(false),
        filesStore: filesStore as any,
      })

      handleEditorUpdate('new')
    })
    scope.stop()

    expect(syncStoreMock.markEditorActivity).toHaveBeenCalledWith('doc-1')
  })

  it('waits for a longer idle window before writing editor autosaves', async () => {
    const currentFile = ref<FileNode | null>(createFile())
    const filesStore = {
      updateFileContent: vi.fn(async () => {}),
    }
    const scope = effectScope()

    scope.run(() => {
      const { handleEditorUpdate } = useEditorAutoSave({
        currentFile: computed(() => currentFile.value),
        editorContent: ref('old'),
        hasUnsavedChanges: ref(false),
        filesStore: filesStore as any,
      })

      handleEditorUpdate('new')
    })

    await vi.advanceTimersByTimeAsync(1500)
    expect(filesStore.updateFileContent).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1500)
    expect(filesStore.updateFileContent).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('does not write the file again when saved content is unchanged', async () => {
    const currentFile = ref<FileNode | null>(createFile())
    const filesStore = {
      updateFileContent: vi.fn(async () => {}),
    }
    const hasUnsavedChanges = ref(true)
    const scope = effectScope()
    let saveCurrentFile!: (content?: string) => Promise<boolean>

    scope.run(() => {
      ;({ saveCurrentFile } = useEditorAutoSave({
        currentFile: computed(() => currentFile.value),
        editorContent: ref('old'),
        hasUnsavedChanges,
        filesStore: filesStore as any,
      }))
    })

    await expect(saveCurrentFile('old')).resolves.toBe(false)
    expect(filesStore.updateFileContent).not.toHaveBeenCalled()
    expect(hasUnsavedChanges.value).toBe(false)

    scope.stop()
  })

  it('keeps newer edits marked unsaved while an earlier save is finishing', async () => {
    const currentFile = ref<FileNode | null>(createFile())
    const editorContent = ref('old')
    const hasUnsavedChanges = ref(false)
    let finishSave!: () => void
    const filesStore = { updateFileContent: vi.fn(() => new Promise<void>(resolve => { finishSave = resolve })) }
    const scope = effectScope()
    let editor!: ReturnType<typeof useEditorAutoSave>
    scope.run(() => {
      editor = useEditorAutoSave({
        currentFile: computed(() => currentFile.value), editorContent, hasUnsavedChanges, filesStore: filesStore as any,
      })
    })

    editor.handleEditorUpdate('first edit')
    const saving = editor.saveCurrentFile('first edit')
    editor.handleEditorUpdate('newer edit')
    finishSave()
    await saving
    expect(hasUnsavedChanges.value).toBe(true)
    scope.stop()
  })

  it('keeps edits unsaved while a conflict locks the current file', async () => {
    syncStoreMock.isFileLocked.mockReturnValue(true)
    const currentFile = ref<FileNode | null>(createFile())
    const editorContent = ref('old')
    const hasUnsavedChanges = ref(false)
    const filesStore = { updateFileContent: vi.fn(async () => {}) }
    const scope = effectScope()
    let editor!: ReturnType<typeof useEditorAutoSave>
    scope.run(() => {
      editor = useEditorAutoSave({
        currentFile: computed(() => currentFile.value), editorContent, hasUnsavedChanges, filesStore: filesStore as any,
      })
    })
    editor.handleEditorUpdate('unsaved edit')
    await expect(editor.saveCurrentFile()).resolves.toBe(false)
    expect(hasUnsavedChanges.value).toBe(true)
    expect(filesStore.updateFileContent).not.toHaveBeenCalled()
    scope.stop()
  })
})
