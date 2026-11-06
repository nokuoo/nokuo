import { computed, type ComputedRef, type Ref, type StyleValue } from 'vue'
import type { TableHoverState } from '../types'

export function useTableOverlayGeometry(
  hoverState: ComputedRef<TableHoverState>,
  selectionRect: Ref<DOMRect | null>,
) {
  const getVisibleTableRect = () => {
    const { tableElement, tableRect } = hoverState.value
    const wrapperRect = tableElement?.closest('.tableWrapper')?.getBoundingClientRect()
    return wrapperRect ?? tableRect
  }

  const clipToWrapperBounds = (
    elementLeft: number,
    elementWidth: number,
  ): { left: number; width: number; visible: boolean } => {
    const wrapperRect = getVisibleTableRect()
    if (!wrapperRect) return { left: elementLeft, width: elementWidth, visible: true }

    const wrapperLeft = wrapperRect.left
    const wrapperRight = wrapperRect.right

    if (elementLeft + elementWidth <= wrapperLeft || elementLeft >= wrapperRight) {
      return { left: elementLeft, width: 0, visible: false }
    }

    const clippedLeft = Math.max(elementLeft, wrapperLeft)
    const clippedRight = Math.min(elementLeft + elementWidth, wrapperRight)

    return {
      left: clippedLeft,
      width: clippedRight - clippedLeft,
      visible: true,
    }
  }

  const rowHandleStyle = computed<StyleValue>(() => {
    const { rowRect } = hoverState.value
    const tableRect = getVisibleTableRect()
    if (!rowRect || !tableRect) return { display: 'none' }

    return {
      position: 'fixed',
      top: `${rowRect.top}px`,
      left: `${tableRect.left - 18}px`,
      width: '16px',
      height: `${rowRect.height}px`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      borderRadius: '4px',
      zIndex: 9999,
    }
  })

  const colHandleStyle = computed<StyleValue>(() => {
    const { colRect } = hoverState.value
    const tableRect = getVisibleTableRect()
    if (!colRect || !tableRect) return { display: 'none' }

    const clipped = clipToWrapperBounds(colRect.left, colRect.width)
    if (!clipped.visible || clipped.width < 4) return { display: 'none' }

    return {
      position: 'fixed',
      top: `${tableRect.top - 18}px`,
      left: `${clipped.left}px`,
      width: `${clipped.width}px`,
      height: '16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      borderRadius: '4px',
      zIndex: 9999,
    }
  })

  const addColBarStyle = computed<StyleValue>(() => {
    const tableRect = getVisibleTableRect()
    if (!tableRect) return { display: 'none' }

    return {
      position: 'fixed',
      top: `${tableRect.top}px`,
      left: `${tableRect.right}px`,
      width: '20px',
      height: `${tableRect.height}px`,
      cursor: 'pointer',
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '4px',
      borderLeft: '4px solid transparent',
      backgroundClip: 'padding-box',
      boxSizing: 'border-box',
      color: 'var(--app-text-muted)',
    }
  })

  const addRowBarStyle = computed<StyleValue>(() => {
    const tableRect = getVisibleTableRect()
    if (!tableRect) return { display: 'none' }

    return {
      position: 'fixed',
      top: `${tableRect.bottom}px`,
      left: `${tableRect.left}px`,
      width: `${tableRect.width}px`,
      height: '20px',
      cursor: 'pointer',
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '4px',
      borderTop: '4px solid transparent',
      backgroundClip: 'padding-box',
      boxSizing: 'border-box',
      color: 'var(--app-text-muted)',
    }
  })

  const selectionOverlayStyle = computed<StyleValue>(() => {
    if (!selectionRect.value) return { display: 'none' }

    const clipped = clipToWrapperBounds(selectionRect.value.left, selectionRect.value.width)
    if (!clipped.visible) return { display: 'none' }

    return {
      position: 'fixed',
      top: `${selectionRect.value.top}px`,
      left: `${clipped.left}px`,
      width: `${clipped.width}px`,
      height: `${selectionRect.value.height}px`,
      border: '1px solid var(--app-border-strong)',
      backgroundColor: 'color-mix(in srgb, var(--app-surface-selected) 54%, transparent)',
      pointerEvents: 'none',
      zIndex: 10,
    }
  })

  return {
    rowHandleStyle,
    colHandleStyle,
    addColBarStyle,
    addRowBarStyle,
    selectionOverlayStyle,
  }
}
