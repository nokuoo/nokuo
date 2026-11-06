/**
 * table-actions.ts - 表格动作统一入口
 *
 * 目标：
 * - 生产路径只通过这里暴露的动作函数执行表格编辑
 * - 不再依赖 legacy `tableHandleExtension` 作为能力门禁
 * - 所有动作的 canExecute / execute 逻辑保持一致
 */

import type { Editor } from '@tiptap/vue-3'
import { Fragment } from '@tiptap/pm/model'
import {
  CellSelection,
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  cellAround,
  columnIsHeader,
  deleteColumn,
  deleteRow,
  deleteTable as pmDeleteTable,
  fixTables,
  goToNextCell,
  mergeCells,
  rowIsHeader,
  selectedRect,
  splitCell,
  toggleHeader,
  TableMap,
} from '@tiptap/pm/tables'
import { TABLE_CONTENT_GUARD_BYPASS_META } from './table-cell-guards'

import {
  EMPTY_CELL_WIDTH,
  RESIZE_MIN_WIDTH,
  cellsOverlapRectangle,
  fitTableToAvailableWidth,
  getIndexCoordinates,
  getRowOrColumnCells,
  getTable,
  getTableSelectionType,
  isCellEmpty,
  isSelectionInCell,
  selectCellsByCoords,
  updateSelectionAfterAction,
} from './tiptap-table-utils'

export type TableAxisOrientation = 'row' | 'column'
export type TableAxisDirection = 'up' | 'down' | 'left' | 'right'
export type TableAxisSide = 'before' | 'after'
export type TableTextAlignment = 'left' | 'center' | 'right' | 'justify'
export type TableVerticalAlignment = 'top' | 'middle' | 'bottom'

const DEFAULT_CELL_ATTRS = {
  backgroundColor: null,
  verticalAlign: null,
  textAlign: null,
  nodeVerticalAlign: null,
  nodeTextAlign: null,
}

function isTableActionEnabled(editor: Editor | null | undefined): editor is Editor {
  return Boolean(editor && editor.isEditable)
}

function hasMergedCells(table: { map: TableMap }): boolean {
  return new Set(table.map.map).size !== table.map.width * table.map.height
}

function isHeaderAxis(
  table: { map: TableMap; node: any },
  orientation: TableAxisOrientation,
  index: number,
): boolean {
  try {
    return orientation === 'row'
      ? rowIsHeader(table.map, table.node, index)
      : columnIsHeader(table.map, table.node, index)
  } catch {
    return false
  }
}

function ensureAxisSelection(
  editor: Editor,
  tablePos: number,
  index: number,
  orientation: TableAxisOrientation,
): boolean {
  const coords = getIndexCoordinates({ editor, index, orientation, tablePos })
  if (!coords || coords.length === 0) return false

  selectCellsByCoords(editor, tablePos, coords, {
    mode: 'dispatch',
    dispatch: editor.view.dispatch.bind(editor.view),
  })

  return true
}

function moveArrayItem<T>(items: T[], from: number, to: number): T[] | null {
  if (from === to) return [...items]
  if (from < 0 || to < 0 || from >= items.length || to >= items.length) return null

  const nextItems = [...items]
  const [movedItem] = nextItems.splice(from, 1)
  if (movedItem === undefined) return null

  nextItems.splice(to, 0, movedItem)
  return nextItems
}

function moveTableRowsNode(tableNode: any, from: number, to: number) {
  const rows = Array.from({ length: tableNode.childCount }, (_, rowIndex) => tableNode.child(rowIndex))
  const nextRows = moveArrayItem(rows, from, to)
  if (!nextRows) return null

  return tableNode.copy(Fragment.from(nextRows))
}

function moveTableColumnsNode(tableNode: any, from: number, to: number) {
  const nextRows = Array.from({ length: tableNode.childCount }, (_, rowIndex) => {
    const rowNode = tableNode.child(rowIndex)
    const expandedColumns: Array<{ cell: any; isStart: boolean }> = []

    rowNode.forEach((cell: any) => {
      const colspan = cell.attrs.colspan || 1
      for (let colOffset = 0; colOffset < colspan; colOffset += 1) {
        expandedColumns.push({
          cell,
          isStart: colOffset === 0,
        })
      }
    })

    const movedColumns = moveArrayItem(expandedColumns, from, to)
    if (!movedColumns) return null

    const rebuiltCells = movedColumns
      .filter((column) => column.isStart)
      .map((column) => column.cell)

    return rowNode.copy(Fragment.from(rebuiltCells))
  })

  if (nextRows.some((rowNode) => rowNode === null)) return null

  return tableNode.copy(Fragment.from(nextRows))
}

