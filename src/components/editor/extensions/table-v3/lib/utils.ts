
import { EditorView } from '@tiptap/pm/view'
import { Editor } from '@tiptap/core'
import { TableMap } from '@tiptap/pm/tables'
import { CellSelection } from '@tiptap/pm/tables'
import { Node, Fragment } from '@tiptap/pm/model'
import { Command } from '@tiptap/pm/state'

export const EMPTY_CELL_WIDTH = 100

export const isTableNode = (node: Element): node is HTMLTableElement => {
  return node.tagName === 'TABLE'
}

export const isCellNode = (node: Element): node is HTMLTableCellElement => {
  return node.tagName === 'TD' || node.tagName === 'TH'
}

export const domCellAround = (target: globalThis.Node | null): HTMLTableCellElement | null => {
  let current = target as HTMLElement | null
  while (current) {
    if (isCellNode(current)) {
      return current
    }
    if (current.classList?.contains('ProseMirror')) {
      return null
    }
    current = current.parentElement
  }
  return null
}

export const selectRow = (editor: Editor, tablePos: number, rowIndex: number) => {
    const tableNode = editor.state.doc.nodeAt(tablePos)
    if (!tableNode) return

    const map = TableMap.get(tableNode)
    const start = tablePos + 1
    
    const firstCellIndex = rowIndex * map.width
    const lastCellIndex = rowIndex * map.width + map.width - 1
    
    const firstCellPos = start + map.map[firstCellIndex]
    const lastCellPos = start + map.map[lastCellIndex]
    
    const selection = CellSelection.create(editor.state.doc, firstCellPos, lastCellPos)
    
    editor.view.dispatch(editor.state.tr.setSelection(selection))
}

export const selectColumn = (editor: Editor, tablePos: number, colIndex: number) => {
    const tableNode = editor.state.doc.nodeAt(tablePos)
    if (!tableNode) return

    const map = TableMap.get(tableNode)
    const start = tablePos + 1
    
    const firstCellIndex = colIndex
    const lastCellIndex = (map.height - 1) * map.width + colIndex
    
    const firstCellPos = start + map.map[firstCellIndex]
    const lastCellPos = start + map.map[lastCellIndex]
    
    const selection = CellSelection.create(editor.state.doc, firstCellPos, lastCellPos)
    
    editor.view.dispatch(editor.state.tr.setSelection(selection))
}

export function moveTableRow({
  from,
  to,
  pos,
  count = 1,
}: {
  from: number
  to: number
  pos: number
  count?: number
}): Command {
  return (state, dispatch) => {
    const tableNode = state.doc.nodeAt(pos)
    if (!tableNode || tableNode.type.name !== "table") return false

    const map = TableMap.get(tableNode)
    const { width, height } = map

    if (from < 0 || from + count > height || to < 0 || to > height) return false

    for (let c = 0; c < width; c++) {
        if (from > 0) {
            const startPos = map.map[from * width + c]
            const prevPos = map.map[(from - 1) * width + c]
            if (startPos === prevPos) return false
        }
        if (from + count < height) {
             const endPos = map.map[(from + count) * width + c]
             const lastMovedPos = map.map[(from + count - 1) * width + c]
             if (endPos === lastMovedPos) return false
        }
        if (to > 0 && to < height) {
            const posAtTo = map.map[to * width + c]
            const prevPos = map.map[(to - 1) * width + c]
            if (posAtTo === prevPos) return false
        }
    }

    const rows: Node[] = []
    for (let i = 0; i < tableNode.childCount; i++) rows.push(tableNode.child(i))

    const moved = rows.splice(from, count)
    
    let insertIndex = to
    if (from < to) {
        insertIndex = to - count
    }
    
    rows.splice(insertIndex, 0, ...moved)

    const newTable = tableNode.type.create(tableNode.attrs, rows, tableNode.marks)
    
    if (dispatch) {
      const tr = state.tr.replaceWith(pos, pos + tableNode.nodeSize, newTable)
      dispatch(tr)
    }
    return true
  }
}

