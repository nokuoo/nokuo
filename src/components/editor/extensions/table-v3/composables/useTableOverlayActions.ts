import type { ComputedRef, Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'

import { selectColumn, selectRow } from '../lib/utils'
import { addTableAxisAtEnd } from '../lib/table-actions'
import type { TableHoverState } from '../types'
import {
  type TableMenuActionId,
  type TableMenuSubmenuType,
} from '../menu/table-menu-descriptors'
import {
  createTableMenuActionRegistry,
  type TableMenuActionContext,
} from '../menu/table-menu-action-registry'
import type { TableOverlayMenuState } from './useTableOverlayMenu'

interface UseTableOverlayActionsOptions {
  editor: Editor
  hoverState: ComputedRef<TableHoverState>
  menuState: Ref<TableOverlayMenuState>
  closeMenu: () => void
}

export function useTableOverlayActions(options: UseTableOverlayActionsOptions) {
  const { editor, hoverState, menuState, closeMenu } = options
  const menuActionRegistry = createTableMenuActionRegistry()

  const handleRowClick = (e: MouseEvent) => {
    const { tablePos, rowIndex } = hoverState.value
    if (tablePos !== null && rowIndex !== null) {
      selectRow(editor, tablePos, rowIndex)
      menuState.value = {
        visible: true,
        type: 'row',
        x: e.clientX,
        y: e.clientY + 10,
        targetIndex: rowIndex,
        tablePos,
      }
    }
  }

  const handleColClick = (e: MouseEvent) => {
    const { tablePos, colIndex } = hoverState.value
    if (tablePos !== null && colIndex !== null) {
      selectColumn(editor, tablePos, colIndex)
      menuState.value = {
        visible: true,
        type: 'column',
        x: e.clientX,
        y: e.clientY + 10,
        targetIndex: colIndex,
        tablePos,
      }
    }
  }

  const handleRowContextMenu = (e: MouseEvent) => {
    const { rowIndex, tablePos } = hoverState.value
    if (rowIndex === null) return
    if (tablePos !== null) selectRow(editor, tablePos, rowIndex)
    menuState.value = {
      visible: true,
      type: 'row',
      x: e.clientX,
      y: e.clientY,
      targetIndex: rowIndex,
      tablePos,
    }
  }

  const handleColContextMenu = (e: MouseEvent) => {
    const { colIndex, tablePos } = hoverState.value
    if (colIndex === null) return
    if (tablePos !== null) selectColumn(editor, tablePos, colIndex)
    menuState.value = {
      visible: true,
      type: 'column',
      x: e.clientX,
      y: e.clientY,
      targetIndex: colIndex,
      tablePos,
    }
  }

  const handleSelectionHandleClick = (e: MouseEvent) => {
    let tablePos: number | null = null
    const { $from } = editor.state.selection
    for (let d = $from.depth; d > 0; d--) {
      if ($from.node(d).type.name === 'table') {
        tablePos = $from.before(d)
        break
      }
    }
    if (tablePos === null) {
      tablePos = hoverState.value.tablePos
    }
    menuState.value = {
      visible: !menuState.value.visible,
      type: 'selection',
      x: e.clientX + 10,
      y: e.clientY,
      targetIndex: -1,
      tablePos,
    }
  }

  const addColumn = () => {
    const tablePos = hoverState.value.tablePos
    if (tablePos === null) return
    addTableAxisAtEnd(editor, 'column', tablePos)
    closeMenu()
  }

  const addRow = () => {
    const tablePos = hoverState.value.tablePos
    if (tablePos === null) return
    addTableAxisAtEnd(editor, 'row', tablePos)
    closeMenu()
  }

  const resolveMenuContext = (): TableMenuActionContext => ({
    editor,
    menuType: menuState.value.type ?? 'selection',
    tablePos: menuState.value.visible && menuState.value.tablePos !== null
      ? menuState.value.tablePos
      : hoverState.value.tablePos,
    rowIndex: menuState.value.visible && menuState.value.type === 'row'
      ? menuState.value.targetIndex
      : hoverState.value.rowIndex,
    colIndex: menuState.value.visible && menuState.value.type === 'column'
      ? menuState.value.targetIndex
      : hoverState.value.colIndex,
    closeMenu,
  })

  const isActionDisabled = (actionId: TableMenuActionId): boolean => {
    if (!menuState.value.type) return false
    return menuActionRegistry.isDisabled(actionId, resolveMenuContext())
  }

  const handleDescriptorAction = (actionId: TableMenuActionId) => {
    if (isActionDisabled(actionId)) return
    const executed = menuActionRegistry.execute(actionId, resolveMenuContext())
    if (executed) closeMenu()
  }

  const handlePaletteAction = (submenuType: TableMenuSubmenuType, value: string) => {
    if (submenuType !== 'color' && submenuType !== 'fontColor') return
    handleDescriptorAction(`${submenuType}:${value}` as TableMenuActionId)
  }

  return {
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
  }
}
