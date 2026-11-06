import { t } from '@/i18n'
import { computed, watch, type ComputedRef, type Ref } from 'vue'
import type { FileNode, useFilesStore } from '@/stores/files'
import type { useSyncStore } from '@/stores/sync'
import type { useVaultStore } from '@/stores/vault'

type ConflictChoice = 'local' | 'remote' | 'save-copy'

interface UseEditorConflictOptions {
  currentFile: ComputedRef<FileNode | null>
  filesStore: ReturnType<typeof useFilesStore>
  syncStore: ReturnType<typeof useSyncStore>
  vaultStore: ReturnType<typeof useVaultStore>
  isSaving: Ref<boolean>
  hasUnsavedChanges: Ref<boolean>
  setEditorContent: (content: string) => void
  setHasUnsavedChanges: (value: boolean) => void
}

export const useEditorConflict = ({
  currentFile,
  filesStore,
  syncStore,
  vaultStore,
  isSaving,
  hasUnsavedChanges,
  setEditorContent,
  setHasUnsavedChanges,
}: UseEditorConflictOptions) => {
  const currentConflict = computed(() => {
    if (!currentFile.value) return null
    return syncStore.conflicts.get(currentFile.value.id)
  })

  const currentRemoteConflict = computed(() => {
    if (!currentFile.value) return null
    return vaultStore.remoteSyncConflicts[currentFile.value.id] || null
  })

  const activeConflict = computed(() => {
    if (currentConflict.value) return currentConflict.value
    if (!currentRemoteConflict.value) return null

    return {
      fileId: currentRemoteConflict.value.docId,
      filePath: currentFile.value?.name || currentRemoteConflict.value.relativePath,
      localContent: currentRemoteConflict.value.localContent || '',
      remoteContent: currentRemoteConflict.value.remoteContent || '',
      timestamp: currentRemoteConflict.value.detectedAt,
    }
  })

  const handleResolveConflict = async (choice: ConflictChoice) => {
    if (!currentFile.value) return

    if (currentConflict.value) {
      if (choice === 'save-copy') {
        await syncStore.saveConflictCopy(currentFile.value.id)
      } else {
        await syncStore.resolveConflict(currentFile.value.id, choice)
      }
    } else if (currentRemoteConflict.value) {
      if (choice === 'save-copy') {
        const baseName = currentFile.value.name.replace(/\.md$/i, '')
        const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
        const copyName = `${baseName} (conflict ${timestamp}).md`

        const copyFile = await filesStore.createFile(copyName, currentFile.value.parentId)

        const remoteContent = currentRemoteConflict.value.remoteContent || ''

        await filesStore.updateFileContent(copyFile.id, remoteContent)
        await vaultStore.resolveRemoteSyncConflict(currentFile.value.id, 'local')
      } else {
        await vaultStore.resolveRemoteSyncConflict(currentFile.value.id, choice)

        const refreshedFile = filesStore.getNodeById(currentFile.value.id)
        if (choice === 'remote') {
          if (refreshedFile) {
            const content = await filesStore.loadContent(currentFile.value.id)
            refreshedFile.content = content || ''
            setEditorContent(refreshedFile.content)
            await filesStore.setCurrentFile(refreshedFile)
          } else {
            setEditorContent('')
            await filesStore.setCurrentFile(null)
          }
        }
        setHasUnsavedChanges(false)
      }
    }

    if (choice === 'remote') {
      const file = filesStore.getNodeById(currentFile.value.id)
      if (file && file.content !== undefined) {
        setEditorContent(file.content)
        setHasUnsavedChanges(false)
      }
    }
  }

  watch(currentConflict, (conflict) => {
    if (conflict && !hasUnsavedChanges.value) {
      console.log('[Editor] Auto-resolving conflict (clean state)')
      void handleResolveConflict('remote')
    }
  })

  const syncStatus = computed<'synced' | 'syncing' | 'error'>(() => {
    if (isSaving.value) return 'syncing'
    if (syncStore.isSyncing) return 'syncing'
    if (syncStore.syncError) return 'error'
    return 'synced'
  })

  const syncStatusText = computed(() => {
    if (isSaving.value) return t('editor.sync.saving')
    if (syncStore.isSyncing) return t('editor.sync.syncing')
    if (syncStore.syncError) return t('editor.sync.failedWithReason', { reason: syncStore.syncError })
    if (syncStore.isCurrentEditorRemoteSyncDeferred) return t('editor.sync.saved')
    return t('editor.sync.synced')
  })

  const remoteSyncState = computed(() => {
    if (!currentFile.value) return 'idle'
    const entry = vaultStore.getDocRemoteSyncStatus(currentFile.value.id)
    if (entry?.state === 'pending' && syncStore.isCurrentEditorRemoteSyncDeferred) {
      return 'idle'
    }
    return entry?.state || 'idle'
  })

  const remoteSyncError = computed(() => {
    if (!currentFile.value) return undefined
    const entry = vaultStore.getDocRemoteSyncStatus(currentFile.value.id)
    return entry?.lastError
  })

  const remoteConflictCount = computed(() => {
    return Object.keys(vaultStore.remoteSyncConflicts).length
  })

  const remoteConflictTooltip = computed(() => {
    const conflicts = Object.values(vaultStore.remoteSyncConflicts)
    if (conflicts.length === 0) return ''
    return conflicts.map(c => t('editor.sync.remoteConflictTooltip', {
      path: c.relativePath,
      remoteRevision: c.remoteRevision,
      localRevision: c.localRevision,
    })).join('\n')
  })

  return {
    activeConflict,
    handleResolveConflict,
    syncStatus,
    syncStatusText,
    remoteSyncState,
    remoteSyncError,
    remoteConflictCount,
    remoteConflictTooltip,
  }
}
