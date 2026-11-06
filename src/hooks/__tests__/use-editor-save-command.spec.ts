import { computed, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useEditorSaveCommand } from '../use-editor-save-command'
import type { FileNode } from '@/stores/files'

const currentFile: FileNode = {
  id: 'doc-1',
  name: 'Doc.md',
  type: 'file',
  path: 'Doc.md',
  content: 'old',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
}

describe('useEditorSaveCommand', () => {
  it('treats save shortcut as a local save without forcing cloud sync', async () => {
    const saveCurrentFile = vi.fn(async () => true)
    const markEditorActivity = vi.fn()
    const forceCloudSync = vi.fn(async () => {})

    const { saveCurrentFileFromShortcut } = useEditorSaveCommand({
      currentFile: computed(() => currentFile),
      editorContent: ref('new local content'),
      saveCurrentFile,
      markEditorActivity,
    })

    await saveCurrentFileFromShortcut()

    expect(markEditorActivity).toHaveBeenCalledWith('doc-1')
    expect(saveCurrentFile).toHaveBeenCalledWith('new local content')
    expect(forceCloudSync).not.toHaveBeenCalled()
  })
})
