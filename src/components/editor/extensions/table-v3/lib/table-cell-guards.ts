import type { Editor } from '@tiptap/vue-3'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import type { Fragment } from '@tiptap/pm/model'

const TABLE_CONTEXT_NODE_NAMES = new Set([
  'table',
  'tableCell',
  'tableHeader',
  'table_cell',
  'table_header',
])

const TABLE_CELL_NODE_NAMES = new Set([
  'tableCell',
  'tableHeader',
  'table_cell',
  'table_header',
])

const ALLOWED_BLOCK_NODE_NAMES_IN_TABLE = new Set([
  'paragraph',
  'tableRow',
  'tableCell',
  'tableHeader',
  'table_row',
  'table_cell',
  'table_header',
])

export const TABLE_CONTENT_GUARD_BYPASS_META = 'tableV3AllowStructuralChange'

export function isSelectionInsideTable(editorOrState: Editor | EditorState) {
  const state = 'state' in editorOrState ? editorOrState.state : editorOrState
  const { $from } = state.selection

  for (let depth = $from.depth; depth > 0; depth--) {
    if (TABLE_CONTEXT_NODE_NAMES.has($from.node(depth).type.name)) {
      return true
    }
  }

  return false
}

export function isSelectionInsideTableCell(editorOrState: Editor | EditorState) {
  const state = 'state' in editorOrState ? editorOrState.state : editorOrState
  const { $from } = state.selection

  for (let depth = $from.depth; depth > 0; depth--) {
    if (TABLE_CELL_NODE_NAMES.has($from.node(depth).type.name)) {
      return true
    }
  }

  return false
}

export function setSelectedTableCellAttribute(
  editor: Editor,
  attributeName: string,
  value: unknown,
  legacyAttributeName?: string,
) {
  const { selection } = editor.state
  const tr = editor.state.tr
  let changed = false

  const updateCell = (pos: number, attrs: Record<string, unknown>) => {
    const nextAttrs: Record<string, unknown> = {
      ...attrs,
      [attributeName]: value,
    }

    if (legacyAttributeName) {
      nextAttrs[legacyAttributeName] = null
    }

    if (
      attrs[attributeName] === value &&
      (!legacyAttributeName || attrs[legacyAttributeName] == null)
    ) {
      return
    }

    tr.setNodeMarkup(pos, undefined, nextAttrs)
    changed = true
  }

  if (selection instanceof CellSelection) {
    selection.forEachCell((cell, pos) => {
      if (TABLE_CELL_NODE_NAMES.has(cell.type.name)) {
        updateCell(pos, cell.attrs as Record<string, unknown>)
      }
    })
  } else {
    const { $from } = selection

    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth)
      if (!TABLE_CELL_NODE_NAMES.has(node.type.name)) {
        continue
      }

      updateCell($from.before(depth), node.attrs as Record<string, unknown>)
      break
    }
  }

  if (!changed) {
    return false
  }

  editor.view.dispatch(tr)
  return true
}

const fragmentHasForbiddenTableContent = (fragment: Fragment): boolean => {
  let foundForbiddenNode = false

  fragment.forEach((node) => {
    if (foundForbiddenNode) {
      return
    }

    if (node.isBlock && !ALLOWED_BLOCK_NODE_NAMES_IN_TABLE.has(node.type.name)) {
      foundForbiddenNode = true
      return
    }

    if (node.content.size > 0 && fragmentHasForbiddenTableContent(node.content)) {
      foundForbiddenNode = true
    }
  })

  return foundForbiddenNode
}

export function transactionAddsForbiddenTableContent(tr: Transaction, state: EditorState) {
  if (!tr.docChanged || !isSelectionInsideTable(state)) {
    return false
  }

  return tr.steps.some((step) => {
    const slice = (step as any).slice
    return !!slice?.content && fragmentHasForbiddenTableContent(slice.content)
  })
}
