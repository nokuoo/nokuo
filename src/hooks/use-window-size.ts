import { ref, watchEffect, computed } from 'vue'
import { useThrottledCallback } from "@/hooks/use-throttled-callback"
import { useEventListener } from "@/hooks/use-event-listener"

interface WindowSize {
  width: number
  height: number
  offsetTop: number
  offsetLeft: number
  scale: number
}

/**
 * Hook that tracks the window's visual viewport dimensions, position, and provides
 * a CSS transform for positioning elements.
 *
 * Uses the Visual Viewport API to get accurate measurements, especially important
 * for mobile devices where virtual keyboards can change the visible area.
 * Only updates state when values actually change to optimize performance.
 *
 * @returns An object containing viewport properties and a CSS transform string
 */
export function useWindowSize() {
  const windowSize = ref<WindowSize>({
    width: 0,
    height: 0,
    offsetTop: 0,
    offsetLeft: 0,
    scale: 0,
  })

  const handleViewportChange = useThrottledCallback(() => {
    if (typeof window === "undefined") return

    const vp = window.visualViewport
    if (!vp) return

    const {
      width = 0,
      height = 0,
      offsetTop = 0,
      offsetLeft = 0,
      scale = 0,
    } = vp

    if (
      width === windowSize.value.width &&
      height === windowSize.value.height &&
      offsetTop === windowSize.value.offsetTop &&
      offsetLeft === windowSize.value.offsetLeft &&
      scale === windowSize.value.scale
    ) {
      return
    }

    windowSize.value = { width, height, offsetTop, offsetLeft, scale }
  }, 200)

  const visualViewport = computed(() => {
    if (typeof window === "undefined") return null
    return window.visualViewport || null
  })

  useEventListener("resize", handleViewportChange, visualViewport)
  
  // Initial check
  watchEffect(() => {
    if (visualViewport.value) {
      handleViewportChange()
    }
  })

  return windowSize
}
