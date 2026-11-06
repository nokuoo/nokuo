import { computed, nextTick, ref, watch, type ComputedRef } from 'vue'
import type { FileNode } from '@/stores/files'
import type { useFilesStore } from '@/stores/files'
import type { useVaultStore } from '@/stores/vault'

interface UseEditorSessionOptions {
  currentFile: ComputedRef<FileNode | null>
  filesStore: ReturnType<typeof useFilesStore>
  vaultStore: ReturnType<typeof useVaultStore>
  vaultLocked: ComputedRef<boolean>
}

export const useEditorSession = ({
  currentFile,
  filesStore,
  vaultStore,
  vaultLocked
}: UseEditorSessionOptions) => {
  const editorContent = ref('')
  const fileTitle = ref('')
  const hasUnsavedChanges = ref(false)
  const titleRef = ref<HTMLElement | null>(null)
  const isComposing = ref(false)

  const setTitleElementText = () => {
    if (titleRef.value) {
      titleRef.value.textContent = fileTitle.value
    }
  }

  const updateTitleFromCurrentFile = () => {
    if (currentFile.value) {
      fileTitle.value = currentFile.value.name.replace(/\.md$/i, '')
    } else {
      fileTitle.value = ''
    }
    nextTick(() => setTitleElementText())
  }

  const refreshEditorContent = () => {
    editorContent.value = currentFile.value?.content || ''
  }

  const setEditorContent = (content: string) => {
    editorContent.value = content
  }

  const setHasUnsavedChanges = (value: boolean) => {
    hasUnsavedChanges.value = value
  }

  const resetEditorState = () => {
    editorContent.value = ''
    hasUnsavedChanges.value = false
  }

  const handleTitleInput = (event: Event) => {
    if (isComposing.value) return
    const target = event.target as HTMLElement
    fileTitle.value = target.textContent || ''
  }

  const handleCompositionStart = () => {
    isComposing.value = true
  }

  const handleCompositionEnd = (event: Event) => {
    isComposing.value = false
    const target = event.target as HTMLElement
    fileTitle.value = target.textContent || ''
  }

  const handleTitleBlur = () => {
    isComposing.value = false
    if (!currentFile.value) return

    const newName = fileTitle.value.trim()
    const currentName = currentFile.value.name.replace(/\.md$/i, '')

    if (newName && newName !== currentName) {
      filesStore.renameNode(currentFile.value.id, `${newName}.md`)
    }
  }

  const fileStats = computed(() => {
    if (!editorContent.value) return ''

    const lines = editorContent.value.split('\n').length
    const words = editorContent.value.trim().split(/\s+/).filter(w => w.length > 0).length
    const chars = editorContent.value.length

    return `${lines} 行, ${words} 词, ${chars} 字符`
  })

  watch(() => currentFile.value?.name, () => {
    updateTitleFromCurrentFile()
  })

  watch(titleRef, () => {
    nextTick(() => setTitleElementText())
  })

  watch(() => currentFile.value?.id, async () => {
    const newFile = currentFile.value
    updateTitleFromCurrentFile()

    if (newFile) {
      vaultStore.setCurrentDocId(newFile.id)
      await filesStore.setCurrentFile(newFile)
      editorContent.value = newFile.content || ''
      hasUnsavedChanges.value = false
    } else {
      vaultStore.setCurrentDocId(null)
      resetEditorState()
    }
  }, { immediate: true })

  watch(() => vaultStore.state.isUnlocked, async (unlocked) => {
    if (unlocked) {
      await filesStore.loadFromStorage()
      await filesStore.initSampleData()
    } else if (vaultLocked.value) {
      await filesStore.setCurrentFile(null)
      resetEditorState()
    }
  }, { immediate: true })

  return {
    editorContent,
    fileTitle,
    hasUnsavedChanges,
    titleRef,
    fileStats,
    refreshEditorContent,
    setEditorContent,
    setHasUnsavedChanges,
    handleTitleInput,
    handleCompositionStart,
    handleCompositionEnd,
    handleTitleBlur,
  }
}