function setAxisSelectionOnTransaction(
  tr: any,
  tablePos: number,
  tableNode: any,
  orientation: TableAxisOrientation,
  index: number,
) {
  const map = TableMap.get(tableNode)
  const tableStart = tablePos + 1

  if (orientation === 'row') {
    const startCellPos = tableStart + map.positionAt(index, 0, tableNode)
    const endCellPos = tableStart + map.positionAt(index, map.width - 1, tableNode)
    tr.setSelection(CellSelection.create(tr.doc, startCellPos, endCellPos))
    return
  }

  const startCellPos = tableStart + map.positionAt(0, index, tableNode)
  const endCellPos = tableStart + map.positionAt(map.height - 1, index, tableNode)
  tr.setSelection(CellSelection.create(tr.doc, startCellPos, endCellPos))
}

function clearCellContent(
  tr: any,
  cellNode: any,
  cellPos: number,
  resetAttrs: boolean,
) {
  const from = cellPos + 1
  const to = cellPos + cellNode.nodeSize - 1

  if (from < to) {
    tr.replaceWith(from, to, Fragment.from(cellNode.type.schema.nodes.paragraph.create()))
  }

  if (resetAttrs) {
    tr.setNodeMarkup(cellPos, null, {
      ...cellNode.attrs,
      ...DEFAULT_CELL_ATTRS,
    })
  }
}

// ---------------------------------------------------------------------------
// Move
// ---------------------------------------------------------------------------

export interface CanMoveParams {
  editor: Editor
  index: number
  orientation: TableAxisOrientation
  direction: TableAxisDirection
  /** table 节点在 document 中的绝对位置 */
  tablePos: number
}

export function canMoveTableAxis(params: CanMoveParams): boolean {
  const { editor, index, orientation, direction, tablePos } = params

  if (!isTableActionEnabled(editor)) return false

  try {
    const table = getTable(editor, tablePos)
    if (!table) return false

    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const { orientation: finalOrientation, index: finalIndex } = selectionType
    if (
      (finalOrientation === 'row' && (direction === 'left' || direction === 'right')) ||
      (finalOrientation === 'column' && (direction === 'up' || direction === 'down'))
    ) {
      return false
    }

    if (isHeaderAxis(table, finalOrientation, finalIndex)) return false

    const targetIndex =
      finalOrientation === 'row'
        ? direction === 'up'
          ? finalIndex - 1
          : finalIndex + 1
        : direction === 'left'
          ? finalIndex - 1
          : finalIndex + 1

    const maxIndex = finalOrientation === 'row' ? table.map.height : table.map.width
    if (targetIndex < 0 || targetIndex >= maxIndex) return false

    const sourceCoords = getIndexCoordinates({
      editor,
      index: finalIndex,
      orientation: finalOrientation,
      tablePos,
    })
    const targetCoords = getIndexCoordinates({
      editor,
      index: targetIndex,
      orientation: finalOrientation,
      tablePos,
    })
    if (!sourceCoords || !targetCoords) return false

    const sourceSelection = selectCellsByCoords(editor, table.pos, sourceCoords, { mode: 'state' })
    const targetSelection = selectCellsByCoords(editor, table.pos, targetCoords, { mode: 'state' })
    if (!sourceSelection || !targetSelection) return false

    const sourceRect = selectedRect(sourceSelection)
    const targetRect = selectedRect(targetSelection)

    if (
      cellsOverlapRectangle(table.map, sourceRect) &&
      cellsOverlapRectangle(table.map, targetRect)
    ) {
      return false
    }

    return true
  } catch {
    return false
  }
}

export interface ExecuteMoveParams {
  editor: Editor
  index: number
  orientation: TableAxisOrientation
  direction: TableAxisDirection
  /** table 节点在 document 中的绝对位置 */
  tablePos: number
}

