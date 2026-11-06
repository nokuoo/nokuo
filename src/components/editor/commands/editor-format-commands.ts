import type { Editor } from '@tiptap/vue-3'

import {
  setTableCellBackgroundColor,
  setTableTextAlignment,
  setTableTextColor,
  type TableTextAlignment,
} from '../extensions/table-v3/lib/table-actions'
import { isSelectionInCell } from '../extensions/table-v3/lib/tiptap-table-utils'

function normalizeUnsettableColor(color: string | null): string {
  return color ?? 'transparent'
}

function normalizeUnsettableTextColor(color: string | null): string {
  return color ?? 'inherit'
}

export function getEditorBackgroundColor(editor: Editor): string | null {
  if (isSelectionInCell(editor.state)) {
    return editor.getAttributes('tableCell').backgroundColor
      ?? editor.getAttributes('tableHeader').backgroundColor
      ?? null
  }

  return editor.getAttributes('highlight').color ?? null
}

export function applyEditorBackgroundColor(editor: Editor, color: string | null): boolean {
  if (isSelectionInCell(editor.state)) {
    return setTableCellBackgroundColor(editor, normalizeUnsettableColor(color))
  }

  if (color) {
    return editor.chain().focus().setHighlight({ color }).run()
  }

  return editor.chain().focus().unsetHighlight().run()
}

export function getEditorTextColor(editor: Editor): string | null {
  return editor.getAttributes('textStyle').color ?? null
}

export function applyEditorTextColor(editor: Editor, color: string | null): boolean {
  if (isSelectionInCell(editor.state)) {
    return setTableTextColor(editor, normalizeUnsettableTextColor(color))
  }

  if (color) {
    return editor.chain().focus().setColor(color).run()
  }

  return editor.chain().focus().unsetColor().run()
}

export function getEditorTextAlignment(editor: Editor): TableTextAlignment | null {
  if (isSelectionInCell(editor.state)) {
    return editor.getAttributes('tableCell').textAlign
      ?? editor.getAttributes('tableHeader').textAlign
      ?? null
  }

  return editor.getAttributes('paragraph').textAlign
    ?? editor.getAttributes('heading').textAlign
    ?? null
}

export function applyEditorTextAlignment(editor: Editor, align: TableTextAlignment): boolean {
  if (isSelectionInCell(editor.state)) {
    return setTableTextAlignment(editor, align)
  }

  return editor.chain().focus().setTextAlign(align).run()
}
