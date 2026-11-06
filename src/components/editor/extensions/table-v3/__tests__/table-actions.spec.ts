import { describe, it, expect } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { CellSelection } from '@tiptap/pm/tables'
import { TextStyle } from '@tiptap/extension-text-style'
import { Color } from '@tiptap/extension-color'

import { TableV3 } from '../table-v3'
import TableRow from '@tiptap/extension-table-row'
import { TableCellV3 } from '../extensions/table-cell-v3'
import { TableHeaderV3 } from '../extensions/table-header-v3'
import { selectCellsByCoords } from '../lib/tiptap-table-utils'
import {
  addTableAxisAfter,
  addTableAxisAtEnd,
  addTableAxisBefore,
  canMoveTableAxis,
  clearTableSelection,
  deleteTableAxis,
  deleteWholeTable,
  duplicateTableAxis,
  executeMoveTableAxis,
  goToAdjacentTableCell,
  mergeOrSplitTableSelection,
  mergeTableSelection,
  setTableCellBackgroundColor,
  setTableTextAlignment,
  setTableTextColor,
  setTableVerticalAlignment,
  sortTableColumn,
  sortTableRow,
  splitTableCell,
  toggleTableHeader,
  toggleTableHeaderCell,
} from '../lib/table-actions'

const createEditorWithTable = (content: string) =>
  new Editor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      TableV3.configure({ resizable: true }),
      TableRow,
      TableHeaderV3,
      TableCellV3,
    ],
    content,
    editable: true,
  })

const findTablePos = (editor: Editor): number | null => {
  let pos: number | null = null
  editor.state.doc.descendants((node, p) => {
    if (node.type.name === 'table' && pos === null) {
      pos = p
      return false
    }
    return true
  })
  return pos
}

const getTableNode = (editor: Editor) => {
  const tablePos = findTablePos(editor)
  if (tablePos === null) return null
  return editor.state.doc.nodeAt(tablePos)
}

const getTableMatrix = (editor: Editor) => {
  const tableNode = getTableNode(editor)
  if (!tableNode) return []

  return Array.from({ length: tableNode.childCount }, (_, rowIndex) => {
    const rowNode = tableNode.child(rowIndex)
    return Array.from({ length: rowNode.childCount }, (_, colIndex) => {
      return rowNode.child(colIndex).textContent
    })
  })
}

const getCellAttrs = (editor: Editor, rowIndex: number, colIndex: number) => {
  const tableNode = getTableNode(editor)
  if (!tableNode) return null

  const row = tableNode.child(rowIndex)
  return row.child(colIndex).attrs
}

const selectCells = (
  editor: Editor,
  tablePos: number,
  start: { row: number; col: number },
  end: { row: number; col: number } = start,
) => {
  selectCellsByCoords(editor, tablePos, [start, end], {
    mode: 'dispatch',
    dispatch: editor.view.dispatch.bind(editor.view),
  })
}