export function executeMoveTableAxis(params: ExecuteMoveParams): boolean {
  const { editor, index, orientation, direction, tablePos } = params

  if (!canMoveTableAxis(params)) return false

  try {
    const table = getTable(editor, tablePos)
    if (!table) return false

    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const { orientation: finalOrientation, index: from } = selectionType
    const delta: Record<TableAxisDirection, number> = {
      up: -1,
      down: 1,
      left: -1,
      right: 1,
    }
    const to = from + delta[direction]
    const tableNode = editor.state.doc.nodeAt(tablePos)
    if (!tableNode || tableNode.type.name !== 'table') return false

    // `TableV3` 当前与 PM 自带 move command 的组合会出现“返回 true 但文档不变”。
    // 这里直接按 table 结构重排节点，同时沿用 canMove 中的 merged-cell 边界校验。
    const movedTableNode =
      finalOrientation === 'row'
        ? moveTableRowsNode(tableNode, from, to)
        : moveTableColumnsNode(tableNode, from, to)

    if (!movedTableNode) return false

    const tr = editor.state.tr.replaceWith(
      tablePos,
      tablePos + tableNode.nodeSize,
      movedTableNode,
    )
    tr.setMeta(TABLE_CONTENT_GUARD_BYPASS_META, true)
    setAxisSelectionOnTransaction(tr, tablePos, movedTableNode, finalOrientation, to)
    editor.view.dispatch(tr)
    return true
  } catch (error) {
    console.error('Error moving table row/column:', error)
    return false
  }
}

// ---------------------------------------------------------------------------
// Add
// ---------------------------------------------------------------------------

export interface AddTableAxisParams {
  editor: Editor
  index?: number
  orientation: TableAxisOrientation
  side?: TableAxisSide
  tablePos: number
}

export function canAddTableAxis(params: AddTableAxisParams): boolean {
  const { editor, index, orientation, tablePos } = params
  const side = params.side ?? 'after'
  if (!isTableActionEnabled(editor)) return false

  const table = getTable(editor, tablePos)
  if (!table) return false

  const resolvedIndex =
    typeof index === 'number'
      ? index
      : orientation === 'row'
        ? side === 'before'
          ? 0
          : table.map.height - 1
        : side === 'before'
          ? 0
          : table.map.width - 1

  const selectionType = getTableSelectionType(editor, resolvedIndex, orientation, tablePos)
  if (!selectionType) return false

  if (side === 'before' && isHeaderAxis(table, selectionType.orientation, selectionType.index)) {
    return false
  }

  return true
}

export function addTableAxisBefore(params: AddTableAxisParams): boolean {
  return addTableAxis({ ...params, side: 'before' })
}

export function addTableAxisAfter(params: AddTableAxisParams): boolean {
  return addTableAxis({ ...params, side: 'after' })
}

export function addTableAxis(params: AddTableAxisParams): boolean {
  if (!canAddTableAxis(params)) return false

  const { editor, index, orientation, tablePos } = params
  const side = params.side ?? 'after'
  try {
    const table = getTable(editor, tablePos)
    if (!table) return false

    const resolvedIndex =
      typeof index === 'number'
        ? index
        : orientation === 'row'
          ? side === 'before'
            ? 0
            : table.map.height - 1
          : side === 'before'
            ? 0
            : table.map.width - 1

    const selectionType = getTableSelectionType(editor, resolvedIndex, orientation, tablePos)
    if (!selectionType) return false

    const isRow = selectionType.orientation === 'row'
    const addOperation = isRow
      ? side === 'before'
        ? addRowBefore
        : addRowAfter
      : side === 'before'
        ? addColumnBefore
        : addColumnAfter

    const dispatch = editor.view.dispatch.bind(editor.view)

    if (!(editor.state.selection instanceof CellSelection)) {
      if (!ensureAxisSelection(editor, table.pos, selectionType.index, selectionType.orientation)) {
        return false
      }
    }

    const success = addOperation(editor.state, dispatch)

    if (success) {
      const newIndex = side === 'before' ? selectionType.index : selectionType.index + 1
      updateSelectionAfterAction(editor, selectionType.orientation, newIndex, tablePos)
      if (selectionType.orientation === 'column') {
        fitTableToAvailableWidth(editor, tablePos, RESIZE_MIN_WIDTH)
      }
    }

    return success
  } catch (error) {
    console.error('Error adding table row/column:', error)
    return false
  }
}

export function addTableAxisAtEnd(
  editor: Editor,
  orientation: TableAxisOrientation,
  tablePos: number,
): boolean {
  const table = getTable(editor, tablePos)
  if (!table) return false

  const index = orientation === 'row' ? table.map.height - 1 : table.map.width - 1
  return addTableAxis({
    editor,
    index,
    orientation,
    side: 'after',
    tablePos,
  })
}

