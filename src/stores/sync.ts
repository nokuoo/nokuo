import { defineStore } from 'pinia'
import { computed, ref, reactive, watch } from 'vue'
import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import { createLogger } from '@/services/logger-service'
import { useFilesStore } from './files'
import { useVaultStore } from './vault'
import { useDevWorkspaceStore } from './devWorkspace'
import { useSettingsStore } from './settings'
import { criticalOperationService } from '@/services/critical-operation-service'

const logger = createLogger('SyncStore')
const EDITOR_REMOTE_SYNC_IDLE_MS = 15000
const SYNC_CONFIG_STORAGE_KEY = 'nokuo-sync-config'
const LEGACY_SYNC_CONFIG_STORAGE_KEY = 'melon-sync-config'

const LOCAL_WRITE_ACTIONS = new Set([
  'createFile',
  'createFolder',
  'deleteNode',
  'permanentlyDeleteNode',
  'moveToTrash',
  'restoreNode',
  'emptyTrash',
  'renameNode',
  'updateFileContent',
  'moveNode',
  'copyNode',
  'importFolder',
  'importFolderByPath',
  'saveToStorage',
  'initSampleData',
  'toggleFavorite',
])

export interface ConflictData {
  fileId: string
  filePath: string
  localContent: string
  remoteContent: string
  timestamp: number
}

interface SyncAllOptions {
  reason?: string
  minimumFeedbackMs?: number
}

