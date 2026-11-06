import { findNodePosition, isValidPosition } from "@/lib/tiptap-utils"
import { Editor } from "@tiptap/vue-3"
import { Node as PMNode } from "@tiptap/pm/model"

/**
 * Splits an array into chunks of specified size
 */
export function chunkArray<T>(array: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(array.length / size) }, (_, index) =>
    array.slice(index * size, index * size + size));
}

/**
 * Helper function to check if there's content above the current position
 */
export function hasContentAbove(editor: Editor): { hasContent: boolean, content: string } {
  if (!editor) return { hasContent: false, content: "" }

  const { state } = editor
  const { $from } = state.selection

  for (let i = $from.index(0) - 1; i >= 0; i--) {
    const node = state.doc.child(i)
    const content = node.textContent.trim()

    if (content) {
      return { hasContent: true, content }
    }
  }

  return { hasContent: false, content: "" }
}

/**
 * Gets the active attributes of a specific mark in the current editor selection.
 *
 * @param editor - The Tiptap editor instance.
 * @param markName - The name of the mark to look for (e.g., "highlight", "link").
 * @returns The attributes of the active mark, or `null` if the mark is not active.
 */
export function getActiveMarkAttrs(editor: Editor, markName: string): Record<string, any> | null {
  if (!editor) return null

  const { state } = editor
  const { from, to, empty, $from } = state.selection

  if (empty) {
    const mark = $from.marks().find((m) => m.type.name === markName)
    return mark?.attrs ?? null
  }

  const seen = new Set()
  let foundAttrs: Record<string, any> | null = null

  state.doc.nodesBetween(from, to, (node) => {
    if (!node.isText) return

    for (const mark of node.marks) {
      if (mark.type.name === markName && !seen.has(mark.type.name)) {
        seen.add(mark.type.name)
        foundAttrs = mark.attrs
      }
    }
  })

  return foundAttrs
}

/**
 * Finds the position of a node in the editor selection
 * @param params Object containing editor, node (optional), and nodePos (optional)
 * @returns The position of the node in the selection or null if not found
 */
export function findSelectionPosition(params: { editor: Editor, node?: PMNode, nodePos?: number }): number | null {
  const { editor, node, nodePos } = params

  if (nodePos !== undefined && isValidPosition(editor, nodePos)) return nodePos

  if (node) {
    const found = findNodePosition(editor, node)
    if (found !== -1) return found
  }

  const { selection } = editor.state
  if (!selection.empty) return null

  const resolvedPos = selection.$anchor
  const nodeDepth = 1
  const selectedNode = resolvedPos.node(nodeDepth)

  return selectedNode ? resolvedPos.before(nodeDepth) : null;
}

export function getAnchorNodeAndPos(editor: Editor): { node: PMNode; pos: number } | null {
  const { selection } = editor.state
  const { $anchor } = selection
  const node = $anchor.node()
  if (!node) return null
  const pos = $anchor.pos
  return { node, pos }
}

/**
 * Gets the currently selected DOM element in the editor
 * @param editor The Tiptap editor instance
 * @returns The selected DOM element or null if no selection is present
 */
export function getSelectedDOMElement(editor: Editor): Element | null {
  const { state, view } = editor
  const { selection } = state
  if (selection.empty) return null
  
  const dom = view.domAtPos(selection.from).node
  return dom instanceof Element ? dom : dom.parentElement
}

export function getEditorExtension(editor: Editor, name: string) {
    return editor.extensionManager.extensions.find(ext => ext.name === name)
}