export function duplicateTableRow({
  editor,
  rowIndex,
  tablePos
}: {
  editor: Editor
  rowIndex: number
  tablePos: number
}): Command {
  return (state, dispatch) => {
    const tableNode = state.doc.nodeAt(tablePos)
    if (!tableNode || tableNode.type.name !== "table") return false
    
    const rowNode = tableNode.child(rowIndex)
    if (!rowNode) return false
    
    const newRow = rowNode.type.create(rowNode.attrs, rowNode.content, rowNode.marks)
    
    let pos = tablePos + 1
    for (let i = 0; i <= rowIndex; i++) {
        pos += tableNode.child(i).nodeSize
    }
    
    if (dispatch) {
        const tr = state.tr.insert(pos, newRow)
        dispatch(tr)
    }
    return true
  }
}

export function moveTableColumn({
  from,
  to,
  pos,
  count = 1,
}: {
  from: number
  to: number
  pos: number
  count?: number
}): Command {
  return (state, dispatch) => {
    const tableNode = state.doc.nodeAt(pos)
    if (!tableNode || tableNode.type.name !== "table") return false

    const map = TableMap.get(tableNode)
    const { width, height } = map

    if (from < 0 || from + count > width || to < 0 || to > width) return false

    // Validate that we are not splitting any cells
    for (let r = 0; r < height; r++) {
         if (from > 0) {
             const cellBefore = map.map[r * width + from - 1]
             const cellStart = map.map[r * width + from]
             if (cellBefore === cellStart) return false
         }
         if (from + count < width) {
             const cellEnd = map.map[r * width + from + count - 1]
             const cellAfter = map.map[r * width + from + count]
             if (cellEnd === cellAfter) return false
         }
         if (to > 0 && to < width) {
             const cellBeforeTo = map.map[r * width + to - 1]
             const cellAtTo = map.map[r * width + to]
             if (cellBeforeTo === cellAtTo) return false
         }
    }

    const newRows: Node[] = []
    
    for (let i = 0; i < tableNode.childCount; i++) {
        const row = tableNode.child(i)
        
        const grid: { cell: Node, isStart: boolean }[] = []
        let currentCol = 0
        for (let j = 0; j < row.childCount; j++) {
            const cell = row.child(j)
            const colspan = cell.attrs.colspan || 1
            for (let k = 0; k < colspan; k++) {
                grid.push({ cell, isStart: k === 0 })
            }
            currentCol += colspan
        }
        
        const moving = grid.splice(from, count)
        
        let insertIndex = to
        if (from < to) {
            insertIndex = to - count
        }
        
        grid.splice(insertIndex, 0, ...moving)
        
        const newCells: Node[] = []
        for (const item of grid) {
            if (item.isStart) {
                newCells.push(item.cell)
            }
        }
        
        newRows.push(row.type.create(row.attrs, Fragment.from(newCells), row.marks))
    }

    const newTable = tableNode.type.create(tableNode.attrs, Fragment.from(newRows), tableNode.marks)
    
    if (dispatch) {
      const tr = state.tr.replaceWith(pos, pos + tableNode.nodeSize, newTable)
      dispatch(tr)
    }
    return true
  }
}

export function duplicateTableColumn({
  editor,
  colIndex,
  tablePos
}: {
  editor: Editor
  colIndex: number
  tablePos: number
}): Command {
  return (state, dispatch) => {
    const tableNode = state.doc.nodeAt(tablePos)
    if (!tableNode || tableNode.type.name !== "table") return false
    
    const map = TableMap.get(tableNode)
    const { width, height } = map
    
    const newRows: Node[] = []
    
    for (let r = 0; r < height; r++) {
        const rowNode = tableNode.child(r)
        
        let currentColumn = 0
        const newCells = []
        
        for (let i = 0; i < rowNode.childCount; i++) {
            const cell = rowNode.child(i)
            newCells.push(cell)
            
            const colspan = cell.attrs.colspan || 1
            
            // If this cell covers the target column
            if (currentColumn <= colIndex && currentColumn + colspan > colIndex) {
                 // We found the cell at colIndex.
                 // Duplicate it and insert after.
                 const newCell = cell.type.create(cell.attrs, cell.content, cell.marks)
                 newCells.push(newCell)
            }
            
            currentColumn += colspan
        }
        
        // Reconstruct row
        newRows.push(rowNode.type.create(rowNode.attrs, Fragment.from(newCells), rowNode.marks))
    }
    
    const newTable = tableNode.type.create(tableNode.attrs, Fragment.from(newRows), tableNode.marks)
    
    if (dispatch) {
        const tr = state.tr.replaceWith(tablePos, tablePos + tableNode.nodeSize, newTable)
        dispatch(tr)
    }
    return true
  }
}
