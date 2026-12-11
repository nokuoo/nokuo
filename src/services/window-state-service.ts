import { host } from '@/platform/host'

type WindowStateHost = {
  runtime: {
    hasNativeHost: boolean
  }
  window: {
    toggleMaximize(): Promise<void>
    setFullscreen(fullscreen: boolean): Promise<void>
    isFullscreen(): Promise<boolean>
  }
}

export const toggleWindowFrameState = async (windowHost: WindowStateHost = host) => {
  if (!windowHost.runtime.hasNativeHost) {
    return
  }

  // 全屏状态下先退出全屏；否则按常规最大化/还原切换。
  if (await windowHost.window.isFullscreen()) {
    await windowHost.window.setFullscreen(false)
    return
  }

  await windowHost.window.toggleMaximize()
}
