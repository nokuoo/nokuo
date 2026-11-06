import type { Editor } from '@tiptap/vue-3'
import {
  applyEditorBackgroundColor,
  applyEditorTextAlignment,
  applyEditorTextColor,
} from '@/components/editor/commands/editor-format-commands'

import {
  addTableAxisAfter,
  addTableAxisBefore,
  canMoveTableAxis,
  clearTableAxisContent,
  clearTableSelection,
  deleteTableAxis,
  deleteWholeTable,
  duplicateTableAxis,
  executeMoveTableAxis,
  fixWholeTable,
  goToAdjacentTableCell,
  mergeOrSplitTableSelection,
  mergeTableSelection,
  setTableVerticalAlignment,
  sortTableColumn,
  sortTableRow,
  splitTableCell,
  toggleTableHeader,
  toggleTableHeaderCell,
  type TableAxisDirection,
  type TableAxisOrientation,
  type TableTextAlignment,
  type TableVerticalAlignment,
} from '../lib/table-actions'
import type { TableMenuActionId, TableMenuType } from './table-menu-descriptors'

export interface TableMenuActionContext {
  editor: Editor
  menuType: TableMenuType
  tablePos: number | null
  rowIndex: number | null
  colIndex: number | null
  closeMenu: () => void
}

export interface TableMenuActionDependencies {
  addTableAxisAfter: typeof addTableAxisAfter
  addTableAxisBefore: typeof addTableAxisBefore
  canMoveTableAxis: typeof canMoveTableAxis
  clearTableAxisContent: typeof clearTableAxisContent
  clearTableSelection: typeof clearTableSelection
  deleteTableAxis: typeof deleteTableAxis
  deleteWholeTable: typeof deleteWholeTable
  duplicateTableAxis: typeof duplicateTableAxis
  executeMoveTableAxis: typeof executeMoveTableAxis
  fixWholeTable: typeof fixWholeTable
  goToAdjacentTableCell: typeof goToAdjacentTableCell
  mergeOrSplitTableSelection: typeof mergeOrSplitTableSelection
  mergeTableSelection: typeof mergeTableSelection
  applyEditorBackgroundColor: typeof applyEditorBackgroundColor
  applyEditorTextAlignment: typeof applyEditorTextAlignment
  applyEditorTextColor: typeof applyEditorTextColor
  setTableVerticalAlignment: typeof setTableVerticalAlignment
  sortTableColumn: typeof sortTableColumn
  sortTableRow: typeof sortTableRow
  splitTableCell: typeof splitTableCell
  toggleTableHeader: typeof toggleTableHeader
  toggleTableHeaderCell: typeof toggleTableHeaderCell
}

const defaultDependencies: TableMenuActionDependencies = {
  addTableAxisAfter,
  addTableAxisBefore,
  canMoveTableAxis,
  clearTableAxisContent,
  clearTableSelection,
  deleteTableAxis,
  deleteWholeTable,
  duplicateTableAxis,
  executeMoveTableAxis,
  fixWholeTable,
  goToAdjacentTableCell,
  mergeOrSplitTableSelection,
  mergeTableSelection,
  applyEditorBackgroundColor,
  applyEditorTextAlignment,
  applyEditorTextColor,
  setTableVerticalAlignment,
  sortTableColumn,
  sortTableRow,
  splitTableCell,
  toggleTableHeader,
  toggleTableHeaderCell,
}

function getAxisOrientation(menuType: TableMenuType): TableAxisOrientation | null {
  if (menuType === 'row') return 'row'
  if (menuType === 'column') return 'column'
  return null
}

function getAxisIndex(context: TableMenuActionContext): number | null {
  if (context.menuType === 'row') return context.rowIndex
  if (context.menuType === 'column') return context.colIndex
  return null
}

function withAxisContext(
  context: TableMenuActionContext,
  callback: (params: {
    tablePos: number
    orientation: TableAxisOrientation
    index: number
  }) => boolean,
): boolean {
  const tablePos = context.tablePos
  const orientation = getAxisOrientation(context.menuType)
  const index = getAxisIndex(context)

  if (tablePos === null || orientation === null || index === null) return false
  return callback({ tablePos, orientation, index })
}

function withExplicitAxis(
  context: TableMenuActionContext,
  orientation: TableAxisOrientation,
  callback: (params: {
    tablePos: number
    index: number
    orientation: TableAxisOrientation
  }) => boolean,
): boolean {
  const tablePos = context.tablePos
  const index = orientation === 'row' ? context.rowIndex : context.colIndex

  if (tablePos === null || index === null) return false
  return callback({ tablePos, orientation, index })
}

