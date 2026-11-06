import { useEventListener } from '@/hooks/use-event-listener'
import type { ComputedRef, Ref } from 'vue'
import type { FileNode } from '@/stores/files'

interface UseEditorShortcutsOptions {
  currentFile: ComputedRef<FileNode | null>
  editorContent: Ref<string>
  hasUnsavedChanges: Ref<boolean>
  saveCurrentFile: (content?: string) => Promise<boolean | void>
  saveCurrentFileFromShortcut?: () => Promise<void>
  createNewFile: () => void
  openSearch: () => void
}

export const useEditorShortcuts = ({
  currentFile,
  editorContent,
  hasUnsavedChanges,
  saveCurrentFile,
  saveCurrentFileFromShortcut,
  createNewFile,
  openSearch,
}: UseEditorShortcutsOptions) => {
  const isEditableTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false
    return Boolean(
      target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]')
    )
  }

  const handleGlobalKeydown = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target)) return

    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'f') {
      event.preventDefault()
      openSearch()
    }
  }

  const handleEditorKeydown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 's') {
      event.preventDefault()
      if (currentFile.value) {
        void (saveCurrentFileFromShortcut ? saveCurrentFileFromShortcut() : saveCurrentFile(editorContent.value))
      }
      return
    }

    if (isEditableTarget(event.target)) return

    if ((event.ctrlKey || event.metaKey) && event.key === 'n') {
      event.preventDefault()
      createNewFile()
    }
  }

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (hasUnsavedChanges.value) {
      event.preventDefault()
      event.returnValue = '您有未保存的更改，确定要离开吗？'
    }
  }

  useEventListener('keydown', handleGlobalKeydown, document)
  useEventListener('keydown', handleEditorKeydown, document)
  useEventListener('beforeunload', handleBeforeUnload, window)
}
