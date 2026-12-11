import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const hostMock = vi.hoisted(() => ({
  runtime: {
    hasNativeHost: true,
  },
}))

vi.mock('@/platform/host', () => ({
  host: hostMock,
}))

vi.mock('@tauri-apps/plugin-os', () => ({
  version: () => '14.5.0',
  arch: () => 'aarch64',
  platform: () => 'macos',
}))

describe('telemetry store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.resetModules()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('uses privacy-preserving defaults', async () => {
    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    expect(store.settings.diagnosticsEnabled).toBe(false)
    expect(store.settings.productAnalyticsEnabled).toBe(false)
    expect(store.settings.installationId).toBeTruthy()
  })

  it('filters sensitive properties from queued events', async () => {
    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.updateSettings({ diagnosticsEnabled: true })
    store.capture('sync_failed', 'diagnostic', {
      reasonCode: 'permission_denied',
      vaultPath: 'D:/private',
      vault_path: 'D:/also-private',
      password: 'hunter2',
      authToken: 'abc',
      email: 'user@example.com',
      attempt: 2,
      nested: { ignored: true },
    })

    const payload = JSON.parse(localStorage.getItem('nokuo-telemetry-queue') || '[]')
    expect(payload).toHaveLength(1)
    expect(payload[0].properties).toEqual({
      reasoncode: 'permission_denied',
      attempt: 2,
    })
  })

  it('drops product events when analytics stay disabled', async () => {
    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.capture('team_settings_opened', 'product', {
      source: 'settings',
    })

    const payload = JSON.parse(localStorage.getItem('nokuo-telemetry-queue') || '[]')
    expect(payload).toHaveLength(0)
  })

  it('disposes lifecycle listeners and the flush timer', async () => {
    vi.useFakeTimers()
    const setIntervalSpy = vi.spyOn(window, 'setInterval')
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval')
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const windowAddSpy = vi.spyOn(window, 'addEventListener')
    const windowRemoveSpy = vi.spyOn(window, 'removeEventListener')

    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    await store.init()
    store.dispose()

    expect(setIntervalSpy).toHaveBeenCalledTimes(1)
    expect(clearIntervalSpy).toHaveBeenCalledTimes(1)
    expect(addSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(windowAddSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(windowRemoveSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function))

    clearIntervalSpy.mockRestore()
    setIntervalSpy.mockRestore()
    addSpy.mockRestore()
    removeSpy.mockRestore()
    windowAddSpy.mockRestore()
    windowRemoveSpy.mockRestore()
    vi.useRealTimers()
  })

  it('maps non-whitelisted diagnostic events to error codes for the analytics worker', async () => {
    vi.stubEnv('VITE_ANALYTICS_BASE_URL', 'https://analytics.test')
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))

    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.updateSettings({ diagnosticsEnabled: true })
    await store.init()
    store.clearPendingEvents()
    store.capture('storage_bucket_discovery_failed', 'diagnostic', {
      provider: 'r2',
      message: 'bucket private name',
    })

    await store.flush()

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const body = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)
    expect(body.event_name).toBe('error')
    expect(body.error_code).toBe('storage_bucket_discovery_failed')
    expect(body.payload).toEqual({ sync_provider: 'r2' })
  })

  it('uses explicit diagnostic error codes without sending them in payload', async () => {
    vi.stubEnv('VITE_ANALYTICS_BASE_URL', 'https://analytics.test')
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))

    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.updateSettings({ diagnosticsEnabled: true })
    await store.init()
    store.clearPendingEvents()
    store.capture('vault_unlock_failed', 'diagnostic', {
      result: 'failed',
      error_code: 'wrong_password',
    })

    await store.flush()

    const body = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)
    expect(body.event_name).toBe('error')
    expect(body.error_code).toBe('wrong_password')
    expect(body.payload).toEqual({ result: 'failed' })
  })

  it('keeps failed events queued when later parallel flushes succeed', async () => {
    vi.stubEnv('VITE_ANALYTICS_BASE_URL', 'https://analytics.test')
    vi.spyOn(window, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 500 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))

    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.updateSettings({ diagnosticsEnabled: true })
    await store.init()
    store.clearPendingEvents()
    store.capture('sync_failed', 'diagnostic', { result: 'failed' })
    store.capture('restore_failed', 'diagnostic', { result: 'failed' })
    store.capture('app_start', 'diagnostic', { result: 'ok' })

    await store.flush()

    const payload = JSON.parse(localStorage.getItem('nokuo-telemetry-queue') || '[]')
    expect(payload.map((event: any) => event.eventName)).toEqual(['sync_failed'])
  })

  it('keeps failed beacon events queued when only part of the batch is accepted', async () => {
    vi.stubEnv('VITE_ANALYTICS_BASE_URL', 'https://analytics.test')
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: vi.fn(),
    })
    vi.spyOn(navigator, 'sendBeacon')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
    const fetchSpy = vi.spyOn(window, 'fetch')

    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.updateSettings({ diagnosticsEnabled: true })
    await store.init()
    store.clearPendingEvents()
    store.capture('sync_failed', 'diagnostic', { result: 'failed' })
    store.capture('restore_failed', 'diagnostic', { result: 'failed' })
    store.capture('app_start', 'diagnostic', { result: 'ok' })

    await store.flush({ useBeacon: true })

    const payload = JSON.parse(localStorage.getItem('nokuo-telemetry-queue') || '[]')
    expect(payload.map((event: any) => event.eventName)).toEqual(['sync_failed', 'app_start'])
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('can flush new events after resetting the anonymous installation id', async () => {
    vi.stubEnv('VITE_ANALYTICS_BASE_URL', 'https://analytics.test')
    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))

    const { useTelemetryStore } = await import('../telemetry')
    const store = useTelemetryStore()

    store.updateSettings({ diagnosticsEnabled: true })
    await store.init()
    await store.resetInstallationId()
    store.capture('app_start', 'diagnostic', { result: 'ok' })

    await store.flush()

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const payload = JSON.parse(localStorage.getItem('nokuo-telemetry-queue') || '[]')
    expect(payload).toHaveLength(0)
  })
})
