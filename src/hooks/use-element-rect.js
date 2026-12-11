import { ref, onMounted, onUnmounted, unref, watchEffect } from 'vue'
import { useThrottledCallback } from "@/hooks/use-throttled-callback"

const initialRect = {
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
}

const isSSR = typeof window === "undefined"
const hasResizeObserver = !isSSR && typeof ResizeObserver !== "undefined"

/**
 * Helper function to check if code is running on client side
 */
const isClientSide = () => !isSSR

/**
 * Custom hook that tracks an element's bounding rectangle and updates on resize, scroll, etc.
 *
 * @param options Configuration options for element rect tracking
 * @returns The current bounding rectangle of the element
 */
export function useElementRect(
  {
    element,
    enabled = true,
    throttleMs = 100,
    useResizeObserver = true
  } = {}
) {
  const rect = ref(initialRect)
  const isMounted = ref(false)

  const getTargetElement = () => {
    if (!enabled || !isClientSide()) return null

    const el = unref(element)

    if (!el) {
      return document.body
    }

    if (typeof el === "string") {
      return document.querySelector(el);
    }

    // In Vue, ref.value is the element
    return el
  }

  const updateRect = useThrottledCallback(() => {
    if (!enabled || !isClientSide() || !isMounted.value) return

    const targetElement = getTargetElement()
    if (!targetElement) {
      rect.value = initialRect
      return
    }

    const newRect = targetElement.getBoundingClientRect()
    rect.value = {
      x: newRect.x,
      y: newRect.y,
      width: newRect.width,
      height: newRect.height,
      top: newRect.top,
      right: newRect.right,
      bottom: newRect.bottom,
      left: newRect.left,
    }
  }, throttleMs)

  onMounted(() => {
    isMounted.value = true
  })

  onUnmounted(() => {
    isMounted.value = false
  })

  watchEffect((onCleanup) => {
    if (!enabled || !isClientSide()) {
      rect.value = initialRect
      return
    }

    const targetElement = getTargetElement()
    if (!targetElement) return

    updateRect()

    if (useResizeObserver && hasResizeObserver) {
      const resizeObserver = new ResizeObserver(() => {
        if (isMounted.value) {
            window.requestAnimationFrame(updateRect)
        }
      })
      resizeObserver.observe(targetElement)
      
      onCleanup(() => {
        resizeObserver.disconnect()
      })
    }
  })

  return rect
}

export const useBodyRect = useElementRect
