import { computed } from 'vue'
import { useEventListener } from '@/hooks/use-event-listener'
import type { Editor } from '@tiptap/vue-3'

import { clearTableHoverState, getTableHoverState } from './useTableHoverStore'
import { useTableKeyboardHoverTracking } from './useTableKeyboardHoverTracking'
import { useTableOverlayActions } from './useTableOverlayActions'
import { useTableOverlayGeometry } from './useTableOverlayGeometry'
import { useTableOverlayMenu } from './useTableOverlayMenu'
import { useTableSelectionOverlay } from './useTableSelectionOverlay'

export function useTableOverlayState(props: { editor: Editor }) {
  const editor = props.editor
  const hoverState = computed(() => getTableHoverState(editor))

  const {
    selectionRect,
    showSelectionOverlay,
    updateSelectionState,
  } = useTableSelectionOverlay(editor)

  const {
    rowHandleStyle,
    colHandleStyle,
    addColBarStyle,
    addRowBarStyle,
    selectionOverlayStyle,
  } = useTableOverlayGeometry(hoverState, selectionRect)

  const {
    menuState,
    menuSize,
    menuStyle,
    submenuOpensLeft,
    submenuState,
    openSubmenu,
    cancelSubmenuClose,
    scheduleCloseSubmenu,
    closeMenu,
  } = useTableOverlayMenu()

  const isRowActive = computed(() =>
    menuState.value.visible &&
    menuState.value.type === 'row' &&
    menuState.value.targetIndex === hoverState.value.rowIndex,
  )

  const isColActive = computed(() =>
    menuState.value.visible &&
    menuState.value.type === 'column' &&
    menuState.value.targetIndex === hoverState.value.colIndex,
  )

  const hideTableControls = () => {
    clearTableHoverState(editor)
    menuState.value.visible = false
    submenuState.value.visible = false
  }

  const handleScrollOrResize = (event?: Event) => {
    const target = event?.target
    if (target instanceof Element && target.closest('.tableWrapper')) {
      updateSelectionState()
      return
    }
    hideTableControls()
    updateSelectionState()
  }

  const handleClickOutside = () => {
    if (menuState.value.visible) {
      menuState.value.visible = false
      submenuState.value.visible = false
    }
  }

  useEventListener('scroll', handleScrollOrResize, window, { capture: true })
  useEventListener('resize', handleScrollOrResize, window)
  useEventListener('click', handleClickOutside, window)
  useTableKeyboardHoverTracking(editor, updateSelectionState)

  const {
    handleRowClick,
    handleColClick,
    handleRowContextMenu,
    handleColContextMenu,
    handleSelectionHandleClick,
    handleDescriptorAction,
    handlePaletteAction,
    isActionDisabled,
    addColumn,
    addRow,
  } = useTableOverlayActions({
    editor,
    hoverState,
    menuState,
    closeMenu,
  })

  return {
    hoverState,
    selectionRect,
    showSelectionOverlay,
    selectionOverlayStyle,
    isRowActive,
    isColActive,
    rowHandleStyle,
    colHandleStyle,
    addColBarStyle,
    addRowBarStyle,
    menuState,
    menuSize,
    menuStyle,
    submenuOpensLeft,
    submenuState,
    handleRowClick,
    handleColClick,
    handleRowContextMenu,
    handleColContextMenu,
    handleSelectionHandleClick,
    handleDescriptorAction,
    handlePaletteAction,
    isActionDisabled,
    openSubmenu,
    cancelSubmenuClose,
    scheduleCloseSubmenu,
    closeMenu,
    addColumn,
    addRow,
  }
}
