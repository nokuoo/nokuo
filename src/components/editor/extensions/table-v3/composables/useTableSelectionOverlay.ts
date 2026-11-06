import { ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { CellSelection } from '@tiptap/pm/tables'

export function useTableSelectionOverlay(editor: Editor) {
  const selectionRect = ref<DOMRect | null>(null)
  const showSelectionOverlay = ref(false)

  const updateSelectionState = () => {
    if (!editor || editor.isDestroyed) return

    const { selection } = editor.state
    if (selection instanceof CellSelection) {
      let minTop = Infinity
      let maxBottom = -Infinity
      let minLeft = Infinity
      let maxRight = -Infinity
      let hasSelection = false

      selection.forEachCell((node, pos) => {
        const dom = editor.view.nodeDOM(pos) as HTMLElement
        if (dom) {
          const rect = dom.getBoundingClientRect()
          if (rect.top < minTop) minTop = rect.top
          if (rect.bottom > maxBottom) maxBottom = rect.bottom
          if (rect.left < minLeft) minLeft = rect.left
          if (rect.right > maxRight) maxRight = rect.right
          hasSelection = true
        }
      })

      if (hasSelection) {
        selectionRect.value = {
          top: minTop,
          left: minLeft,
          width: maxRight - minLeft,
          height: maxBottom - minTop,
          right: maxRight,
          bottom: maxBottom,
        } as DOMRect
        showSelectionOverlay.value = true
      } else {
        showSelectionOverlay.value = false
      }
      return
    }

    const { $from } = selection
    let cellNode = null
    let cellPos = -1

    for (let d = $from.depth; d > 0; d--) {
      const node = $from.node(d)
      if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') {
        cellNode = node
        cellPos = $from.before(d)
        break
      }
    }

    if (cellNode) {
      const dom = editor.view.nodeDOM(cellPos) as HTMLElement
      if (dom) {
        const rect = dom.getBoundingClientRect()
        selectionRect.value = {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        } as DOMRect
        showSelectionOverlay.value = true
        return
      }
    }

    showSelectionOverlay.value = false
  }

  return {
    selectionRect,
    showSelectionOverlay,
    updateSelectionState,
  }
}
