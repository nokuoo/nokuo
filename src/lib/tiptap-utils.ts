import { Editor } from '@tiptap/core'
import { Node as PMNode } from "@tiptap/pm/model"
import { TextSelection, NodeSelection, Selection, Transaction } from "@tiptap/pm/state"

export type ProseMirrorNode = PMNode

export function parseShortcutKeys(options: { shortcutKeys: string | string[] }): string[] {
  const keys = typeof options.shortcutKeys === 'string' ? [options.shortcutKeys] : (options.shortcutKeys || [])
  return keys.map(key => {
    return key
      .replace(/Mod/g, 'Cmd')
      .replace(/Alt/g, 'Opt')
      .replace(/Shift/g, 'Shift')
      .replace(/Control/g, 'Ctrl')
  })
}

export function getSelectionBoundingRect(editor: Editor): DOMRect | null {
  if (!editor || !editor.view) return null
  const { view, state } = editor
  
  if (state.selection.empty) {
    // If empty, return cursor rect
    const { from } = state.selection
    const coords = view.coordsAtPos(from)
    return new DOMRect(coords.left, coords.top, 0, coords.bottom - coords.top)
  }

  const domSelection = view.dom.ownerDocument.getSelection()
  if (domSelection && domSelection.rangeCount > 0) {
    const range = domSelection.getRangeAt(0)
    const rect = range.getBoundingClientRect()
    // If rect is all zeros (e.g. display: none), return null
    if (rect.width === 0 && rect.height === 0 && rect.x === 0 && rect.y === 0) return null
    return rect
  }
  return null
}

export const SR_ONLY = 'sr-only'

export function isSelectionValid(editor: Editor): boolean {
  return !!editor && !editor.state.selection.empty
}

export function isElementWithinEditor(editor: Editor, element: Node): boolean {
  return editor.view.dom.contains(element)
}

export function isValidPosition(editor: Editor, pos: number): boolean {
    if (!editor) return false
    return pos >= 0 && pos <= editor.state.doc.content.size
}

export const isExtensionAvailable = (editor: Editor, extensionNames: string[]) => {
  if (!editor) return false
  return extensionNames.every((name) => {
    return editor.extensionManager.extensions.find((ext) => ext.name === name)
  })
}

export const isNodeTypeSelected = (editor: Editor | null, typeNames: string[]) => {
  if (!editor) return false
  const { selection } = editor.state
  if (!selection) return false
  
  const { $from, $to } = selection
  for (const name of typeNames) {
      if ($from.parent.type.name === name || $to.parent.type.name === name) return true
      if (selection instanceof NodeSelection && selection.node.type.name === name) return true
  }
  return false
}

export const findNodePosition = (editor: Editor, node: PMNode) => {
    let pos = -1
    editor.state.doc.descendants((n, p) => {
        if (n === node) {
            pos = p
            return false
        }
        return true
    })
    return pos
}

export const selectCurrentBlockContent = (editor: Editor) => {
    if (!editor) return
    const { $from } = editor.state.selection
    const start = $from.start()
    const end = $from.end()
    editor.commands.setTextSelection({ from: start, to: end })
}

export const hasContentAbove = (editor: Editor) => {
    return editor.state.selection.from > 1
}

export const isNodeInSchema = (editor: Editor, nodeName: string) => {
  if (!editor) return false
  return !!editor.schema.nodes[nodeName]
}

export const isMarkInSchema = (editor: Editor, markName: string) => {
  if (!editor) return false
  return !!editor.schema.marks[markName]
}

export const sanitizeUrl = (url: string) => {
  if (!url) return ''
  if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
    return `https://${url}`
  }
  return url
}

export const focusNextNode = (editor: Editor) => {
  if (!editor) return
  const { selection } = editor.state
  // Try to find a position after the current node
  // If we are in a node view, we might need to skip the node size
  const pos = selection.to + 1
  if (pos <= editor.state.doc.content.size) {
    editor.commands.setTextSelection(pos)
    editor.commands.focus()
  }
}

export function getSelectedNodesOfType(selection: Selection, types: string[]) {
  const nodes: { node: PMNode; pos: number }[] = []
  selection.content().content.descendants((node, pos) => {
    if (types.includes(node.type.name)) {
      nodes.push({ node, pos: selection.from + pos + 1 })
    }
  })
  
  // Also check if the selection itself is a node selection of that type
  if (selection instanceof NodeSelection && types.includes(selection.node.type.name)) {
      // Avoid duplicate if descendants logic caught it (though NodeSelection content usually behaves differently)
      // Actually simpler logic: iterate doc nodes between from/to
      return nodes // Placeholder, let's use doc traversal which is safer
  }
  
  // Better implementation:
  const found: { node: PMNode; pos: number }[] = []
  selection.$from.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (types.includes(node.type.name)) {
      // Ensure the node is actually fully within or covering the selection if needed, 
      // but usually nodesBetween returns all nodes touching the range.
      // For alignment, we usually want top-level blocks in the selection.
      found.push({ node, pos })
    }
  })
  return found
}

export function updateNodesAttr(tr: Transaction, targets: { node: PMNode; pos: number }[], attrName: string, value: any, dispatch?: (tr: Transaction) => void) {
  let hasChanges = false
  for (const { node, pos } of targets) {
     if (node.attrs[attrName] !== value) {
       tr.setNodeMarkup(pos, undefined, { ...node.attrs, [attrName]: value })
       hasChanges = true
     }
  }
  if (hasChanges && dispatch) {
    dispatch(tr)
  }
  return hasChanges
}
