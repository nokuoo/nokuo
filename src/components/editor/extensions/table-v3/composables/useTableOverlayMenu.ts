import { computed, ref, type StyleValue } from 'vue'
import type { TableMenuSubmenuType, TableMenuType } from '../menu/table-menu-descriptors'

const MENU_VIEWPORT_PADDING = 12

const SUBMENU_ESTIMATED_HEIGHT: Record<TableMenuSubmenuType, number> = {
  color: 78,
  fontColor: 78,
  align: 218,
  headers: 108,
  rowOps: 108,
  colOps: 108,
  tableOps: 76,
}

export interface TableOverlayMenuState {
  visible: boolean
  type: TableMenuType | null
  x: number
  y: number
  targetIndex: number
  tablePos: number | null
}

export function useTableOverlayMenu() {
  const menuState = ref<TableOverlayMenuState>({
    visible: false,
    type: null,
    x: 0,
    y: 0,
    targetIndex: -1,
    tablePos: null,
  })

  const menuSize = ref({ width: 160, height: 320 })

  const submenuState = ref({
    visible: false,
    type: null as TableMenuSubmenuType | null,
  })
  const submenuAnchorRect = ref<{ top: number; height: number } | null>(null)
  const submenuCloseTimer = ref<number | null>(null)

  const submenuOffsetY = computed(() => {
    const type = submenuState.value.type
    const anchorRect = submenuAnchorRect.value
    if (!submenuState.value.visible || !type || !anchorRect) return 0

    const estimatedHeight = SUBMENU_ESTIMATED_HEIGHT[type]
    const submenuTop = anchorRect.top - 4
    const overflow = submenuTop + estimatedHeight + MENU_VIEWPORT_PADDING - window.innerHeight

    if (overflow <= 0) return 0
    return -Math.min(overflow, Math.max(0, submenuTop - MENU_VIEWPORT_PADDING))
  })

  const menuStyle = computed<StyleValue>(() => {
    const width = menuSize.value.width
    const height = menuSize.value.height
    let x = menuState.value.x
    let y = menuState.value.y

    const spaceBelow = window.innerHeight - y - MENU_VIEWPORT_PADDING
    const spaceAbove = y - MENU_VIEWPORT_PADDING

    if (spaceBelow < height && spaceAbove > spaceBelow) {
      y = Math.max(MENU_VIEWPORT_PADDING, y - height - 8)
    }

    x = Math.max(MENU_VIEWPORT_PADDING, Math.min(x, window.innerWidth - width - MENU_VIEWPORT_PADDING))
    y = Math.max(MENU_VIEWPORT_PADDING, Math.min(y, window.innerHeight - height - MENU_VIEWPORT_PADDING))

    return {
      position: 'fixed',
      top: `${y}px`,
      left: `${x}px`,
      backgroundColor: 'var(--app-surface-elevated)',
      border: '1px solid var(--app-border)',
      boxShadow: 'var(--app-shadow-popover)',
      borderRadius: '6px',
      padding: '4px 0',
      zIndex: 10000,
      minWidth: '160px',
      overflow: 'visible',
      fontSize: '14px',
      fontFamily: 'sans-serif',
      '--submenu-offset-y': `${submenuOffsetY.value}px`,
    }
  })

  const submenuOpensLeft = computed(() => {
    const menuWidth = menuSize.value.width || 160
    const submenuWidth = 180
    return menuState.value.x + menuWidth + submenuWidth + MENU_VIEWPORT_PADDING > window.innerWidth
  })

  const cancelSubmenuClose = () => {
    if (submenuCloseTimer.value !== null) {
      window.clearTimeout(submenuCloseTimer.value)
      submenuCloseTimer.value = null
    }
  }

  const closeSubmenu = () => {
    cancelSubmenuClose()
    submenuAnchorRect.value = null
    submenuState.value = { visible: false, type: null }
  }

  const closeMenu = () => {
    cancelSubmenuClose()
    menuState.value.visible = false
    submenuState.value.visible = false
  }

  const scheduleCloseSubmenu = () => {
    cancelSubmenuClose()
    submenuCloseTimer.value = window.setTimeout(() => {
      closeSubmenu()
    }, 120)
  }

  const openSubmenu = (type: TableMenuSubmenuType, event?: MouseEvent) => {
    cancelSubmenuClose()
    const target = event?.currentTarget as HTMLElement | null | undefined
    const rect = target?.getBoundingClientRect()
    submenuAnchorRect.value = rect
      ? { top: rect.top, height: rect.height }
      : null
    submenuState.value = { visible: true, type }
  }

  return {
    menuState,
    menuSize,
    menuStyle,
    submenuOpensLeft,
    submenuState,
    openSubmenu,
    cancelSubmenuClose,
    scheduleCloseSubmenu,
    closeMenu,
  }
}
