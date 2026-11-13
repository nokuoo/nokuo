import { onScopeDispose, ref, watch, type ComputedRef, type Ref } from 'vue'
import type { FileNode, useFilesStore } from '@/stores/files'
import { criticalOperationService } from '@/services/critical-operation-service'
import { useSyncStore } from '@/stores/sync'

const EDITOR_LOCAL_AUTOSAVE_IDLE_MS = 3000

interface UseEditorAutoSaveOptions {
  currentFile: ComputedRef<FileNode | null>
  editorContent: Ref<string>
  hasUnsavedChanges: Ref<boolean>
  filesStore: ReturnType<typeof useFilesStore>
}

export const useEditorAutoSave = ({
  currentFile,
  editorContent,
  hasUnsavedChanges,
  filesStore
}: UseEditorAutoSaveOptions) => {
  const isSaving = ref(false)
  const syncStore = useSyncStore()

  let autoSaveTimer: ReturnType<typeof setTimeout> | undefined
  let savingStateTimer: ReturnType<typeof setTimeout> | undefined

  const clearAutoSaveTimer = () => {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer)
      autoSaveTimer = undefined
    }
  }

  const clearSavingStateTimer = () => {
    if (savingStateTimer) {
      clearTimeout(savingStateTimer)
      savingStateTimer = undefined
    }
  }

  const saveCurrentFile = async (content: string = editorContent.value): Promise<boolean> => {
    if (!currentFile.value) return false

    if (criticalOperationService.isActive.value) {
      hasUnsavedChanges.value = true
      clearAutoSaveTimer()
      autoSaveTimer = setTimeout(() => {
        void saveCurrentFile(content)
      }, EDITOR_LOCAL_AUTOSAVE_IDLE_MS)
      return false
    }

    if (content === currentFile.value.content) {
      hasUnsavedChanges.value = editorContent.value !== content
      clearAutoSaveTimer()
      return false
    }

    if (syncStore.isFileLocked(currentFile.value.id)) {
      hasUnsavedChanges.value = true
      return false
    }

    await filesStore.updateFileContent(currentFile.value.id, content)
    hasUnsavedChanges.value = editorContent.value !== content

    isSaving.value = true
    clearSavingStateTimer()
    savingStateTimer = setTimeout(() => {
      isSaving.value = false
    }, 500)
    return true
  }

  const queueAutoSave = (content: string) => {
    if (!currentFile.value) return

    syncStore.markEditorActivity(currentFile.value.id)
    hasUnsavedChanges.value = content !== currentFile.value.content
    clearAutoSaveTimer()
    autoSaveTimer = setTimeout(() => {
      void saveCurrentFile(content)
    }, EDITOR_LOCAL_AUTOSAVE_IDLE_MS)
  }

  const handleEditorUpdate = (content: string) => {
    if (content === editorContent.value) return

    editorContent.value = content
    queueAutoSave(content)
  }

  watch(() => currentFile.value?.id, () => {
    clearAutoSaveTimer()
    clearSavingStateTimer()
    isSaving.value = false
  })

  onScopeDispose(() => {
    clearAutoSaveTimer()
    clearSavingStateTimer()
  })

  return {
    isSaving,
    saveCurrentFile,
    handleEditorUpdate,
    clearAutoSaveTimer,
  }
}
