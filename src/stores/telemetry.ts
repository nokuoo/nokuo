import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { browserStorage } from '@/services/browser-storage'
import { createLogger } from '@/services/logger-service'
import { host } from '@/platform/host'
import { version as getOsVersion, arch as getOsArch } from '@tauri-apps/plugin-os'

type TelemetryCategory = 'diagnostic' | 'product'
type TelemetryPrimitive = string | number | boolean | null

interface TelemetryEventRecord {
  installationId: string
  eventName: string
  category: TelemetryCategory
  appVersion: string
  platform: string
  timestamp: string
  errorCode?: string
  properties?: Record<string, TelemetryPrimitive>
}

export interface TelemetrySettings {
  diagnosticsEnabled: boolean
  productAnalyticsEnabled: boolean
  installationId: string
  consentVersion: number
  updatedAt: number
}

const logger = createLogger('TelemetryStore')
const TELEMETRY_SETTINGS_KEY = 'nokuo-telemetry-settings'
const LEGACY_TELEMETRY_SETTINGS_KEY = 'melon-telemetry-settings'
const TELEMETRY_QUEUE_KEY = 'nokuo-telemetry-queue'
const LEGACY_TELEMETRY_QUEUE_KEY = 'melon-telemetry-queue'
const DAILY_ACTIVE_KEY = 'nokuo-telemetry-daily-active'
const TELEMETRY_CONSENT_VERSION = 1
const MAX_QUEUE_LENGTH = 100
const FLUSH_BATCH_SIZE = 20
const FLUSH_INTERVAL_MS = 30_000
const APP_VERSION = import.meta.env.VITE_APP_VERSION?.trim() || 'dev'

const resolveAnalyticsUrl = () => {
  const envBase = import.meta.env.VITE_ANALYTICS_BASE_URL?.trim()
  return (envBase || '').replace(/\/$/, '')
}

const SENSITIVE_KEYS = new Set([
  'content',
  'title',
  'path',
  'vaultpath',
  'vaultid',
  'filename',
  'bucket',
  'email',
  'teamname',
  'accesskey',
  'secret',
  'secretkey',
  'secretaccesskey',
  'message',
  'errormessage',
  'password',
  'token',
  'apikey',
  'accesstoken',
  'refreshtoken',
  'authorization',
])

// 归一化后比对：vault_path / authToken / myPassword 这类写法同样拦下（与服务端同一规则）。
const isSensitiveKey = (key: string) => {
  const normalized = key.replace(/[^a-z0-9]/g, '')
  return SENSITIVE_KEYS.has(normalized)
    || normalized.includes('password')
    || normalized.includes('secret')
    || normalized.includes('token')
    || normalized.includes('apikey')
}

const WORKER_ALLOWED_EVENTS = new Set([
  'app_start',
  'app_exit',
  'app_active',
  'app_installed',
  'app_updated',
  'update_completed',
  'vault_create',
  'vault_open',
  'vault_lock',
  'vault_unlock',
  'sync_start',
  'sync_success',
  'sync_failed',
  'restore_start',
  'restore_success',
  'restore_failed',
  'export_start',
  'export_success',
  'export_failed',
  'update_check',
  'update_available',
  'update_download_start',
  'update_download_success',
  'error',
  'crash',
])

const WORKER_ALLOWED_PAYLOAD_KEYS = new Set(['sync_provider', 'file_count_range', 'result'])

const createInstallationId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const sha256Hex = async (value: string): Promise<string> => {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(value)
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }

  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0
  }
  return `fallback-${Math.abs(hash).toString(16)}`
}

const generateSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const createDefaultSettings = (): TelemetrySettings => ({
  diagnosticsEnabled: false,
  productAnalyticsEnabled: false,
  installationId: createInstallationId(),
  consentVersion: TELEMETRY_CONSENT_VERSION,
  updatedAt: Date.now(),
})