export function createTableMenuActionRegistry(
  dependencies: Partial<TableMenuActionDependencies> = {},
) {
  const deps = { ...defaultDependencies, ...dependencies }

  const execute = (actionId: TableMenuActionId, context: TableMenuActionContext): boolean => {
    if (actionId === 'clear') {
      if (context.menuType === 'selection') {
        return context.tablePos !== null
          ? deps.clearTableSelection(context.editor, context.tablePos)
          : false
      }

      return withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.clearTableAxisContent({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'mergeCells') return deps.mergeTableSelection(context.editor)
    if (actionId === 'splitCell') return deps.splitTableCell(context.editor)
    if (actionId === 'mergeOrSplit') return deps.mergeOrSplitTableSelection(context.editor)
    if (actionId === 'toggleHeaderCell') return deps.toggleTableHeaderCell(context.editor)
    if (actionId === 'deleteTable') return deps.deleteWholeTable(context.editor)
    if (actionId === 'fixTables') return deps.fixWholeTable(context.editor)
    if (actionId === 'goToNextCell') return deps.goToAdjacentTableCell(context.editor, 1)
    if (actionId === 'goToPreviousCell') return deps.goToAdjacentTableCell(context.editor, -1)

    if (actionId === 'toggleHeaderRow') {
      return withExplicitAxis(context, 'row', ({ tablePos, orientation, index }) =>
        deps.toggleTableHeader({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'toggleHeaderColumn') {
      return withExplicitAxis(context, 'column', ({ tablePos, orientation, index }) =>
        deps.toggleTableHeader({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'addRowBefore') {
      return withExplicitAxis(context, 'row', ({ tablePos, orientation, index }) =>
        deps.addTableAxisBefore({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'addRowAfter') {
      return withExplicitAxis(context, 'row', ({ tablePos, orientation, index }) =>
        deps.addTableAxisAfter({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'deleteRow') {
      return withExplicitAxis(context, 'row', ({ tablePos, orientation, index }) =>
        deps.deleteTableAxis({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'addColumnBefore') {
      return withExplicitAxis(context, 'column', ({ tablePos, orientation, index }) =>
        deps.addTableAxisBefore({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'addColumnAfter') {
      return withExplicitAxis(context, 'column', ({ tablePos, orientation, index }) =>
        deps.addTableAxisAfter({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'deleteColumn') {
      return withExplicitAxis(context, 'column', ({ tablePos, orientation, index }) =>
        deps.deleteTableAxis({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'addBefore') {
      return withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.addTableAxisBefore({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'addAfter') {
      return withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.addTableAxisAfter({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'delete') {
      return withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.deleteTableAxis({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'duplicate') {
      return withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.duplicateTableAxis({ editor: context.editor, index, orientation, tablePos }),
      )
    }

    if (actionId === 'sortAsc') {
      return context.tablePos !== null && context.colIndex !== null
        ? deps.sortTableColumn(context.editor, context.tablePos, context.colIndex, 'asc')
        : false
    }

    if (actionId === 'sortDesc') {
      return context.tablePos !== null && context.colIndex !== null
        ? deps.sortTableColumn(context.editor, context.tablePos, context.colIndex, 'desc')
        : false
    }

    if (actionId === 'sortRowAsc') {
      return context.tablePos !== null && context.rowIndex !== null
        ? deps.sortTableRow(context.editor, context.tablePos, context.rowIndex, 'asc')
        : false
    }

    if (actionId === 'sortRowDesc') {
      return context.tablePos !== null && context.rowIndex !== null
        ? deps.sortTableRow(context.editor, context.tablePos, context.rowIndex, 'desc')
        : false
    }

    if (actionId.startsWith('color:')) {
      return deps.applyEditorBackgroundColor(context.editor, actionId.slice('color:'.length))
    }

    if (actionId.startsWith('fontColor:')) {
      return deps.applyEditorTextColor(context.editor, actionId.slice('fontColor:'.length))
    }

    if (actionId.startsWith('align:')) {
      return deps.applyEditorTextAlignment(
        context.editor,
        actionId.slice('align:'.length) as TableTextAlignment,
      )
    }

    if (actionId.startsWith('valign:')) {
      return deps.setTableVerticalAlignment(
        context.editor,
        actionId.slice('valign:'.length) as TableVerticalAlignment,
      )
    }

    if (actionId === 'moveUp' || actionId === 'moveDown' || actionId === 'moveLeft' || actionId === 'moveRight') {
      return withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.executeMoveTableAxis({
          editor: context.editor,
          index,
          orientation,
          direction: actionId.replace('move', '').toLowerCase() as TableAxisDirection,
          tablePos,
        }),
      )
    }

    return false
  }

  const isDisabled = (actionId: TableMenuActionId, context: TableMenuActionContext): boolean => {
    if (actionId === 'moveUp' || actionId === 'moveDown' || actionId === 'moveLeft' || actionId === 'moveRight') {
      return !withAxisContext(context, ({ tablePos, orientation, index }) =>
        deps.canMoveTableAxis({
          editor: context.editor,
          index,
          orientation,
          direction: actionId.replace('move', '').toLowerCase() as TableAxisDirection,
          tablePos,
        }),
      )
    }

    return false
  }

  return {
    execute,
    isDisabled,
  }
}
