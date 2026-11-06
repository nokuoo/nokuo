
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { EditorView } from '@tiptap/pm/view'
import { TableMap } from '@tiptap/pm/tables'
import { Editor } from '@tiptap/core'
import { domCellAround } from '../lib/utils'
import { updateTableHoverState, clearTableHoverState, getTableHoverState } from '../composables/useTableHoverStore'

export const TableHoverPluginKey = new PluginKey('tableHoverV3')

export const TableHoverPlugin = (editor: Editor) => {
  return new Plugin({
    key: TableHoverPluginKey,
    view(editorView) {
      return new TableHoverView(editorView, editor)
    },
  })
}

class TableHoverView {
  editorView: EditorView
  editor: Editor
  lastEvent: MouseEvent | null = null
  ticking = false
  clearTimer: number | null = null

  constructor(editorView: EditorView, editor: Editor) {
    this.editorView = editorView
    this.editor = editor

    document.addEventListener('mousemove', this.handleMouseMove)
  }

  destroy() {
    document.removeEventListener('mousemove', this.handleMouseMove)
    if (this.clearTimer) {
      clearTimeout(this.clearTimer)
    }
  }

  handleMouseMove = (event: MouseEvent) => {
    this.lastEvent = event
    if (!this.ticking) {
      requestAnimationFrame(() => {
        if (this.lastEvent) {
          this.processHover(this.lastEvent)
        }
        this.ticking = false
      })
      this.ticking = true
    }
  }

  update(view: EditorView, prevState: any) {
    if (!prevState.doc.eq(view.state.doc)) {
      if (this.lastEvent) {
        const { clientX, clientY } = this.lastEvent
        const target = document.elementFromPoint(clientX, clientY)
        if (target) {
          // If hovering over our own overlay handles, don't blindly clear state.
          // Try to find a cell beneath the overlay first, or keep the existing state
          // (already updated by handleSelectionForHover from the transaction).
          if (this.isOverlayElement(target as Element)) {
            const cell = this.findCellBeneath(clientX, clientY)
            if (cell) {
              this.processHoverCell(cell)
              return
            }
            if (this.tryUpdateFromPosition(clientX, clientY)) {
              return
            }
            return
          }
          this.processHover({ target } as any, true)
        } else {
          this.clearState()
        }
      } else {
        this.clearState()
      }
    }
  }

  isOverlayElement(el: Element): boolean {
    return !!(
      el.closest('.table-v3-overlay') ||
      el.closest('.table-v3-handle') ||
      el.closest('.table-v3-menu')
    )
  }

  findCellBeneath(clientX: number, clientY: number): HTMLTableCellElement | null {
    const elements = document.elementsFromPoint(clientX, clientY)
    for (const el of elements) {
      const cell = domCellAround(el as HTMLElement | null)
      if (cell) return cell
    }
    return null
  }

  tryUpdateFromPosition(clientX: number, clientY: number): boolean {
    const state = getTableHoverState(this.editor)
    if (!state.tableElement) return false

    const table = state.tableElement
    const tableRect = table.getBoundingClientRect()
    const HANDLE_ZONE = 30

    // Row handle zone: left of table
    if (clientX >= tableRect.left - HANDLE_ZONE && clientX < tableRect.left) {
      const rows = table.rows
      for (let i = 0; i < rows.length; i++) {
        const rowRect = rows[i].getBoundingClientRect()
        if (clientY >= rowRect.top && clientY <= rowRect.bottom) {
          const cell = rows[i].cells[0]
          if (cell) {
            this.processHoverCell(cell)
            return true
          }
        }
      }
    }

    // Column handle zone: above table
    if (clientY >= tableRect.top - HANDLE_ZONE && clientY < tableRect.top) {
      if (table.rows.length > 0) {
        const firstRow = table.rows[0]
        for (let i = 0; i < firstRow.cells.length; i++) {
          const cellRect = firstRow.cells[i].getBoundingClientRect()
          if (clientX >= cellRect.left && clientX <= cellRect.right) {
            this.processHoverCell(firstRow.cells[i])
            return true
          }
        }
      }
    }

    return false
  }