const normalizeSettings = (value?: Partial<TelemetrySettings> | null): TelemetrySettings => ({
  diagnosticsEnabled: value?.diagnosticsEnabled ?? false,
  productAnalyticsEnabled: value?.productAnalyticsEnabled ?? false,
  installationId: value?.installationId?.trim() || createInstallationId(),
  consentVersion: value?.consentVersion ?? TELEMETRY_CONSENT_VERSION,
  updatedAt: value?.updatedAt ?? Date.now(),
})

const normalizeQueue = (value?: TelemetryEventRecord[] | null) => {
  if (!Array.isArray(value)) return [] as TelemetryEventRecord[]
  return value.filter((event) => Boolean(event?.eventName && event?.installationId))
}

const detectPlatform = () => {
  return host.runtime.hasNativeHost ? 'desktop' : 'browser'
}

interface SystemInfo {
  osVersion: string
  arch: string
  locale: string
}

const resolveSystemInfo = (): SystemInfo => {
  const info: SystemInfo = { osVersion: '', arch: '', locale: '' }

  try {
    if (typeof window !== 'undefined' && window.__TAURI_OS_PLUGIN_INTERNALS__) {
      info.osVersion = getOsVersion() || ''
      info.arch = getOsArch() || ''
    }
  } catch {
    // browser mode, ignore
  }

  if (typeof navigator !== 'undefined') {
    info.locale = navigator.language || ''
  }

  return info
}