// ---------------------------------------------------------------------------
// Duplicate
// ---------------------------------------------------------------------------

export interface DuplicateTableAxisParams {
  editor: Editor
  index?: number
  orientation: TableAxisOrientation
  tablePos: number
}

export function canDuplicateTableAxis(params: DuplicateTableAxisParams): boolean {
  const { editor, index, orientation, tablePos } = params
  if (!isTableActionEnabled(editor)) return false

  try {
    const table = getTable(editor, tablePos)
    if (!table) return false

    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const cells = getRowOrColumnCells(editor, selectionType.index, selectionType.orientation, tablePos)
    return cells.cells.length > 0 && cells.mergedCells.length === 0
  } catch {
    return false
  }
}

export function duplicateTableAxis(params: DuplicateTableAxisParams): boolean {
  if (!canDuplicateTableAxis(params)) return false

  const { editor, index, orientation, tablePos } = params

  try {
    const table = getTable(editor, tablePos)
    if (!table) return false

    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const originalCells = getRowOrColumnCells(
      editor,
      selectionType.index,
      selectionType.orientation,
      tablePos,
    )
    if (originalCells.cells.length === 0) return false

    const dispatch = editor.view.dispatch.bind(editor.view)
    const addOperation =
      selectionType.orientation === 'row' ? addRowAfter : addColumnAfter

    if (!(editor.state.selection instanceof CellSelection)) {
      if (
        !ensureAxisSelection(
          editor,
          table.pos,
          selectionType.index,
          selectionType.orientation,
        )
      ) {
        return false
      }
    }

    const addSuccess = addOperation(editor.state, dispatch)

    if (!addSuccess) return false

    const newAxisCells = getRowOrColumnCells(
      editor,
      selectionType.index + 1,
      selectionType.orientation,
      tablePos,
    )
    if (newAxisCells.cells.length === 0) return false

    const { state, view } = editor
    const tr = state.tr

    const cellsToReplace = [...newAxisCells.cells].reverse()
    const sourceCells = [...originalCells.cells].reverse()

    cellsToReplace.forEach((newCell, reverseIndex) => {
      const originalCell = sourceCells[reverseIndex]
      if (!newCell?.node || !originalCell?.node) return

      const duplicatedCell = newCell.node.type.create(
        { ...originalCell.node.attrs },
        originalCell.node.content,
        originalCell.node.marks,
      )

      const cellEnd = newCell.pos + newCell.node.nodeSize
      tr.replaceWith(newCell.pos, cellEnd, duplicatedCell)
    })

    if (tr.docChanged) {
      view.dispatch(tr)
      updateSelectionAfterAction(editor, selectionType.orientation, selectionType.index + 1, tablePos)
      if (selectionType.orientation === 'column') {
        fitTableToAvailableWidth(editor, tablePos, RESIZE_MIN_WIDTH)
      }
      return true
    }

    return false
  } catch (error) {
    console.error('Error duplicating row/column:', error)
    return false
  }
}

// ---------------------------------------------------------------------------
// Delete row / column / table
// ---------------------------------------------------------------------------

export interface DeleteTableAxisParams {
  editor: Editor
  index?: number
  orientation: TableAxisOrientation
  tablePos: number
}

export function canDeleteTableAxis(params: DeleteTableAxisParams): boolean {
  const { editor, index, orientation, tablePos } = params
  if (!isTableActionEnabled(editor)) return false

  const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
  return Boolean(selectionType && getTable(editor, tablePos))
}

export function deleteTableAxis(params: DeleteTableAxisParams): boolean {
  if (!canDeleteTableAxis(params)) return false

  const { editor, index, orientation, tablePos } = params

  try {
    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const deleteOperation = selectionType.orientation === 'row' ? deleteRow : deleteColumn
    const dispatch = editor.view.dispatch.bind(editor.view)

    if (!(editor.state.selection instanceof CellSelection)) {
      if (
        !ensureAxisSelection(
          editor,
          tablePos,
          selectionType.index,
          selectionType.orientation,
        )
      ) {
        return false
      }
    }

    return deleteOperation(editor.state, dispatch)
  } catch (error) {
    console.error('Error deleting table row/column:', error)
    return false
  }
}

export function deleteWholeTable(editor: Editor): boolean {
  if (!isTableActionEnabled(editor)) return false
  return pmDeleteTable(editor.state, editor.view.dispatch)
}

