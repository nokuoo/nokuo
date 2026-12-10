import { defineStore } from 'pinia'
import { reactive, ref, watch } from 'vue'
import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import { createLogger } from '@/services/logger-service'
import { useVaultStore } from './vault'
import { useDevWorkspaceStore } from './devWorkspace'
import { criticalOperationService } from '@/services/critical-operation-service'

const logger = createLogger('SyncStore')
/** 编辑说明后延迟多久触发自动同步，避免每次输入都打包上传 */
const WORKSPACE_ACTIVITY_IDLE_MS = 15000
const SYNC_CONFIG_STORAGE_KEY = 'nokuo-sync-config'
const LEGACY_SYNC_CONFIG_STORAGE_KEY = 'melon-sync-config'

const VAULT_DATA_DIRS = new Set(['docs', 'meta', 'assets', 'dev-workspace'])

/**
 * 外部文件同步工具（OneDrive/Syncthing 等）可能改动的数据文件：
 * 文档正文、清单、元数据、工作区与资源。临时/隐藏路径一律排除。
 */
export const isVaultDataPath = (rawPath: string): boolean => {
  const path = rawPath.replace(/\\/g, '/').replace(/^\/+/, '')
  if (!path) return false
  const segments = path.split('/')
  if (segments.some((segment) => segment.startsWith('.') || segment.includes('.tmp'))) return false
  if (path === 'manifest.enc' || path === 'vault.json') return true
  return VAULT_DATA_DIRS.has(segments[0])
}

const EXTERNAL_RECHECK_CAP_MS = 16000
const EXTERNAL_RECHECK_MAX_ATTEMPTS = 3

interface SyncAllOptions {
  reason?: string
  minimumFeedbackMs?: number
}

