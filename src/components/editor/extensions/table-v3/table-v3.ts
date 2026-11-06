
import { Table } from '@tiptap/extension-table'
import { TableHoverPlugin } from './plugins/table-hover-plugin'
import { TableContentGuardPlugin } from './plugins/table-content-guard-plugin'
import { getTableHoverState } from './composables/useTableHoverStore'
import { RESIZE_MIN_WIDTH } from './lib/tiptap-table-utils'
import { TableMap, addColumn, addRow } from '@tiptap/pm/tables'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tableV3: {
      addLastColumn: () => ReturnType
      addLastRow: () => ReturnType
      addColumnWithWidth: () => ReturnType
    }
  }
}

export const TableV3 = Table.extend({
  name: 'table',

  addOptions() {
    return {
      ...this.parent?.(),
      resizable: true,
      renderWrapper: true,
      cellMinWidth: RESIZE_MIN_WIDTH,
      lastColumnResizable: true,
      allowTableNodeSelection: false,
    }
  },

  addProseMirrorPlugins() {
    const plugins = this.parent?.() || []
    return [
      ...plugins,
      TableContentGuardPlugin(),
      TableHoverPlugin(this.editor),
    ]
  },
  
  addCommands() {
    return {
      ...this.parent?.(),
      
      addLastColumn: () => ({ tr, state, dispatch }) => {
        const tablePos = getTableHoverState(this.editor).tablePos
        if (tablePos === null) return false
        
        const tableNode = state.doc.nodeAt(tablePos)
        if (!tableNode) return false
        
        const map = TableMap.get(tableNode)
        const colIndex = map.width
        
        if (dispatch) {
          try {
            const rect = { 
              map, 
              tableStart: tablePos + 1, 
              table: tableNode,
              left: 0,
              top: 0,
              right: map.width,
              bottom: map.height
            }
            addColumn(tr, rect, colIndex)
          } catch (e) {
            console.error('Error in addColumn:', e)
          }
        }
        
        return true
      },

      addLastRow: () => ({ tr, state, dispatch }) => {
        const tablePos = getTableHoverState(this.editor).tablePos
        if (tablePos === null) return false
        
        const tableNode = state.doc.nodeAt(tablePos)
        if (!tableNode) return false
        
        const map = TableMap.get(tableNode)
        const rowIndex = map.height
        
        if (dispatch) {
             const rect = { 
                map, 
                tableStart: tablePos + 1, 
                table: tableNode,
                left: 0,
                top: 0,
                right: map.width,
                bottom: map.height
              }
             addRow(tr, rect, rowIndex)
        }
        return true
      }
    }
  }
})
