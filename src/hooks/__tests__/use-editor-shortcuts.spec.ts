import { computed, effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditorShortcuts } from '../use-editor-shortcuts'
import type { FileNode } from '@/stores/files'

const createKeyboardEvent = (target: HTMLElement, options: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...options,
  })
  Object.defineProperty(event, 'target', {
    configurable: true,
    value: target,
  })
  return event
}

describe('useEditorShortcuts', () => {
  let scope: ReturnType<typeof effectScope>

  beforeEach(() => {
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
  })

  it('saves from inside an editable editor target', async () => {
    const saveCurrentFile = vi.fn(async () => {})
    const currentFile = ref<FileNode | null>({
      id: 'doc-1',
      name: 'Doc.md',
      type: 'file',
      path: 'Doc.md',
      createdAt: new Date('2026-06-12T00:00:00.000Z'),
      updatedAt: new Date('2026-06-12T00:00:00.000Z'),
    })
    const editorContent = ref('content')
    const hasUnsavedChanges = ref(true)

    scope.run(() => {
      useEditorShortcuts({
        currentFile: computed(() => currentFile.value),
        editorContent,
        hasUnsavedChanges,
        saveCurrentFile,
        createNewFile: vi.fn(),
        openSearch: vi.fn(),
      })
    })
    await nextTick()

    const editorTarget = document.createElement('div')
    editorTarget.setAttribute('contenteditable', 'true')
    document.body.appendChild(editorTarget)
    const event = createKeyboardEvent(editorTarget, { key: 's', ctrlKey: true })

    document.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(saveCurrentFile).toHaveBeenCalledWith('content')

    editorTarget.remove()
  })

  it('uses the dedicated save command for save shortcuts when provided', async () => {
    const saveCurrentFile = vi.fn(async () => {})
    const saveCurrentFileFromShortcut = vi.fn(async () => {})
    const currentFile = ref<FileNode | null>({
      id: 'doc-1',
      name: 'Doc.md',
      type: 'file',
      path: 'Doc.md',
      createdAt: new Date('2026-06-12T00:00:00.000Z'),
      updatedAt: new Date('2026-06-12T00:00:00.000Z'),
    })

    scope.run(() => {
      useEditorShortcuts({
        currentFile: computed(() => currentFile.value),
        editorContent: ref('content'),
        hasUnsavedChanges: ref(true),
        saveCurrentFile,
        saveCurrentFileFromShortcut,
        createNewFile: vi.fn(),
        openSearch: vi.fn(),
      })
    })
    await nextTick()

    const editorTarget = document.createElement('div')
    editorTarget.setAttribute('contenteditable', 'true')
    document.body.appendChild(editorTarget)
    document.dispatchEvent(createKeyboardEvent(editorTarget, { key: 's', metaKey: true }))

    expect(saveCurrentFileFromShortcut).toHaveBeenCalledTimes(1)
    expect(saveCurrentFile).not.toHaveBeenCalled()

    editorTarget.remove()
  })
})
