import { ref } from 'vue'
import { host } from '@/platform/host'
import type { WindowResizeUnlisten } from '@/platform/host/types'

type WindowFrameHost = {
  runtime: {
    hasNativeHost: boolean
  }
  window: {
    setMenuBarVisible(visible: boolean): Promise<void>
    isFullscreen(): Promise<boolean>
    isMaximized(): Promise<boolean>
    onResized(callback: () => void | Promise<void>): Promise<WindowResizeUnlisten>
  }
}

export const createWindowFrameController = (frameHost: WindowFrameHost = host) => {
  const isFrameVisible = ref(false)
  let removeResizeListener: WindowResizeUnlisten | null = null

  const syncVisibility = async () => {
    if (!frameHost.runtime.hasNativeHost) {
      isFrameVisible.value = false
      return
    }

    const [isFullscreen, isMaximized] = await Promise.all([
      frameHost.window.isFullscreen(),
      frameHost.window.isMaximized(),
    ])

    isFrameVisible.value = !(isFullscreen || isMaximized)
  }

  const start = async () => {
    if (!frameHost.runtime.hasNativeHost) {
      isFrameVisible.value = false
      return
    }

    await frameHost.window.setMenuBarVisible(false)
    await syncVisibility()
    removeResizeListener = await frameHost.window.onResized(syncVisibility)
  }

  const stop = async () => {
    if (!removeResizeListener) return

    await removeResizeListener()
    removeResizeListener = null
  }

  return {
    isFrameVisible,
    start,
    stop,
    syncVisibility,
  }
}
