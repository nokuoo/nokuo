import { computed, markRaw, reactive } from 'vue'
import { host } from '@/platform/host'
import { criticalOperationService } from './critical-operation-service'
import { createLogger } from './logger-service'

type UpdateTone = 'success' | 'warning' | 'error' | ''

type NativeUpdate = {
  version: string
  currentVersion?: string
  date?: string
  body?: string
  downloadAndInstall: (onEvent?: (event: unknown) => void) => Promise<void>
}

type UpdateProgress = {
  current: number
  total: number
}

const state = reactive({
  availableUpdate: null as NativeUpdate | null,
  isChecking: false,
  isDownloading: false,
  downloadCurrent: 0,
  downloadTotal: 0,
  statusMessage: '',
  statusTone: '' as UpdateTone,
})
const logger = createLogger('UpdateService')

const nativeUpdateReady = computed(() => host.runtime.hasNativeHost)
const hasAvailableUpdate = computed(() => Boolean(state.availableUpdate))
const downloadPercent = computed(() => {
  if (!state.downloadTotal) return state.isDownloading ? 5 : 0
  return Math.min(100, Math.max(0, Math.round((state.downloadCurrent / state.downloadTotal) * 100)))
})
const progress = computed<UpdateProgress>(() => ({
  current: state.downloadCurrent,
  total: state.downloadTotal,
}))

function setStatus(message: string, tone: UpdateTone) {
  state.statusMessage = message
  state.statusTone = tone
}

function toErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return fallback
}

function isMissingUpdaterEndpointError(error: unknown) {
  const message = toErrorMessage(error, '')
  return /does not have any endpoints set/i.test(message)
}

function isRetryableDownloadError(error: unknown) {
  const message = toErrorMessage(error, '').toLowerCase()
  // 签名/公钥错误不可重试，网络类错误可以重试一次。
  if (isInvalidUpdaterSignatureError(error)) return false
  return /network|timeout|timed out|connection|reset|abort|dns|temporar|failed to fetch|502|503|504/.test(message)
}

function isInvalidUpdaterSignatureError(error: unknown) {
  const message = toErrorMessage(error, '')
  return /Invalid encoding in minisign data/i.test(message)
    || /different key than the one provided/i.test(message)
    || /signature.*different key/i.test(message)
}

function readNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function handleDownloadEvent(event: unknown) {
  if (!event || typeof event !== 'object') return
  const payload = event as {
    event?: string
    data?: {
      contentLength?: number
      chunkLength?: number
    }
  }

  if (payload.event === 'Started') {
    state.downloadCurrent = 0
    state.downloadTotal = readNumber(payload.data?.contentLength)
    return
  }

  if (payload.event === 'Progress') {
    state.downloadCurrent += readNumber(payload.data?.chunkLength)
    return
  }

  if (payload.event === 'Finished' && state.downloadTotal) {
    state.downloadCurrent = state.downloadTotal
  }
}

async function checkForUpdate() {
  state.availableUpdate = null
  state.downloadCurrent = 0
  state.downloadTotal = 0

  if (!host.runtime.hasNativeHost) {
    setStatus('自动更新仅桌面端可用。', 'warning')
    return null
  }

  state.isChecking = true
  setStatus('正在检查更新...', '')
  logger.info(`checkForUpdate start on ${host.runtime.platform}`)

  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const update = await check()

    if (!update) {
      logger.info('checkForUpdate result: no update available')
      setStatus('当前已经是最新版本。', 'success')
      return null
    }

    const rawJson = (update as NativeUpdate & { rawJson?: Record<string, unknown> }).rawJson || {}
    logger.info('checkForUpdate result: update available', {
      version: update.version,
      currentVersion: update.currentVersion,
      date: update.date,
      hasUrl: typeof rawJson.url === 'string',
      hasSignature: typeof rawJson.signature === 'string',
    })
    state.availableUpdate = markRaw(update as NativeUpdate)
    setStatus(`发现新版本 ${update.version}。`, 'success')
    return state.availableUpdate
  } catch (error) {
    if (isMissingUpdaterEndpointError(error)) {
      logger.warn('checkForUpdate aborted: updater endpoint is not configured for this build')
      setStatus('当前构建未配置自动更新地址，无法检查新版本。', 'warning')
      return null
    }

    logger.error('checkForUpdate failed', error)
    setStatus(toErrorMessage(error, '检查更新失败。请确认当前构建已配置 updater endpoint 和签名公钥。'), 'error')
    return null
  } finally {
    state.isChecking = false
  }
}

