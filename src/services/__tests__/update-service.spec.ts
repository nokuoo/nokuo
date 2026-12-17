import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const hoisted = vi.hoisted(() => ({
  check: vi.fn(),
  relaunch: vi.fn(async () => {}),
  downloadAndInstall: vi.fn(),
  invoke: vi.fn(),
  listen: vi.fn(),
  runtime: {
    hasNativeHost: true,
    platform: 'macos' as string,
  },
}))

vi.mock('@/platform/host', () => ({
  host: {
    runtime: hoisted.runtime,
  },
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: hoisted.invoke,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: hoisted.listen,
}))

vi.mock('@tauri-apps/plugin-updater', () => ({
  check: hoisted.check,
}))

vi.mock('@tauri-apps/plugin-process', () => ({
  relaunch: hoisted.relaunch,
}))

describe('update service', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    hoisted.runtime.platform = 'macos'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a friendly message when the current build has no updater endpoint', async () => {
    hoisted.check.mockRejectedValue(new Error('Updater does not have any endpoints set.'))

    const { updateService } = await import('../update-service')

    await updateService.checkForUpdate()

    expect(updateService.state.statusMessage).toBe('当前构建未配置自动更新地址，无法检查新版本。')
    expect(updateService.state.statusMessage).not.toContain('Updater does not have any endpoints set')
    expect(updateService.state.statusTone).toBe('warning')
  })

  it('publishes visible critical-operation progress while downloading an update', async () => {
    let finishDownload!: () => void
    hoisted.downloadAndInstall.mockImplementation(async (onEvent?: (event: unknown) => void) => {
      onEvent?.({ event: 'Started', data: { contentLength: 100 } })
      onEvent?.({ event: 'Progress', data: { chunkLength: 25 } })
      await new Promise<void>((resolve) => {
        finishDownload = resolve
      })
      onEvent?.({ event: 'Finished' })
    })
    hoisted.check.mockResolvedValue({
      version: '1.0.5',
      downloadAndInstall: hoisted.downloadAndInstall,
    })

    const { updateService } = await import('../update-service')
    const { criticalOperationService } = await import('../critical-operation-service')

    await updateService.checkForUpdate()
    const pending = updateService.downloadAndRestartUpdate()

    expect(updateService.state.isDownloading).toBe(true)
    expect(criticalOperationService.isActive.value).toBe(true)
    expect(criticalOperationService.activeOperation.value).toEqual(expect.objectContaining({
      kind: 'update',
      progress: expect.objectContaining({
        current: 25,
        total: 100,
      }),
    }))

    finishDownload()
    await pending

    expect(hoisted.relaunch).toHaveBeenCalledTimes(1)
    expect(criticalOperationService.isActive.value).toBe(false)
  })

  it('ignores duplicate download clicks while an update install is already running', async () => {
    let finishDownload!: () => void
    hoisted.downloadAndInstall.mockImplementation(async () => {
      await new Promise<void>((resolve) => {
        finishDownload = resolve
      })
    })
    hoisted.check.mockResolvedValue({
      version: '1.0.5',
      downloadAndInstall: hoisted.downloadAndInstall,
    })

    const { updateService } = await import('../update-service')

    await updateService.checkForUpdate()
    const first = updateService.downloadAndRestartUpdate()
    const second = updateService.downloadAndRestartUpdate()

    expect(hoisted.downloadAndInstall).toHaveBeenCalledTimes(1)

    finishDownload()
    await Promise.all([first, second])
  })

  it('keeps updater instances raw so their private-field methods still work', async () => {
    class FakeUpdate {
      version = '1.0.5'
      currentVersion = '1.0.3'
      #installed = false

      async downloadAndInstall(onEvent?: (event: unknown) => void) {
        this.#installed = true
        onEvent?.({ event: 'Started', data: { contentLength: 16 } })
        onEvent?.({ event: 'Progress', data: { chunkLength: 16 } })
        onEvent?.({ event: 'Finished' })
      }
    }

    hoisted.check.mockResolvedValue(new FakeUpdate())

    const { updateService } = await import('../update-service')

    await updateService.checkForUpdate()
    await updateService.downloadAndRestartUpdate()

    expect(hoisted.relaunch).toHaveBeenCalledTimes(1)
  })

  it('shows a friendly message when updater signature verification fails', async () => {
    hoisted.check.mockResolvedValue({
      version: '1.0.5',
      downloadAndInstall: async () => {
        throw new Error('Invalid encoding in minisign data')
      },
    })

    const { updateService } = await import('../update-service')

    await updateService.checkForUpdate()
    await updateService.downloadAndRestartUpdate()

    expect(updateService.state.statusMessage).toBe('当前构建使用的 updater 公钥与更新包签名不匹配，请重新用同一把密钥重建客户端和更新包。')
    expect(updateService.state.statusTone).toBe('error')
    expect(hoisted.relaunch).not.toHaveBeenCalled()
  })

  it('installs the .deb package via pkexec flow when running a Linux deb install', async () => {
    hoisted.runtime.platform = 'linux'
    const unlisten = vi.fn()
    hoisted.listen.mockImplementation(async (_event: string, handler: (e: { payload: unknown }) => void) => {
      handler({ payload: { event: 'Started', data: { contentLength: 200 } } })
      handler({ payload: { event: 'Progress', data: { chunkLength: 100 } } })
      return unlisten
    })
    hoisted.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'get_linux_package_kind') return 'deb'
      if (cmd === 'install_linux_deb_update') return undefined
      return undefined
    })
    hoisted.check.mockResolvedValue({
      version: '1.1.3',
      downloadAndInstall: hoisted.downloadAndInstall,
    })

    const { updateService } = await import('../update-service')

    await updateService.checkForUpdate()
    const installed = await updateService.downloadAndRestartUpdate()

    expect(installed).toBe(true)
    expect(hoisted.downloadAndInstall).not.toHaveBeenCalled()
    expect(hoisted.invoke).toHaveBeenCalledWith('get_linux_package_kind')
    expect(hoisted.invoke).toHaveBeenCalledWith('install_linux_deb_update', { version: '1.1.3' })
    expect(unlisten).toHaveBeenCalledTimes(1)
    expect(hoisted.relaunch).toHaveBeenCalledTimes(1)
  })
})