const sanitizeProperties = (properties?: Record<string, unknown>) => {
  if (!properties) return undefined

  const sanitized: Record<string, TelemetryPrimitive> = {}

  for (const [rawKey, rawValue] of Object.entries(properties)) {
    if (Object.keys(sanitized).length >= 20) break

    const normalizedKey = rawKey.trim().toLowerCase()
    const key = normalizedKey === 'provider' ? 'sync_provider' : normalizedKey
    if (!key || isSensitiveKey(key)) continue

    if (typeof rawValue === 'string') {
      sanitized[key] = rawValue.slice(0, 200)
      continue
    }

    if (typeof rawValue === 'number') {
      if (Number.isFinite(rawValue)) sanitized[key] = rawValue
      continue
    }

    if (typeof rawValue === 'boolean' || rawValue === null) {
      sanitized[key] = rawValue as boolean | null
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined
}

const toWorkerPayload = (properties?: Record<string, TelemetryPrimitive>) => {
  if (!properties) return undefined

  const payload: Record<string, TelemetryPrimitive> = {}
  for (const [key, value] of Object.entries(properties)) {
    if (WORKER_ALLOWED_PAYLOAD_KEYS.has(key)) {
      payload[key] = value
    }
  }

  return Object.keys(payload).length > 0 ? payload : undefined
}

const normalizeEventForWorker = (eventName: string, category: TelemetryCategory) => {
  const trimmedEventName = eventName.trim().slice(0, 120)
  if (!trimmedEventName) return null

  if (category === 'diagnostic' && !WORKER_ALLOWED_EVENTS.has(trimmedEventName)) {
    return {
      eventName: 'error',
      errorCode: trimmedEventName.slice(0, 80),
    }
  }

  return {
    eventName: trimmedEventName,
    errorCode: undefined,
  }
}

const toTrackBody = (
  event: TelemetryEventRecord,
  installIdHash: string,
  sessionId: string,
  systemInfo: SystemInfo,
) => ({
  install_id_hash: installIdHash,
  session_id: sessionId,
  event_name: event.eventName,
  event_category: event.category,
  app_version: event.appVersion,
  app_channel: 'stable',
  platform: event.platform,
  os_version: systemInfo.osVersion || undefined,
  arch: systemInfo.arch || undefined,
  locale: systemInfo.locale || undefined,
  error_code: event.errorCode,
  payload: toWorkerPayload(event.properties),
})

export const useTelemetryStore = defineStore('telemetry', () => {
  const settings = ref<TelemetrySettings>(normalizeSettings(browserStorage.getJsonWithFallback<Partial<TelemetrySettings>>(TELEMETRY_SETTINGS_KEY, LEGACY_TELEMETRY_SETTINGS_KEY)))
  const queue = ref<TelemetryEventRecord[]>(normalizeQueue(browserStorage.getJsonWithFallback<TelemetryEventRecord[]>(TELEMETRY_QUEUE_KEY, LEGACY_TELEMETRY_QUEUE_KEY)))
  const flushing = ref(false)

  let initPromise: Promise<void> | null = null
  let started = false
  let flushTimer: number | null = null
  let visibilityChangeListenerAttached = false
  let beforeUnloadListenerAttached = false
  let sessionId = ''
  let installIdHashCache = ''
  let systemInfoCache: SystemInfo = { osVersion: '', arch: '', locale: '' }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      void flush({ useBeacon: true })
    }
  }

  const handleBeforeUnload = () => {
    void flush({ useBeacon: true })
  }

  const pendingCount = computed(() => queue.value.length)
  const maskedInstallationId = computed(() => {
    const id = settings.value.installationId
    return id.length <= 12 ? id : `${id.slice(0, 8)}...${id.slice(-4)}`
  })

  const persistSettings = () => {
    browserStorage.setJson(TELEMETRY_SETTINGS_KEY, settings.value)
  }

  const persistQueue = () => {
    browserStorage.setJson(TELEMETRY_QUEUE_KEY, queue.value)
  }

  const clearQueuedCategory = (category: TelemetryCategory) => {
    queue.value = queue.value.filter((event) => event.category !== category)
    persistQueue()
  }

  const updateSettings = (patch: Partial<Pick<TelemetrySettings, 'diagnosticsEnabled' | 'productAnalyticsEnabled'>>) => {
    settings.value = {
      ...settings.value,
      ...patch,
      updatedAt: Date.now(),
    }
    persistSettings()

    if (patch.diagnosticsEnabled === false) {
      clearQueuedCategory('diagnostic')
    }

    if (patch.productAnalyticsEnabled === false) {
      clearQueuedCategory('product')
    }
  }

  const isCategoryEnabled = (category: TelemetryCategory) => {
    return category === 'diagnostic' ? settings.value.diagnosticsEnabled : settings.value.productAnalyticsEnabled
  }

  const enqueue = (event: TelemetryEventRecord) => {
    queue.value = [...queue.value, event].slice(-MAX_QUEUE_LENGTH)
    persistQueue()
  }

  const capture = (eventName: string, category: TelemetryCategory, properties?: Record<string, unknown>) => {
    if (!isCategoryEnabled(category)) return

    const normalizedEvent = normalizeEventForWorker(eventName, category)
    if (!normalizedEvent) return
    const sanitizedProperties = sanitizeProperties(properties)
    const propertyErrorCode = sanitizedProperties?.error_code

    enqueue({
      installationId: settings.value.installationId,
      eventName: normalizedEvent.eventName,
      category,
      appVersion: APP_VERSION,
      platform: detectPlatform(),
      timestamp: new Date().toISOString(),
      errorCode: typeof propertyErrorCode === 'string' ? propertyErrorCode.slice(0, 80) : normalizedEvent.errorCode,
      properties: sanitizedProperties,
    })
  }

  const sendTrackEvent = async (event: TelemetryEventRecord) => {
    const analyticsUrl = resolveAnalyticsUrl()
    if (!analyticsUrl || !installIdHashCache) return false

    const body = toTrackBody(event, installIdHashCache, sessionId, systemInfoCache)

    const response = await fetch(`${analyticsUrl}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    })

    return response.ok
  }

  const flushBatch = async (events: TelemetryEventRecord[]): Promise<boolean[]> => {
    const results = await Promise.allSettled(events.map(sendTrackEvent))
    return results.map((r) => r.status === 'fulfilled' && r.value === true)
  }

  const flushWithBeacon = (events: TelemetryEventRecord[]): boolean[] | null => {
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
      return null
    }

    const analyticsUrl = resolveAnalyticsUrl()
    if (!analyticsUrl || !installIdHashCache) return null

    return events.map((event) => {
      const body = toTrackBody(event, installIdHashCache, sessionId, systemInfoCache)
      const payload = new Blob([JSON.stringify(body)], { type: 'application/json' })
      return navigator.sendBeacon(`${analyticsUrl}/track`, payload)
    })
  }

  const flush = async (options: { useBeacon?: boolean } = {}) => {
    if (flushing.value || queue.value.length === 0) return false

    const analyticsUrl = resolveAnalyticsUrl()
    if (!analyticsUrl) return false

    const events = queue.value.slice(0, FLUSH_BATCH_SIZE)
    flushing.value = true

    try {
      if (options.useBeacon) {
        const deliveryResults = flushWithBeacon(events)
        if (deliveryResults?.some(Boolean)) {
          const remainingBatchEvents = events.filter((_, index) => !deliveryResults[index])
          queue.value = [...remainingBatchEvents, ...queue.value.slice(events.length)]
          persistQueue()
          return true
        }
      }

      const deliveryResults = await flushBatch(events)
      if (deliveryResults.some(Boolean)) {
        const remainingBatchEvents = events.filter((_, index) => !deliveryResults[index])
        queue.value = [...remainingBatchEvents, ...queue.value.slice(events.length)]
        persistQueue()
        return true
      }

      return false
    } catch (error) {
      logger.warn('Failed to flush telemetry events', error)
      return false
    } finally {
      flushing.value = false
    }
  }

  const resetInstallationId = async () => {
    settings.value = {
      ...settings.value,
      installationId: createInstallationId(),
      updatedAt: Date.now(),
    }
    queue.value = []
    installIdHashCache = await sha256Hex(settings.value.installationId)
    persistSettings()
    persistQueue()
  }

  const attachLifecycle = () => {
    if (started || typeof window === 'undefined') return

    started = true
    flushTimer = window.setInterval(() => {
      void flush()
    }, FLUSH_INTERVAL_MS)

    document.addEventListener('visibilitychange', handleVisibilityChange)
    visibilityChangeListenerAttached = true

    window.addEventListener('beforeunload', handleBeforeUnload)
    beforeUnloadListenerAttached = true
  }

  const dispose = () => {
    if (flushTimer !== null) {
      window.clearInterval(flushTimer)
      flushTimer = null
    }

    if (visibilityChangeListenerAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      visibilityChangeListenerAttached = false
    }

    if (beforeUnloadListenerAttached && typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      beforeUnloadListenerAttached = false
    }

    started = false
  }

  const init = async () => {
    if (initPromise) return initPromise

    initPromise = Promise.resolve().then(async () => {
      installIdHashCache = await sha256Hex(settings.value.installationId)
      systemInfoCache = resolveSystemInfo()
      sessionId = generateSessionId()
      attachLifecycle()
      capture('app_start', 'diagnostic', {
        runtime: host.runtime.hasNativeHost ? 'desktop' : 'browser',
        ...(systemInfoCache.osVersion ? { os_version: systemInfoCache.osVersion } : {}),
        ...(systemInfoCache.arch ? { arch: systemInfoCache.arch } : {}),
      })
      reportDailyActive()
    }).finally(() => {
      initPromise = null
    })

    return initPromise
  }

  /**
   * 每个安装实例每天最多上报一次 app_active。
   * 使用本地日期记录，避免重复请求；服务端另有 UTC 日期幂等。
   */
  const reportDailyActive = () => {
    if (!isCategoryEnabled('diagnostic')) return
    const today = new Date().toISOString().slice(0, 10)
    const lastReported = browserStorage.getJson<string>(DAILY_ACTIVE_KEY)
    if (lastReported === today) return

    capture('app_active', 'diagnostic', {
      ...(systemInfoCache.arch ? { arch: systemInfoCache.arch } : {}),
    })
    browserStorage.setJson(DAILY_ACTIVE_KEY, today)
    // 不在这里立即 flush：init 尾部紧接着的调用方操作（如清理队列、再 capture）会与在途 flush 竞态；
    // 定时（30s）与页面隐藏/关闭时的 beacon flush 会送出这条事件。
  }

  return {
    settings,
    pendingCount,
    maskedInstallationId,
    flushing,
    init,
    capture,
    flush,
    updateSettings,
    resetInstallationId,
    clearPendingEvents: () => {
      queue.value = []
      persistQueue()
    },
    dispose,
  }
})