export const useSyncStore = defineStore('sync', () => {
  const vaultStore = useVaultStore()
  const devWorkspaceStore = useDevWorkspaceStore()
  let isInitialized = false
  let focusListenerAttached = false

  const config = reactive({
    enabled: true,
    autoSync: true,
  })

  const savedConfig = browserStorage.getJsonWithFallback<Partial<typeof config>>(
    SYNC_CONFIG_STORAGE_KEY,
    LEGACY_SYNC_CONFIG_STORAGE_KEY,
  )
  if (savedConfig) {
    config.enabled = savedConfig.enabled ?? true
    config.autoSync = savedConfig.autoSync ?? true
  }

  watch(config, (newVal) => {
    browserStorage.setJson(SYNC_CONFIG_STORAGE_KEY, newVal)
  }, { deep: true })

  const lastLocalSaveTime = ref(0)
  const isSyncing = ref(false)
  const showSuccess = ref(false)
  const syncError = ref<string | null>(null)

  let lastForegroundPullAt = 0
  let lastWorkspaceActivityAt = 0
  let workspaceActivityTimer: ReturnType<typeof setTimeout> | null = null
  let externalRecheckTimer: ReturnType<typeof setTimeout> | null = null

  const setLocalSaveTime = () => {
    lastLocalSaveTime.value = Date.now()
  }

  const getRemoteSyncEnabled = () => vaultStore.isRemoteSyncActive()

  const refreshLocalVaultFromDisk = async () => {
    if (!vaultStore.state.isUnlocked) return
    await vaultStore.loadManifest()
    // 等待工作台初始化完成，避免解锁时旧磁盘内容与云端拉取并发覆盖内存状态。
    await devWorkspaceStore.init()
  }

  const clearWorkspaceActivityTimer = () => {
    if (workspaceActivityTimer) {
      clearTimeout(workspaceActivityTimer)
      workspaceActivityTimer = null
    }
  }

  const isWorkspaceRecentlyActive = () => (
    lastWorkspaceActivityAt > 0 && Date.now() - lastWorkspaceActivityAt < WORKSPACE_ACTIVITY_IDLE_MS
  )

  /**
   * 工作区同步：S3 开启时走远端同步，否则只重新加载本地文件。
   */
  const syncWorkspace = async (reason = 'manual', options: SyncAllOptions = {}) => {
    if (isSyncing.value || criticalOperationService.isActive.value) return
    isSyncing.value = true
    syncError.value = null
    showSuccess.value = false

    const startTime = Date.now()
    logger.info(`Starting workspace sync (${reason})`)
    try {
      if (getRemoteSyncEnabled()) {
        await vaultStore.syncNow(reason)
      } else {
        await vaultStore.loadManifest()
      }
      await devWorkspaceStore.reloadFromDisk()

      const elapsed = Date.now() - startTime
      const minimumFeedbackMs = options.minimumFeedbackMs ?? 800
      if (minimumFeedbackMs > 0 && elapsed < minimumFeedbackMs) {
        await new Promise((resolve) => setTimeout(resolve, minimumFeedbackMs - elapsed))
      }

      showSuccess.value = true
      setTimeout(() => { showSuccess.value = false }, 3000)
      logger.info(`Workspace sync complete (${Date.now() - startTime}ms)`)
    } catch (e: any) {
      logger.error('Workspace sync failed', e)
      syncError.value = e?.message || 'Sync failed'
      throw e
    } finally {
      isSyncing.value = false
    }
  }

  /**
   * 说明内容保存后调用，按空闲时间做防抖，避免连续输入触发多次上传。
   */
  const markWorkspaceActivity = () => {
    lastWorkspaceActivityAt = Date.now()
    setLocalSaveTime()
    if (!config.enabled || !config.autoSync) return
    if (!vaultStore.state.isUnlocked) return

    clearWorkspaceActivityTimer()
    workspaceActivityTimer = setTimeout(() => {
      workspaceActivityTimer = null
      void syncWorkspace('workspace-idle', { minimumFeedbackMs: 0 }).catch((error) => {
        logger.warn('Idle workspace sync failed', error)
      })
    }, WORKSPACE_ACTIVITY_IDLE_MS)
  }

  const clearExternalRecheckTimer = () => {
    if (externalRecheckTimer) {
      clearTimeout(externalRecheckTimer)
      externalRecheckTimer = null
    }
  }

  // 外部变更到达时若正值自身写入/编辑窗口，不直接丢弃：合并成一次延迟重检。
  // delay 不传时按静默窗口剩余时间计算并封顶；重读失败的重试同样走这里（限次）。
  const scheduleExternalRecheck = (path: string, type: unknown, delayMs?: number, attempt = 0) => {
    clearExternalRecheckTimer()
    const now = Date.now()
    const quietUntil = Math.max(
      (lastLocalSaveTime.value || 0) + 2000,
      (lastWorkspaceActivityAt || 0) + WORKSPACE_ACTIVITY_IDLE_MS,
    )
    const delay = Math.min(
      EXTERNAL_RECHECK_CAP_MS,
      Math.max(250, delayMs ?? quietUntil - now),
    )
    externalRecheckTimer = setTimeout(() => {
      externalRecheckTimer = null
      void handleVaultFileChanged(undefined, { path, type }, attempt)
    }, delay)
  }

  const handleVaultFileChanged = async (_event: any, payload: any, attempt = 0) => {
    if (!config.enabled) return
    const path = typeof payload?.path === 'string' ? payload.path.replace(/\\/g, '/') : ''
    const type = payload?.type ?? payload?.eventType
    if (!isVaultDataPath(path)) return
    if (!vaultStore.state.isUnlocked) return

    if (vaultStore.wasRecentlyWrittenLocally(path)) {
      scheduleExternalRecheck(path, type, 5500)
      return
    }
    // 本地写入后的短时间窗口内先不处理自身触发，稍后补检
    if (Date.now() - lastLocalSaveTime.value < 2000) {
      scheduleExternalRecheck(path, type)
      return
    }
    // 用户正在编辑说明时先不打断，等空闲后再同步（补检而非丢弃）
    if (isWorkspaceRecentlyActive()) {
      scheduleExternalRecheck(path, type)
      return
    }

    logger.info(`Detected external vault change: ${type} ${path}`)
    try {
      if (getRemoteSyncEnabled()) {
        await syncWorkspace('watcher')
      } else {
        await vaultStore.refreshVaultConfig()
        await vaultStore.loadManifest()
        await devWorkspaceStore.reloadFromDisk()
      }
    } catch (e) {
      logger.error('Failed to handle vault file change', e)
      // 对方同步工具可能只写了一半就被读到：限次重试等待完整落盘。
      if (attempt < EXTERNAL_RECHECK_MAX_ATTEMPTS) {
        scheduleExternalRecheck(path, type, 4000, attempt + 1)
      }
    }
  }

  const handleWindowFocus = () => {
    if (!config.enabled || !config.autoSync || !getRemoteSyncEnabled() || !vaultStore.state.isUnlocked) return
    if (Date.now() - lastForegroundPullAt < 60_000) return
    if (isWorkspaceRecentlyActive()) return
    lastForegroundPullAt = Date.now()
    void syncWorkspace('focus', { minimumFeedbackMs: 0 }).catch((error: any) => {
      logger.warn('Foreground pull failed', error)
    })
  }

  const dispose = () => {
    clearWorkspaceActivityTimer()
    clearExternalRecheckTimer()

    if (host.runtime.hasNativeHost) {
      host.events.offVaultFileChanged()
    }

    if (focusListenerAttached && typeof window !== 'undefined') {
      window.removeEventListener('focus', handleWindowFocus)
      focusListenerAttached = false
    }

    isInitialized = false
  }

  const init = () => {
    if (!host.runtime.hasNativeHost || isInitialized) return
    isInitialized = true

    host.events.onVaultFileChanged(handleVaultFileChanged)

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleWindowFocus)
      focusListenerAttached = true
    }
  }

  const syncOnUnlock = () => {
    if (!config.enabled || !config.autoSync) return false

    const shouldStartCloudSync = getRemoteSyncEnabled()
    void (async () => {
      try {
        await refreshLocalVaultFromDisk()
        if (shouldStartCloudSync) {
          await syncWorkspace('unlock', { minimumFeedbackMs: 0 })
        }
      } catch (error: any) {
        logger.warn(
          shouldStartCloudSync ? 'Background unlock sync failed' : 'Background local unlock refresh failed',
          error,
        )
      }
    })()

    return shouldStartCloudSync
  }

  return {
    config,
    isSyncing,
    showSuccess,
    syncError,
    init,
    dispose,
    refreshLocalVaultFromDisk,
    syncWorkspace,
    syncAll: syncWorkspace,
    syncOnUnlock,
    markWorkspaceActivity,
  }
})
