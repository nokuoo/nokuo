import { describe, expect, it, vi } from 'vitest'
import { createWindowFrameController } from '@/services/window-frame-service'

const createHostStub = ({
  hasNativeHost = true,
  maximized = false,
  fullscreen = false,
}: {
  hasNativeHost?: boolean
  maximized?: boolean
  fullscreen?: boolean
} = {}) => {
  let resizeHandler: (() => void | Promise<void>) | null = null
  let currentMaximized = maximized
  let currentFullscreen = fullscreen
  const unlisten = vi.fn(async () => {})

  const host = {
    runtime: {
      hasNativeHost,
    },
    window: {
      setMenuBarVisible: vi.fn(async () => {}),
      isFullscreen: vi.fn(async () => currentFullscreen),
      isMaximized: vi.fn(async () => currentMaximized),
      onResized: vi.fn(async (handler: () => void | Promise<void>) => {
        resizeHandler = handler
        return unlisten
      }),
    },
  }

  return {
    host,
    setMaximized(value: boolean) {
      currentMaximized = value
    },
    setFullscreen(value: boolean) {
      currentFullscreen = value
    },
    async emitResize() {
      await resizeHandler?.()
    },
    unlisten,
  }
}

describe('window-frame-service', () => {
  it('shows the custom frame for native windows until the window is maximized', async () => {
    const stub = createHostStub({ hasNativeHost: true, maximized: false })
    const controller = createWindowFrameController(stub.host)

    await controller.start()

    expect(controller.isFrameVisible.value).toBe(true)
    expect(stub.host.window.setMenuBarVisible).toHaveBeenCalledWith(false)
    expect(stub.host.window.isMaximized).toHaveBeenCalledTimes(1)
    expect(stub.host.window.onResized).toHaveBeenCalledTimes(1)

    stub.setMaximized(true)
    await stub.emitResize()

    expect(controller.isFrameVisible.value).toBe(false)
    expect(stub.host.window.isMaximized).toHaveBeenCalledTimes(2)
  })

  it('hides the custom frame while the window is fullscreen', async () => {
    const stub = createHostStub({ hasNativeHost: true, fullscreen: true })
    const controller = createWindowFrameController(stub.host)

    await controller.start()

    expect(controller.isFrameVisible.value).toBe(false)
    expect(stub.host.window.isFullscreen).toHaveBeenCalledTimes(1)
    expect(stub.host.window.isMaximized).toHaveBeenCalledTimes(1)

    stub.setFullscreen(false)
    await stub.emitResize()

    expect(controller.isFrameVisible.value).toBe(true)
  })

  it('skips frame tracking when no native host is available', async () => {
    const stub = createHostStub({ hasNativeHost: false })
    const controller = createWindowFrameController(stub.host)

    await controller.start()

    expect(controller.isFrameVisible.value).toBe(false)
    expect(stub.host.window.isMaximized).not.toHaveBeenCalled()
    expect(stub.host.window.onResized).not.toHaveBeenCalled()
  })

  it('removes the resize listener when tracking stops', async () => {
    const stub = createHostStub({ hasNativeHost: true })
    const controller = createWindowFrameController(stub.host)

    await controller.start()
    await controller.stop()

    expect(stub.unlisten).toHaveBeenCalledTimes(1)
  })
})