export function canDeleteWholeTable(editor: Editor): boolean {
  return isTableActionEnabled(editor) && pmDeleteTable(editor.state)
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

export interface ToggleTableHeaderParams {
  editor: Editor
  index?: number
  orientation: TableAxisOrientation
  tablePos: number
}

export function canToggleTableHeader(params: ToggleTableHeaderParams): boolean {
  const { editor, index, orientation, tablePos } = params
  if (!isTableActionEnabled(editor)) return false

  const table = getTable(editor, tablePos)
  if (!table) return false

  const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
  if (!selectionType) return false

  return selectionType.index === 0
}

export function toggleTableHeader(params: ToggleTableHeaderParams): boolean {
  if (!canToggleTableHeader(params)) return false

  const { editor, index, orientation, tablePos } = params

  try {
    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const isRow = selectionType.orientation === 'row'
    const dispatch = editor.view.dispatch.bind(editor.view)

    if (editor.state.selection instanceof CellSelection) {
      return isRow
        ? editor.chain().focus().toggleHeaderRow().run()
        : editor.chain().focus().toggleHeaderColumn().run()
    }

    if (
      !ensureAxisSelection(
        editor,
        tablePos,
        selectionType.index,
        selectionType.orientation,
      )
    ) {
      return false
    }

    return isRow
      ? toggleHeader('row')(editor.state, dispatch)
      : toggleHeader('column')(editor.state, dispatch)
  } catch {
    return false
  }
}

export function canToggleTableHeaderCell(editor: Editor): boolean {
  return isTableActionEnabled(editor) && isSelectionInCell(editor.state)
}

export function toggleTableHeaderCell(editor: Editor): boolean {
  if (!canToggleTableHeaderCell(editor)) return false
  return editor.chain().focus().toggleHeaderCell().run()
}

// ---------------------------------------------------------------------------
// Merge / split / mergeOrSplit
// ---------------------------------------------------------------------------

export function canMergeTableSelection(editor: Editor): boolean {
  return isTableActionEnabled(editor) && mergeCells(editor.state)
}

export function mergeTableSelection(editor: Editor): boolean {
  if (!canMergeTableSelection(editor)) return false
  return mergeCells(editor.state, editor.view.dispatch)
}

export function canSplitTableCell(editor: Editor): boolean {
  return isTableActionEnabled(editor) && splitCell(editor.state)
}

export function splitTableCell(editor: Editor): boolean {
  if (!canSplitTableCell(editor)) return false
  return splitCell(editor.state, editor.view.dispatch)
}

export function canMergeOrSplitTableSelection(editor: Editor): boolean {
  return canMergeTableSelection(editor) || canSplitTableCell(editor)
}

export function mergeOrSplitTableSelection(editor: Editor): boolean {
  if (canMergeTableSelection(editor)) return mergeTableSelection(editor)
  if (canSplitTableCell(editor)) return splitTableCell(editor)
  return false
}

// ---------------------------------------------------------------------------
// Clear
// ---------------------------------------------------------------------------

export interface ClearTableSelectionOptions {
  resetAttrs?: boolean
}

export function canClearTableSelection(editor: Editor, tablePos?: number): boolean {
  if (!isTableActionEnabled(editor)) return false

  const selection = editor.state.selection

  if (selection instanceof CellSelection) {
    let hasContent = false
    selection.forEachCell((cell) => {
      if (!isCellEmpty(cell)) {
        hasContent = true
      }
    })
    return hasContent
  }

  const cell = cellAround(selection.$anchor)
  if (!cell) return false

  const cellNode = editor.state.doc.nodeAt(cell.pos)
  return cellNode ? !isCellEmpty(cellNode) : false
}

export function clearTableSelection(
  editor: Editor,
  tablePos?: number,
  options: ClearTableSelectionOptions = {},
): boolean {
  if (!isTableActionEnabled(editor)) return false
  if (tablePos !== undefined && !getTable(editor, tablePos)) return false

  const resetAttrs = options.resetAttrs ?? false
  const { selection } = editor.state
  const tr = editor.state.tr

  if (selection instanceof CellSelection) {
    const cells: { pos: number; size: number; node: any }[] = []
    selection.forEachCell((node, pos) => {
      if (node.content.size > 0 || resetAttrs) {
        cells.push({ pos, size: node.content.size, node })
      }
    })

    cells.sort((a, b) => b.pos - a.pos)
    cells.forEach(({ pos, node }) => {
      clearCellContent(tr, node, pos, resetAttrs)
    })

    if (tr.docChanged) {
      editor.view.dispatch(tr)
      return true
    }

    return false
  }

  const cell = cellAround(selection.$anchor)
  if (!cell) return false

  const cellNode = editor.state.doc.nodeAt(cell.pos)
  if (!cellNode) return false

  clearCellContent(tr, cellNode, cell.pos, resetAttrs)
  if (tr.docChanged) {
    editor.view.dispatch(tr)
    return true
  }

  return false
}

export interface ClearTableAxisParams {
  editor: Editor
  index?: number
  orientation: TableAxisOrientation
  tablePos: number
  resetAttrs?: boolean
}

export function canClearTableAxisContent(params: ClearTableAxisParams): boolean {
  const { editor, index, orientation, tablePos } = params
  if (!isTableActionEnabled(editor)) return false

  const table = getTable(editor, tablePos)
  if (!table) return false

  const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
  if (!selectionType) return false

  const cellData = getRowOrColumnCells(
    editor,
    selectionType.index,
    selectionType.orientation,
    tablePos,
  )

  return cellData.cells.some((cell) => cell.node && !isCellEmpty(cell.node))
}

export function clearTableAxisContent(params: ClearTableAxisParams): boolean {
  if (!canClearTableAxisContent(params)) return false

  const { editor, index, orientation, tablePos, resetAttrs = false } = params

  try {
    const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
    if (!selectionType) return false

    const cellData = getRowOrColumnCells(
      editor,
      selectionType.index,
      selectionType.orientation,
      tablePos,
    )
    const cellsToProcess = [...cellData.cells].reverse()
    const tr = editor.state.tr

    cellsToProcess.forEach((cellInfo) => {
      if (!cellInfo.node || isCellEmpty(cellInfo.node)) return
      clearCellContent(tr, cellInfo.node, cellInfo.pos, resetAttrs)
    })

    if (tr.docChanged) {
      editor.view.dispatch(tr)
      return true
    }

    return false
  } catch (error) {
    console.error(`Error clearing ${orientation} content:`, error)
    return false
  }
}

// ---------------------------------------------------------------------------
// Sort
// ---------------------------------------------------------------------------

export function canSortTableColumn(
  editor: Editor,
  tablePos: number,
  colIndex: number,
  _direction: 'asc' | 'desc',
): boolean {
  if (!isTableActionEnabled(editor)) return false

  const table = getTable(editor, tablePos)
  if (!table) return false

  const selectionType = getTableSelectionType(editor, colIndex, 'column', tablePos)
  if (!selectionType) return false

  if (table.map.width <= 1 || table.map.height <= 1) return false
  if (hasMergedCells(table)) return false

  return true
}

export function sortTableColumn(
  editor: Editor,
  tablePos: number,
  colIndex: number,
  direction: 'asc' | 'desc',
): boolean {
  if (!canSortTableColumn(editor, tablePos, colIndex, direction)) return false

  const tableNode = editor.state.doc.nodeAt(tablePos)
  if (!tableNode || tableNode.type.name !== 'table') return false

  const rows: { index: number; node: any; text: string }[] = []
  for (let i = 0; i < tableNode.childCount; i++) {
    const rowNode = tableNode.child(i)
    let targetCell: any = null
    let currentColumn = 0

    rowNode.forEach((cell: any) => {
      if (currentColumn === colIndex) targetCell = cell
      currentColumn += cell.attrs.colspan || 1
    })

    if (!targetCell && rowNode.childCount > colIndex) {
      targetCell = rowNode.child(colIndex)
    }

    rows.push({
      index: i,
      node: rowNode,
      text: targetCell ? targetCell.textContent : '',
    })
  }

  const headerRows: typeof rows = []
  const bodyRows: typeof rows = []

  rows.forEach((row) => {
    let isHeader = false
    row.node.forEach((cell: any) => {
      if (cell.type.name === 'tableHeader') isHeader = true
    })
    if (isHeader) headerRows.push(row)
    else bodyRows.push(row)
  })

  bodyRows.sort((a, b) => {
    const valA = a.text.trim().toLowerCase()
    const valB = b.text.trim().toLowerCase()
    const numA = parseFloat(valA)
    const numB = parseFloat(valB)

    if (!Number.isNaN(numA) && !Number.isNaN(numB) && valA === numA.toString() && valB === numB.toString()) {
      return direction === 'asc' ? numA - numB : numB - numA
    }

    return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
  })

  const newRowNodes = [...headerRows, ...bodyRows].map((r) => r.node)
  const newTableNode = tableNode.copy(Fragment.from(newRowNodes))
  const tr = editor.state.tr
  tr.replaceWith(tablePos, tablePos + tableNode.nodeSize, newTableNode)
  tr.setMeta(TABLE_CONTENT_GUARD_BYPASS_META, true)
  editor.view.dispatch(tr)
  return true
}

export function canSortTableRow(
  editor: Editor,
  tablePos: number,
  rowIndex: number,
  _direction: 'asc' | 'desc',
): boolean {
  if (!isTableActionEnabled(editor)) return false

  const table = getTable(editor, tablePos)
  if (!table) return false

  const selectionType = getTableSelectionType(editor, rowIndex, 'row', tablePos)
  if (!selectionType) return false

  if (table.map.width <= 1 || table.map.height <= 1) return false
  if (hasMergedCells(table)) return false

  const rowNode = table.node.child(rowIndex)
  return Boolean(rowNode && rowNode.childCount > 1)
}

export function sortTableRow(
  editor: Editor,
  tablePos: number,
  rowIndex: number,
  direction: 'asc' | 'desc',
): boolean {
  if (!canSortTableRow(editor, tablePos, rowIndex, direction)) return false

  const tableNode = editor.state.doc.nodeAt(tablePos)
  if (!tableNode || tableNode.type.name !== 'table') return false

  const targetRowNode = tableNode.child(rowIndex)
  if (!targetRowNode) return false

  const columns: { index: number; text: string; colspan: number }[] = []
  let colIdx = 0
  targetRowNode.forEach((cell: any) => {
    columns.push({
      index: colIdx,
      text: cell.textContent,
      colspan: cell.attrs.colspan || 1,
    })
    colIdx += cell.attrs.colspan || 1
  })

  columns.sort((a, b) => {
    const valA = a.text.trim().toLowerCase()
    const valB = b.text.trim().toLowerCase()
    const numA = parseFloat(valA)
    const numB = parseFloat(valB)

    if (!Number.isNaN(numA) && !Number.isNaN(numB) && valA === numA.toString() && valB === numB.toString()) {
      return direction === 'asc' ? numA - numB : numB - numA
    }

    return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
  })

  const newColOrder = columns.map((c) => c.index)
  const newRows: any[] = []

  for (let i = 0; i < tableNode.childCount; i++) {
    const rowNode = tableNode.child(i)
    const oldCells: any[] = []
    rowNode.forEach((cell: any) => oldCells.push(cell))

    if (oldCells.length !== newColOrder.length) {
      // 保守策略：不规则结构下保持原样，避免破坏 colspan/rowspan 语义。
      newRows.push(rowNode)
      continue
    }

    const newCells: any[] = []
    newColOrder.forEach((oldIndex) => {
      if (oldCells[oldIndex]) newCells.push(oldCells[oldIndex])
    })

    newRows.push(rowNode.copy(Fragment.from(newCells)))
  }

  const newTableNode = tableNode.copy(Fragment.from(newRows))
  const tr = editor.state.tr
  tr.replaceWith(tablePos, tablePos + tableNode.nodeSize, newTableNode)
  tr.setMeta(TABLE_CONTENT_GUARD_BYPASS_META, true)
  editor.view.dispatch(tr)
  return true
}

// ---------------------------------------------------------------------------
// Next / previous cell
// ---------------------------------------------------------------------------

export function canGoToAdjacentTableCell(
  editor: Editor,
  direction: 1 | -1,
): boolean {
  if (!isTableActionEnabled(editor)) return false
  if (!isSelectionInCell(editor.state)) return false
  return goToNextCell(direction)(editor.state)
}

export function goToAdjacentTableCell(
  editor: Editor,
  direction: 1 | -1,
): boolean {
  if (!canGoToAdjacentTableCell(editor, direction)) return false
  return goToNextCell(direction)(editor.state, editor.view.dispatch)
}

// ---------------------------------------------------------------------------
// Fix table structure
// ---------------------------------------------------------------------------

export function canFixWholeTable(editor: Editor): boolean {
  if (!isTableActionEnabled(editor)) return false
  const table = getTable(editor)
  return Boolean(table?.map.problems && table.map.problems.length > 0)
}

export function fixWholeTable(editor: Editor): boolean {
  if (!isTableActionEnabled(editor)) return false

  const tr = fixTables(editor.state, editor.state)
  if (!tr) return false

  editor.view.dispatch(tr)
  return true
}

// ---------------------------------------------------------------------------
// Cell coloring / alignment helpers
// ---------------------------------------------------------------------------

export function canSetTableCellBackgroundColor(editor: Editor): boolean {
  return isTableActionEnabled(editor) && isSelectionInCell(editor.state)
}

function normalizeTableCellBackgroundColor(color: string): string | null {
  return color === 'transparent' || color === 'inherit' ? null : color
}

export function setTableCellBackgroundColor(editor: Editor, color: string): boolean {
  if (!canSetTableCellBackgroundColor(editor)) return false
  return editor.chain().focus().setCellAttribute('backgroundColor', normalizeTableCellBackgroundColor(color)).run()
}

export function canSetTableTextColor(editor: Editor): boolean {
  return isTableActionEnabled(editor) && isSelectionInCell(editor.state)
}

export function setTableTextColor(editor: Editor, color: string): boolean {
  if (!canSetTableTextColor(editor)) return false
  return editor.chain().focus().setColor(color === 'inherit' ? '' : color).run()
}

export function canSetTableTextAlignment(editor: Editor): boolean {
  return isTableActionEnabled(editor) && isSelectionInCell(editor.state)
}

export function setTableTextAlignment(editor: Editor, align: TableTextAlignment): boolean {
  if (!canSetTableTextAlignment(editor)) return false
  return editor.chain().focus().setCellAttribute('textAlign', align).run()
}

export function canSetTableVerticalAlignment(editor: Editor): boolean {
  return isTableActionEnabled(editor) && isSelectionInCell(editor.state)
}

export function setTableVerticalAlignment(
  editor: Editor,
  valign: TableVerticalAlignment,
): boolean {
  if (!canSetTableVerticalAlignment(editor)) return false
  return editor.chain().focus().setCellAttribute('verticalAlign', valign).run()
}

export interface SetTableAxisAlignmentParams {
  editor: Editor
  index: number
  orientation: TableAxisOrientation
  tablePos?: number
  alignmentType: 'text' | 'vertical'
  alignment: TableTextAlignment | TableVerticalAlignment
}

export function canSetTableAxisAlignment(params: SetTableAxisAlignmentParams): boolean {
  const { editor, index, orientation, tablePos } = params
  if (!isTableActionEnabled(editor)) return false

  const table = getTable(editor, tablePos)
  if (!table) return false

  const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
  if (!selectionType) return false

  const cellData = getRowOrColumnCells(
    editor,
    selectionType.index,
    selectionType.orientation,
    tablePos,
  )

  return cellData.cells.length > 0
}

export function setTableAxisAlignment(params: SetTableAxisAlignmentParams): boolean {
  if (!canSetTableAxisAlignment(params)) return false

  const { editor, index, orientation, tablePos, alignmentType, alignment } = params
  const selectionType = getTableSelectionType(editor, index, orientation, tablePos)
  if (!selectionType) return false

  const cellData = getRowOrColumnCells(
    editor,
    selectionType.index,
    selectionType.orientation,
    tablePos,
  )

  const uniqueCells = new Map<number, any>()
  cellData.cells.forEach((cellInfo) => {
    if (cellInfo.node && cellInfo.pos !== undefined) {
      uniqueCells.set(cellInfo.pos, cellInfo)
    }
  })

  if (uniqueCells.size === 0) return false

  const attributeName = alignmentType === 'text' ? 'textAlign' : 'verticalAlign'
  const tr = editor.state.tr
  const cellsToProcess = Array.from(uniqueCells.values()).sort((a, b) => b.pos - a.pos)

  cellsToProcess.forEach((cellInfo) => {
    if (!cellInfo.node) return

    tr.setNodeMarkup(cellInfo.pos, null, {
      ...cellInfo.node.attrs,
      [attributeName]: alignment,
    })
  })

  if (!tr.docChanged) return false

  editor.view.dispatch(tr)
  return true
}

export function clearTableSelectionAndResetAttrs(
  editor: Editor,
  tablePos?: number,
): boolean {
  return clearTableSelection(editor, tablePos, { resetAttrs: true })
}
