import type { ComputedRef, Ref } from 'vue'
import type { FileNode } from '@/stores/files'

interface UseEditorSaveCommandOptions {
  currentFile: ComputedRef<FileNode | null>
  editorContent: Ref<string>
  saveCurrentFile: (content?: string) => Promise<boolean | void>
  markEditorActivity: (fileId?: string | null) => void
}

export const useEditorSaveCommand = ({
  currentFile,
  editorContent,
  saveCurrentFile,
  markEditorActivity,
}: UseEditorSaveCommandOptions) => {
  const saveCurrentFileFromShortcut = async () => {
    if (currentFile.value) {
      markEditorActivity(currentFile.value.id)
    }
    await saveCurrentFile(editorContent.value)
  }

  return {
    saveCurrentFileFromShortcut,
  }
}