  processHoverCell(cell: HTMLTableCellElement) {
    this.cancelClear()

    const table = cell.closest('table')
    if (!table) {
      this.scheduleClear()
      return
    }

    const pos = this.editorView.posAtDOM(cell, 0)
    if (pos === null) return

    const $pos = this.editor.state.doc.resolve(pos)

    let tableDepth = -1
    for (let d = $pos.depth; d > 0; d--) {
      if ($pos.node(d).type.name === 'table') {
        tableDepth = d
        break
      }
    }
    if (tableDepth === -1) {
      this.scheduleClear()
      return
    }

    const tablePos = $pos.before(tableDepth)
    const tableNode = $pos.node(tableDepth)
    const map = TableMap.get(tableNode)

    let cellDepth = -1
    for (let d = $pos.depth; d > tableDepth; d--) {
      const node = $pos.node(d)
      if (node.type.name === 'tableCell' || node.type.name === 'tableHeader'
          || node.type.name === 'table_cell' || node.type.name === 'table_header') {
        cellDepth = d
        break
      }
    }
    if (cellDepth === -1) {
      this.scheduleClear()
      return
    }

    const cellPos = $pos.before(cellDepth)
    const relativeCellPos = cellPos - tablePos - 1

    let rowIndex = -1
    let colIndex = -1

    for (let i = 0; i < map.map.length; i++) {
      if (map.map[i] === relativeCellPos) {
        rowIndex = Math.floor(i / map.width)
        colIndex = i % map.width
        break
      }
    }
    if (rowIndex === -1 || colIndex === -1) return

    const cellRect = (cell as HTMLElement).getBoundingClientRect()
    const rowElement = (cell as HTMLElement).closest('tr')
    const tableRect = table.getBoundingClientRect()

    const rowRect = rowElement ? rowElement.getBoundingClientRect() : null
    if (!rowRect) return

    const colRect = {
      top: tableRect.top,
      bottom: tableRect.bottom,
      left: cellRect.left,
      right: cellRect.right,
      width: cellRect.width,
      height: tableRect.height,
      x: cellRect.x,
      y: tableRect.y,
    } as DOMRect

    updateTableHoverState(this.editor, {
      tablePos,
      rowIndex,
      colIndex,
      cellPos,
      tableRect,
      cellRect,
      rowRect,
      colRect,
      tableElement: table,
    })
  }

  scheduleClear() {
    if (this.clearTimer) return
    this.clearTimer = window.setTimeout(() => {
      this.clearState()
      this.clearTimer = null
    }, 150)
  }

  cancelClear() {
    if (this.clearTimer) {
      clearTimeout(this.clearTimer)
      this.clearTimer = null
    }
  }

  clearState() {
    clearTableHoverState(this.editor)
  }

  processHover(event: MouseEvent, force = false) {
    if (!this.editor.isEditable) return

    const target = event.target as HTMLElement | null

    if (!target || !(target instanceof Element)) return

    // When hovering over our own controls, try to penetrate through to the table
    if (!force && this.isOverlayElement(target)) {
      this.cancelClear()
      const cell = this.findCellBeneath(event.clientX, event.clientY)
      if (cell) {
        this.processHoverCell(cell)
        return
      }
      if (this.tryUpdateFromPosition(event.clientX, event.clientY)) {
        return
      }
      return
    }

    if (!this.editorView.dom.contains(target)) {
      this.scheduleClear()
      return
    }

    const cell = domCellAround(target)

    if (!cell) {
      this.scheduleClear()
      return
    }

    const table = cell.closest('table')
    if (!table) {
      this.scheduleClear()
      return
    }

    this.processHoverCell(cell)
  }
}