describe('table-actions', () => {
  it('moves rows and columns within bounds', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A1</td><td>B1</td><td>C1</td></tr>
        <tr><td>A2</td><td>B2</td><td>C2</td></tr>
        <tr><td>A3</td><td>B3</td><td>C3</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    expect(canMoveTableAxis({ editor, index: 1, orientation: 'row', direction: 'up', tablePos })).toBe(true)
    expect(executeMoveTableAxis({ editor, index: 1, orientation: 'row', direction: 'up', tablePos })).toBe(true)
    expect(getTableMatrix(editor)).toEqual([
      ['A2', 'B2', 'C2'],
      ['A1', 'B1', 'C1'],
      ['A3', 'B3', 'C3'],
    ])

    expect(canMoveTableAxis({ editor, index: 2, orientation: 'column', direction: 'left', tablePos })).toBe(true)
    expect(executeMoveTableAxis({ editor, index: 2, orientation: 'column', direction: 'left', tablePos })).toBe(true)
    expect(getTableMatrix(editor)).toEqual([
      ['A2', 'C2', 'B2'],
      ['A1', 'C1', 'B1'],
      ['A3', 'C3', 'B3'],
    ])

    expect(canMoveTableAxis({ editor, index: 1, orientation: 'column', direction: 'right', tablePos })).toBe(true)
    expect(executeMoveTableAxis({ editor, index: 1, orientation: 'column', direction: 'right', tablePos })).toBe(true)
    expect(getTableMatrix(editor)).toEqual([
      ['A2', 'B2', 'C2'],
      ['A1', 'B1', 'C1'],
      ['A3', 'B3', 'C3'],
    ])

    editor.destroy()
  })

  it('adds rows and columns through shared helpers', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    expect(addTableAxisBefore({ editor, index: 0, orientation: 'row', tablePos })).toBe(true)
    expect(addTableAxisAfter({ editor, index: 0, orientation: 'column', tablePos })).toBe(true)
    expect(addTableAxisAtEnd(editor, 'row', tablePos)).toBe(true)

    const tableNode = getTableNode(editor)
    expect(tableNode?.childCount).toBe(4)
    expect(tableNode?.child(0).childCount).toBe(3)

    editor.destroy()
  })

  it('duplicates a row and a column', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    expect(duplicateTableAxis({ editor, index: 0, orientation: 'row', tablePos })).toBe(true)
    expect(duplicateTableAxis({ editor, index: 0, orientation: 'column', tablePos })).toBe(true)

    const tableNode = getTableNode(editor)
    expect(tableNode?.childCount).toBe(3)
    expect(tableNode?.child(0).childCount).toBe(3)
    expect(tableNode?.child(0).child(0).textContent).toBe('A')
    expect(tableNode?.child(1).textContent).toContain('A')

    editor.destroy()
  })

  it('deletes rows, columns, and the whole table', () => {
    const rowEditor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>
    `)
    const rowTablePos = findTablePos(rowEditor)!

    expect(deleteTableAxis({ editor: rowEditor, index: 1, orientation: 'row', tablePos: rowTablePos })).toBe(true)

    const afterRowDelete = getTableNode(rowEditor)
    expect(afterRowDelete?.childCount).toBe(1)
    rowEditor.destroy()

    const columnEditor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>
    `)
    const columnTablePos = findTablePos(columnEditor)!

    expect(deleteTableAxis({ editor: columnEditor, index: 1, orientation: 'column', tablePos: columnTablePos })).toBe(true)

    const afterColumnDelete = getTableNode(columnEditor)
    expect(afterColumnDelete?.child(0).childCount).toBe(1)
    columnEditor.destroy()

    const tableEditor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    expect(deleteWholeTable(tableEditor)).toBe(true)
    expect(findTablePos(tableEditor)).toBeNull()

    tableEditor.destroy()
  })

  it('toggles headers for rows, columns, and individual cells', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    expect(toggleTableHeader({ editor, index: 0, orientation: 'row', tablePos })).toBe(true)

    expect(toggleTableHeader({ editor, index: 0, orientation: 'column', tablePos })).toBe(true)

    selectCells(editor, tablePos, { row: 0, col: 1 })
    expect(toggleTableHeaderCell(editor)).toBe(true)

    editor.destroy()
  })

  it('merges, splits, and clears selected cells', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    selectCells(editor, tablePos, { row: 0, col: 0 }, { row: 0, col: 1 })
    expect(mergeTableSelection(editor)).toBe(true)

    let tableNode = getTableNode(editor)
    expect(tableNode?.child(0).childCount).toBe(1)
    expect(tableNode?.child(0).child(0).attrs.colspan).toBe(2)

    expect(splitTableCell(editor)).toBe(true)
    tableNode = getTableNode(editor)
    expect(tableNode?.child(0).childCount).toBe(2)

    selectCells(editor, tablePos, { row: 0, col: 0 }, { row: 0, col: 1 })
    expect(clearTableSelection(editor, tablePos)).toBe(true)
    expect(editor.getHTML()).not.toContain('A')
    expect(editor.getHTML()).not.toContain('B')

    editor.destroy()
  })

  it('sorts columns and rows', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><th>Name</th><th>Value</th><th>Rank</th></tr>
        <tr><td>Banana</td><td>3</td><td>C</td></tr>
        <tr><td>Apple</td><td>1</td><td>A</td></tr>
        <tr><td>Cherry</td><td>2</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    selectCells(editor, tablePos, { row: 1, col: 0 }, { row: 3, col: 0 })
    expect(sortTableColumn(editor, tablePos, 0, 'asc')).toBe(true)
    let tableNode = getTableNode(editor)
    expect(tableNode?.childCount).toBe(4)

    selectCells(editor, tablePos, { row: 2, col: 0 }, { row: 2, col: 2 })
    expect(sortTableRow(editor, tablePos, 2, 'asc')).toBe(true)
    tableNode = getTableNode(editor)
    expect(tableNode?.child(0).childCount).toBe(3)

    editor.destroy()
  })

  it('moves to the next cell when selection is inside a table', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!
    selectCells(editor, tablePos, { row: 0, col: 0 })

    const beforeFrom = editor.state.selection.from
    expect(editor.state.selection instanceof CellSelection).toBe(true)
    expect(goToAdjacentTableCell(editor, 1)).toBe(true)
    expect(editor.state.selection.from).not.toBe(beforeFrom)

    editor.destroy()
  })

  it('merges or splits based on the current selection state', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!
    selectCells(editor, tablePos, { row: 0, col: 0 }, { row: 0, col: 1 })
    expect(mergeOrSplitTableSelection(editor)).toBe(true)

    const mergedTable = getTableNode(editor)
    expect(mergedTable?.child(0).childCount).toBe(1)

    expect(mergeOrSplitTableSelection(editor)).toBe(true)
    expect(getTableNode(editor)?.child(0).childCount).toBe(2)

    editor.destroy()
  })

  it('applies cell background and alignment attributes to selected cells', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
        <tr><td>C</td><td>D</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    selectCells(editor, tablePos, { row: 0, col: 0 }, { row: 1, col: 1 })

    expect(setTableCellBackgroundColor(editor, '#fff7df')).toBe(true)
    expect(setTableTextAlignment(editor, 'center')).toBe(true)
    expect(setTableVerticalAlignment(editor, 'middle')).toBe(true)

    expect(getCellAttrs(editor, 0, 0)).toMatchObject({
      backgroundColor: '#fff7df',
      textAlign: 'center',
      verticalAlign: 'middle',
    })
    expect(getCellAttrs(editor, 0, 1)).toMatchObject({
      backgroundColor: '#fff7df',
      textAlign: 'center',
      verticalAlign: 'middle',
    })
    expect(getCellAttrs(editor, 1, 0)).toMatchObject({
      backgroundColor: '#fff7df',
      textAlign: 'center',
      verticalAlign: 'middle',
    })
    expect(getCellAttrs(editor, 1, 1)).toMatchObject({
      backgroundColor: '#fff7df',
      textAlign: 'center',
      verticalAlign: 'middle',
    })

    editor.destroy()
  })

  it('serializes combined cell formatting without dropping width or style attributes', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    selectCells(editor, tablePos, { row: 0, col: 0 })
    setTableCellBackgroundColor(editor, '#fff7df')
    setTableTextAlignment(editor, 'right')
    setTableVerticalAlignment(editor, 'bottom')

    const html = editor.getHTML()
    expect(html).toContain('colwidth="100"')
    expect(html).toContain('width: 100px')
    expect(html).toContain('data-background-color="#fff7df"')
    expect(html).toContain('background-color: rgb(255, 247, 223)')
    expect(html).toContain('text-align: right')
    expect(html).toContain('vertical-align: bottom')

    const attrs = getCellAttrs(editor, 0, 0)
    expect(attrs).toMatchObject({
      colwidth: [100],
      backgroundColor: '#fff7df',
      textAlign: 'right',
      verticalAlign: 'bottom',
    })

    editor.destroy()
  })

  it('clears cell background when the transparent color is selected', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td data-background-color="#fff7df" style="background-color: #fff7df">A</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    selectCells(editor, tablePos, { row: 0, col: 0 })

    expect(setTableCellBackgroundColor(editor, 'transparent')).toBe(true)
    expect(getCellAttrs(editor, 0, 0)?.backgroundColor).toBeNull()
    expect(editor.getHTML()).not.toContain('data-background-color')

    editor.destroy()
  })

  it('applies text color across selected cell contents', () => {
    const editor = createEditorWithTable(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!

    selectCells(editor, tablePos, { row: 0, col: 0 }, { row: 0, col: 1 })

    expect(setTableTextColor(editor, '#b4433d')).toBe(true)
    expect(editor.getHTML()).toContain('color: rgb(180, 67, 61)')
    expect(editor.getHTML()).toContain('>A</span>')
    expect(editor.getHTML()).toContain('>B</span>')

    expect(setTableTextColor(editor, 'inherit')).toBe(true)
    expect(editor.getHTML()).not.toContain('color: #b4433d')

    editor.destroy()
  })
})