export const useSyncStore = defineStore('sync', () => {
  const filesStore = useFilesStore()
  const vaultStore = useVaultStore()
  const devWorkspaceStore = useDevWorkspaceStore()
  let isInitialized = false
  let stopFilesAction: (() => void) | null = null
  let focusListenerAttached = false
  
  const config = reactive({
    enabled: true,
    autoSync: true
  })
  
  // Load config
  const savedConfig = browserStorage.getJsonWithFallback<Partial<typeof config>>(SYNC_CONFIG_STORAGE_KEY, LEGACY_SYNC_CONFIG_STORAGE_KEY)
  if (savedConfig) {
    config.enabled = savedConfig.enabled ?? true
    config.autoSync = savedConfig.autoSync ?? true
  }
  
  // Watch config to save
  watch(config, (newVal) => {
    browserStorage.setJson(SYNC_CONFIG_STORAGE_KEY, newVal)
  }, { deep: true })

  const lastLocalSaveTime = ref(0)
  const isSyncing = ref(false)
  const showSuccess = ref(false)
  const syncError = ref<string | null>(null)
  
  // Map<fileId, ConflictData>
  const conflicts = reactive(new Map<string, ConflictData>())
  let lastForegroundPullAt = 0
  const editorActivity = reactive({
    activeFileId: null as string | null,
    lastActivityAt: 0,
    pendingRemoteSync: false,
  })
  let editorIdleSyncTimer: ReturnType<typeof setTimeout> | null = null
  
  // Track files that are currently being resolved to prevent auto-save
  const lockedFiles = reactive(new Set<string>())
  let currentEditorSaver: (() => Promise<void>) | null = null

  const setLocalSaveTime = () => {
    lastLocalSaveTime.value = Date.now()
  }

  const isFileLocked = (id: string) => {
    return lockedFiles.has(id)
  }

  const getS3SyncEnabled = () => {
    const settingsStore = useSettingsStore()
    return !!vaultStore.state.vaultConfig && settingsStore.s3Config.enabled && settingsStore.s3Config.syncEnabled
  }

  const setConflict = (fileId: string, filePath: string, localContent: string, remoteContent: string) => {
    lockedFiles.add(fileId)
    conflicts.set(fileId, {
      fileId,
      filePath,
      localContent,
      remoteContent,
      timestamp: Date.now()
    })
  }

  const refreshVaultFiles = async () => {
    const currentFileId = filesStore.currentFile?.id || null
    await filesStore.refreshFiles()

    if (!currentFileId) return

    const refreshedNode = filesStore.getNodeById(currentFileId) || null
    await filesStore.setCurrentFile(refreshedNode)
  }

  const refreshLocalVaultFromDisk = async () => {
    if (!vaultStore.state.isUnlocked) return
    await vaultStore.loadManifest()
    await refreshVaultFiles()
    // 等待工作台初始化完成，避免解锁时旧磁盘内容与云端拉取并发覆盖内存状态。
    await devWorkspaceStore.init()
  }

  const registerCurrentEditorSaver = (saver: (() => Promise<void>) | null) => {
    currentEditorSaver = saver
    return () => {
      if (currentEditorSaver === saver) {
        currentEditorSaver = null
      }
    }
  }

  const saveCurrentEditorBeforeSync = async () => {
    if (currentEditorSaver) {
      await currentEditorSaver()
    }
  }

  const clearEditorIdleSyncTimer = () => {
    if (editorIdleSyncTimer) {
      clearTimeout(editorIdleSyncTimer)
      editorIdleSyncTimer = null
    }
  }

  const isCurrentEditorRecentlyActive = () => {
    const currentFileId = filesStore.currentFile?.id
    if (!currentFileId || editorActivity.activeFileId !== currentFileId) return false
    return Date.now() - editorActivity.lastActivityAt < EDITOR_REMOTE_SYNC_IDLE_MS
  }

  const shouldDeferEditorRemoteSync = (reason: string) => {
    if (reason === 'manual' || reason === 'current-file' || reason === 'editor-idle') return false
    return isCurrentEditorRecentlyActive()
  }

  const isCurrentEditorRemoteSyncDeferred = computed(() => {
    return Boolean(
      editorActivity.pendingRemoteSync &&
      filesStore.currentFile?.id &&
      editorActivity.activeFileId === filesStore.currentFile.id
    )
  })

  const runDeferredEditorSync = () => {
    clearEditorIdleSyncTimer()
    editorIdleSyncTimer = setTimeout(() => {
      editorIdleSyncTimer = null
      editorActivity.pendingRemoteSync = false
      void syncAfterSavingCurrentEditor('editor-idle', { force: true }).catch((error: any) => {
        logger.warn('Idle editor sync failed', error)
      })
    }, EDITOR_REMOTE_SYNC_IDLE_MS)
  }

  const deferEditorRemoteSync = () => {
    editorActivity.pendingRemoteSync = true
    vaultStore.deferRemoteFlush?.(EDITOR_REMOTE_SYNC_IDLE_MS)
    runDeferredEditorSync()
  }

  const handleVaultFileChanged = async (_event: any, payload: any) => {
    const type = payload?.type ?? payload?.eventType
    const path = typeof payload?.path === 'string' ? payload.path.replace(/\\/g, '/') : ''
    if (!config.enabled) return

    if (path && vaultStore.wasRecentlyWrittenLocally(path)) {
      return
    }

    // Ignore if we just saved locally (< 2s)
    // This helps avoid self-triggering on write
    if (Date.now() - lastLocalSaveTime.value < 2000) {
      return
    }

    logger.info(`Detected external change: ${type} ${path}`)
    await handleFileChange(type, path)
  }

  const handleWindowFocus = () => {
    if (!config.enabled || !config.autoSync || !getS3SyncEnabled() || !vaultStore.state.isUnlocked) return
    if (Date.now() - lastForegroundPullAt < 60_000) return
    lastForegroundPullAt = Date.now()
    void syncAfterSavingCurrentEditor('focus').catch((error: any) => {
      logger.warn('Foreground pull failed', error)
    })
  }

  const dispose = () => {
    clearEditorIdleSyncTimer()
    editorActivity.pendingRemoteSync = false

    if (stopFilesAction) {
      stopFilesAction()
      stopFilesAction = null
    }

    if (host.runtime.hasNativeHost) {
      host.events.offVaultFileChanged()
    }

    if (focusListenerAttached && typeof window !== 'undefined') {
      window.removeEventListener('focus', handleWindowFocus)
      focusListenerAttached = false
    }

    isInitialized = false
  }

  const markEditorActivity = (fileId?: string | null) => {
    const activeFileId = fileId || filesStore.currentFile?.id || null
    if (!activeFileId) return
    editorActivity.activeFileId = activeFileId
    editorActivity.lastActivityAt = Date.now()
    deferEditorRemoteSync()
  }

  const syncAfterSavingCurrentEditor = async (reason = 'manual', options: { force?: boolean } = {}) => {
    if (isSyncing.value || criticalOperationService.isActive.value) return
    if (!options.force && shouldDeferEditorRemoteSync(reason)) {
      deferEditorRemoteSync()
      return
    }
    isSyncing.value = true
    syncError.value = null

    try {
      await saveCurrentEditorBeforeSync()
      if (getS3SyncEnabled()) {
        await vaultStore.syncNow(reason)
      } else {
        await vaultStore.loadManifest()
      }
      await refreshVaultFiles()
      await devWorkspaceStore.reloadFromDisk()
    } catch (e: any) {
      logger.error('Sync after saving current editor failed', e)
      syncError.value = e.message || 'Sync failed'
      throw e
    } finally {
      isSyncing.value = false
    }
  }

  const init = () => {
    if (!host.runtime.hasNativeHost || isInitialized) return
    isInitialized = true

    // Setup listener for file changes
    host.events.onVaultFileChanged(handleVaultFileChanged)

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleWindowFocus)
      focusListenerAttached = true
    }
    
    // Listen to local saves to update timestamp
    stopFilesAction = filesStore.$onAction(({ name, after }) => {
      if (LOCAL_WRITE_ACTIONS.has(name)) {
        setLocalSaveTime()
        after(() => {
          setLocalSaveTime()
        })
      }
    })
  }

  const handleFileChange = async (type: string, relativePath: string) => {
    const normalizedPath = relativePath.replace(/\\/g, '/')
    // 1. Handle Manifest Change (File List Update)
    if (normalizedPath === 'manifest.enc') {
       logger.info('Manifest changed, pulling remote changes')
       try {
         if (getS3SyncEnabled()) {
           await syncAfterSavingCurrentEditor('watcher')
         } else {
           await vaultStore.loadManifest()
           await refreshVaultFiles()
         }
       } catch (e) {
         logger.error('Failed to reload manifest', e)
       }
       return
    }

    // 2. Handle Document Change (Content Update)
    const docMatch = normalizedPath.match(/^docs\/d_(.+)\.enc$/)
    if (docMatch) {
        const fileId = docMatch[1]
        const node = filesStore.getNodeById(fileId)
        
        if (!node) return 

        if (type === 'unlink') {
            return
        }

        if (type === 'change') {
            // Check if it's the current file being edited
            if (filesStore.currentFile?.id === fileId) {
                if (isCurrentEditorRecentlyActive()) {
                  deferEditorRemoteSync()
                  return
                }
                await handleCurrentFileConflict(node)
            } else {
                // Background update
                if (node.content !== undefined) {
                    logger.info('Background file updated, reloading content')
                    try {
                        const content = await vaultStore.readDocumentContent(fileId)
                        node.content = content
                        node.updatedAt = new Date()
                    } catch (e) {
                        logger.error('Failed to read background update', e)
                    }
                }
            }
        }
        return
    }
  }

  const handleCurrentFileConflict = async (node: any, force = false) => {
    if (!config.autoSync && !force) return

    try {
        const remoteContent = await vaultStore.readDocumentContent(node.id)
        const localContent = node.content || ''
    
        if (remoteContent === localContent) {
          logger.info('Content is identical, ignoring')
          return
        }
    
        // Conflict detected!
        logger.warn(`Conflict detected for: ${node.name}`)
        
        setConflict(node.id, node.name, localContent, remoteContent)
    } catch (e) {
        logger.error('Failed to handle conflict', e)
    }
  }

  const resolveConflict = async (fileId: string, choice: 'local' | 'remote' | 'manual', manualContent?: string) => {
    const conflict = conflicts.get(fileId)
    if (!conflict) return

    const node = filesStore.getNodeById(fileId)
    if (!node) return

    // Unlock first so we can update if needed
    lockedFiles.delete(fileId)
    conflicts.delete(fileId)

    try {
      if (choice === 'remote') {
         // Use remote content - Update memory only, as disk is already correct
         node.content = conflict.remoteContent
         node.updatedAt = new Date()
         if (filesStore.currentFile?.id === fileId) {
          await filesStore.setCurrentFile(node)
         }
         // We might want to notify filesStore to refresh/trigger watchers
         // But node.content is reactive, so it should be fine.
      } else if (choice === 'local') {
         // Overwrite remote with local - Force save to disk
         await filesStore.updateFileContent(fileId, conflict.localContent)
      } else if (choice === 'manual' && manualContent !== undefined) {
         // Save manual content
         await filesStore.updateFileContent(fileId, manualContent)
      }
    } catch (e) {
      logger.error('Failed to resolve conflict', e)
      // If failed, maybe restore lock?
    }

    setLocalSaveTime() 
  }
  
  const ignoreConflict = (fileId: string) => {
      resolveConflict(fileId, 'local')
  }

  const saveConflictCopy = async (fileId: string) => {
    const conflict = conflicts.get(fileId)
    if (!conflict) return

    const node = filesStore.getNodeById(fileId)
    if (!node) return

    // Generate a conflict copy filename
    const baseName = node.name.replace(/\.md$/i, '')
    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
    const copyName = `${baseName} (conflict ${timestamp}).md`

    // Create a new file with the remote content, in the same parent
    const copyFile = await filesStore.createFile(copyName, node.parentId)
    await filesStore.updateFileContent(copyFile.id, conflict.remoteContent)

    // Keep local file as-is, just remove the conflict
    lockedFiles.delete(fileId)
    conflicts.delete(fileId)

    setLocalSaveTime()
  }

  const syncAll = async (options: SyncAllOptions = {}) => {
      if (isSyncing.value || criticalOperationService.isActive.value) return
      isSyncing.value = true
      syncError.value = null
      showSuccess.value = false
      
      const startTime = Date.now()
      logger.info('Starting full sync')
      try {
        await saveCurrentEditorBeforeSync()
        const currentFileId = filesStore.currentFile?.id || null
        const currentLocalContent = filesStore.currentFile?.content ?? ''
        let hadUnsavedLocalChanges = false

        if (currentFileId) {
          try {
            const diskContentBeforePull = await vaultStore.readDocumentContent(currentFileId)
            hadUnsavedLocalChanges = currentLocalContent !== diskContentBeforePull
          } catch (e) {
            logger.warn('Failed to read current disk content before full sync', e)
          }
        }

        if (getS3SyncEnabled()) {
          await vaultStore.syncNow(options.reason || 'manual')
          await devWorkspaceStore.reloadFromDisk()
        } else {
          await vaultStore.loadManifest()
        }

        await refreshVaultFiles()

        if (currentFileId) {
          const refreshedCurrent = filesStore.getNodeById(currentFileId)
          if (refreshedCurrent) {
            const remoteContent = refreshedCurrent.content ?? await vaultStore.readDocumentContent(currentFileId)
            if (remoteContent !== currentLocalContent) {
              if (hadUnsavedLocalChanges) {
                setConflict(currentFileId, refreshedCurrent.name, currentLocalContent, remoteContent)
              } else {
                refreshedCurrent.content = remoteContent
                refreshedCurrent.updatedAt = new Date()
                await filesStore.setCurrentFile(refreshedCurrent)
              }
            }
          }
        }

        if (filesStore.currentFile && !conflicts.has(filesStore.currentFile.id)) {
            await handleCurrentFileConflict(filesStore.currentFile, true)
        }
        
        // --- Feedback Logic ---
        const elapsed = Date.now() - startTime
        logger.info(`Full sync took ${elapsed}ms`)
        const minimumFeedbackMs = options.minimumFeedbackMs ?? 1000
        if (minimumFeedbackMs > 0 && elapsed < minimumFeedbackMs) {
          await new Promise(resolve => setTimeout(resolve, minimumFeedbackMs - elapsed))
        }

        showSuccess.value = true
        setTimeout(() => {
          showSuccess.value = false
        }, 3000)

        logger.info('Full sync complete')
      } catch (e: any) {
        logger.error('Full sync failed', e)
        syncError.value = e.message || 'Sync failed'
      } finally {
        isSyncing.value = false
      }
  }

  const syncOnUnlock = () => {
    if (!config.enabled || !config.autoSync) return false

    const shouldStartCloudSync = getS3SyncEnabled()
    void (async () => {
      try {
        await refreshLocalVaultFromDisk()
        if (shouldStartCloudSync) {
          await syncAll({ reason: 'unlock', minimumFeedbackMs: 0 })
        }
      } catch (error: any) {
        logger.warn(shouldStartCloudSync ? 'Background unlock sync failed' : 'Background local unlock refresh failed', error)
      }
    })()

    return shouldStartCloudSync
  }

  const syncCurrentFile = async () => {
    if (filesStore.currentFile) {
      if (isSyncing.value || criticalOperationService.isActive.value) return
      isSyncing.value = true
      syncError.value = null
      showSuccess.value = false
      
      const startTime = Date.now()
      logger.info('Syncing current file')
      try {
        await saveCurrentEditorBeforeSync()
        const currentFileId = filesStore.currentFile.id
        const localContent = filesStore.currentFile.content || ''
        let diskContentBeforePull = ''
        try {
          diskContentBeforePull = await vaultStore.readDocumentContent(currentFileId)
        } catch (e) {
          logger.warn('Failed to read disk content before pull', e)
        }
        const hadUnsavedLocalChanges = localContent !== diskContentBeforePull

        // 1. If S3 sync is enabled, try to pull latest from cloud first
        if (getS3SyncEnabled()) {
          logger.info('S3 enabled, syncing latest version from cloud')
          await vaultStore.syncNow('current-file')
          await refreshVaultFiles()

          const refreshedCurrent = filesStore.getNodeById(currentFileId)
          if (!refreshedCurrent) {
            throw new Error('Current file no longer exists after remote sync')
          }

          const manifestEntry = vaultStore.state.manifest?.docs[currentFileId]
          const remoteContent = manifestEntry
            ? await vaultStore.readDocumentContent(currentFileId)
            : ''

          if (remoteContent !== localContent) {
            if (hadUnsavedLocalChanges) {
              setConflict(currentFileId, refreshedCurrent.name, localContent, remoteContent)
            } else {
              refreshedCurrent.content = remoteContent
              refreshedCurrent.updatedAt = new Date()
              await filesStore.setCurrentFile(refreshedCurrent)
            }
          }
        } else {
          // 2. Check for conflicts with the local disk file when cloud sync is disabled
          await handleCurrentFileConflict(filesStore.currentFile, true)
        }
        
        // --- Feedback Logic ---
        // Ensure animation lasts at least 1000ms
        const elapsed = Date.now() - startTime
        logger.info(`Sync current file took ${elapsed}ms`)
        if (elapsed < 1000) {
          await new Promise(resolve => setTimeout(resolve, 1000 - elapsed))
        }

        // Show success state
        showSuccess.value = true
        setTimeout(() => {
          showSuccess.value = false
        }, 3000)

      } catch (e: any) {
         logger.error('Sync current file failed', e)
         syncError.value = e.message || 'Sync failed'
      } finally {
        isSyncing.value = false
      }
    }
  }

  return {
    config,
    conflicts,
    isSyncing,
    showSuccess,
    syncError,
    init,
    isFileLocked,
    resolveConflict,
    ignoreConflict,
    saveConflictCopy,
    registerCurrentEditorSaver,
    flushCurrentEditor: saveCurrentEditorBeforeSync,
    isCurrentEditorRemoteSyncDeferred,
    markEditorActivity,
    refreshLocalVaultFromDisk,
    syncAfterSavingCurrentEditor,
    syncOnUnlock,
    syncAll,
    syncCurrentFile,
    dispose,
  }
})
