import { watchEffect } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { CellSelection, TableMap } from '@tiptap/pm/tables'
import { updateTableHoverState } from './useTableHoverStore'

export function useTableKeyboardHoverTracking(
  editor: Editor,
  updateSelectionState: () => void,
) {
  watchEffect((onCleanup) => {
    if (!editor) return

    editor.on('selectionUpdate', updateSelectionState)
    editor.on('transaction', updateSelectionState)

    // The hover plugin only responds to mousemove. This keeps handles aligned
    // when the active table cell changes through Tab or arrow-key navigation.
    let lastTrackedCellPos: number | null = null

    const handleSelectionForHover = () => {
      try {
        const { selection } = editor.state
        if (!(selection instanceof CellSelection) && !selection.empty) return

        const { $from } = selection
        let cellDepth = -1

        for (let d = $from.depth; d > 0; d--) {
          const node = $from.node(d)
          if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') {
            cellDepth = d
            break
          }
        }

        if (cellDepth === -1) {
          lastTrackedCellPos = null
          return
        }

        const cellPos = $from.before(cellDepth)
        if (cellPos === lastTrackedCellPos) return
        lastTrackedCellPos = cellPos

        let tableDepth = -1
        for (let d = cellDepth - 1; d > 0; d--) {
          if ($from.node(d).type.name === 'table') {
            tableDepth = d
            break
          }
        }
        if (tableDepth === -1) return

        const tablePos = $from.before(tableDepth)
        const tableNode = $from.node(tableDepth)
        const cellDOM = editor.view.nodeDOM(cellPos) as HTMLElement | null
        const tableDOM = editor.view.nodeDOM(tablePos) as HTMLElement | null
        if (!cellDOM || !tableDOM) return

        const tableMap = TableMap.get(tableNode)
        if (!tableMap) return

        const relativeCellPos = cellPos - tablePos - 1
        let rowIndex = -1
        let colIndex = -1

        for (let i = 0; i < tableMap.map.length; i++) {
          if (tableMap.map[i] === relativeCellPos) {
            rowIndex = Math.floor(i / tableMap.width)
            colIndex = i % tableMap.width
            break
          }
        }
        if (rowIndex === -1 || colIndex === -1) return

        const cellRect = cellDOM.getBoundingClientRect()
        const rowElement = cellDOM.closest('tr')
        const tableElement = tableDOM.closest('table') as HTMLTableElement
        if (!rowElement || !tableElement) return

        const tableRect = tableElement.getBoundingClientRect()
        const rowRect = rowElement.getBoundingClientRect()
        const colRect = {
          top: tableRect.top,
          bottom: tableRect.bottom,
          left: cellRect.left,
          right: cellRect.right,
          width: cellRect.width,
          height: tableRect.height,
          x: cellRect.x,
          y: cellRect.y,
        } as DOMRect

        updateTableHoverState(editor, {
          tablePos,
          rowIndex,
          colIndex,
          cellPos,
          tableRect,
          cellRect,
          rowRect,
          colRect,
          tableElement,
        })
      } catch {
        // Ignore — not every transaction is table-related.
      }
    }

    editor.on('transaction', handleSelectionForHover)

    onCleanup(() => {
      editor.off('selectionUpdate', updateSelectionState)
      editor.off('transaction', updateSelectionState)
      editor.off('transaction', handleSelectionForHover)
    })
  })
}