async function downloadAndRestartUpdate() {
  if (state.isDownloading) {
    logger.warn('downloadAndRestartUpdate ignored: download already in progress')
    return false
  }

  if (!state.availableUpdate) {
    logger.warn('downloadAndRestartUpdate ignored: no available update in state')
    setStatus('没有可安装的更新，请先检查更新。', 'warning')
    return false
  }

  state.isDownloading = true
  state.downloadCurrent = 0
  state.downloadTotal = 0
  setStatus('正在下载更新包...', '')
  logger.info('downloadAndRestartUpdate start', {
    version: state.availableUpdate.version,
    currentVersion: state.availableUpdate.currentVersion,
  })
  const releaseProgress = criticalOperationService.begin('正在下载并安装更新...', {
    kind: 'update',
    exclusive: true,
    progress: {
      current: 0,
      total: 0,
      detail: '准备下载更新包...',
      percent: 5,
    },
  })

  const publishDownloadProgress = () => {
    const percent = state.downloadTotal
      ? Math.min(100, Math.max(5, Math.round((state.downloadCurrent / state.downloadTotal) * 100)))
      : 5

    releaseProgress?.update({
      current: state.downloadCurrent,
      total: state.downloadTotal,
      detail: `下载进度 ${percent}%`,
      percent,
    })
  }

  const runDebInstall = async (version: string) => {
    const { invoke } = await import('@tauri-apps/api/core')
    const { listen } = await import('@tauri-apps/api/event')
    const unlisten = await listen('deb-update-progress', (event) => {
      handleDownloadEvent(event.payload)
      publishDownloadProgress()
    })
    try {
      await invoke('install_linux_deb_update', { version })
    } finally {
      unlisten()
    }
  }

  const runInstall = async () => {
    if (host.runtime.platform === 'linux') {
      const { invoke } = await import('@tauri-apps/api/core')
      const packageKind = await invoke<string>('get_linux_package_kind').catch(() => 'other')
      if (packageKind === 'deb') {
        const version = state.availableUpdate?.version
        if (!version) throw new Error('未获取到目标版本号。')
        await runDebInstall(version)
        return
      }
    }

    await state.availableUpdate?.downloadAndInstall((event) => {
      handleDownloadEvent(event)
      if (event && typeof event === 'object' && 'event' in event) {
        logger.info('download event', {
          event: (event as { event?: string }).event,
          current: state.downloadCurrent,
          total: state.downloadTotal,
        })
      }
      publishDownloadProgress()
    })
  }

  try {
    try {
      await runInstall()
    } catch (error) {
      if (!isRetryableDownloadError(error)) throw error
      logger.warn('downloadAndRestartUpdate retrying after transient error', error)
      setStatus('下载中断，正在重试…', 'warning')
      state.downloadCurrent = 0
      state.downloadTotal = 0
      publishDownloadProgress()
      await runInstall()
    }
    logger.info('downloadAndRestartUpdate install finished, relaunching app')
    setStatus('更新已安装，正在重启应用...', 'success')
    releaseProgress?.update({
      current: state.downloadTotal || 1,
      total: state.downloadTotal || 1,
      detail: '更新已安装，正在重启应用...',
      percent: 100,
    })

    const { relaunch } = await import('@tauri-apps/plugin-process')
    await relaunch()
    return true
  } catch (error) {
    if (isInvalidUpdaterSignatureError(error)) {
      logger.error('downloadAndRestartUpdate failed: updater public key or signature format is invalid', error)
      setStatus('当前构建使用的 updater 公钥与更新包签名不匹配，请重新用同一把密钥重建客户端和更新包。', 'error')
      return false
    }

    logger.error('downloadAndRestartUpdate failed', error)
    setStatus(toErrorMessage(error, '更新安装失败。'), 'error')
    return false
  } finally {
    releaseProgress?.()
    state.isDownloading = false
  }
}

export const updateService = {
  state,
  nativeUpdateReady,
  hasAvailableUpdate,
  downloadPercent,
  progress,
  checkForUpdate,
  downloadAndRestartUpdate,
}
