import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle } from '@tiptap/extension-text-style'
import { Color } from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import TableRow from '@tiptap/extension-table-row'
import TextAlign from '@tiptap/extension-text-align'

import { TableV3 } from '../../extensions/table-v3/table-v3'
import { TableCellV3 } from '../../extensions/table-v3/extensions/table-cell-v3'
import { TableHeaderV3 } from '../../extensions/table-v3/extensions/table-header-v3'
import { selectCellsByCoords } from '../../extensions/table-v3/lib/tiptap-table-utils'
import {
  applyEditorBackgroundColor,
  applyEditorTextAlignment,
  applyEditorTextColor,
  getEditorBackgroundColor,
  getEditorTextAlignment,
  getEditorTextColor,
} from '../editor-format-commands'

const createEditor = (content: string) =>
  new Editor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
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

const getCellAttrs = (editor: Editor, rowIndex: number, colIndex: number) => {
  const tablePos = findTablePos(editor)
  const tableNode = tablePos === null ? null : editor.state.doc.nodeAt(tablePos)
  if (!tableNode) return null
  return tableNode.child(rowIndex).child(colIndex).attrs
}

describe('editor format commands', () => {
  it('applies background color as a highlight outside tables', () => {
    const editor = createEditor('<p>Hello world</p>')

    editor.commands.setTextSelection({ from: 1, to: 6 })
    expect(applyEditorBackgroundColor(editor, '#fff7df')).toBe(true)

    expect(editor.getAttributes('highlight').color).toBe('#fff7df')
    expect(getEditorBackgroundColor(editor)).toBe('#fff7df')
    editor.destroy()
  })

  it('applies background color to the selected table cell instead of highlight', () => {
    const editor = createEditor(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!
    selectCellsByCoords(editor, tablePos, [{ row: 0, col: 0 }], {
      mode: 'dispatch',
      dispatch: editor.view.dispatch.bind(editor.view),
    })

    expect(applyEditorBackgroundColor(editor, '#fff7df')).toBe(true)

    expect(getCellAttrs(editor, 0, 0)?.backgroundColor).toBe('#fff7df')
    expect(editor.getAttributes('highlight').color).toBeUndefined()
    expect(getEditorBackgroundColor(editor)).toBe('#fff7df')
    editor.destroy()
  })

  it('clears table cell background when color is null', () => {
    const editor = createEditor(`
      <table>
        <tr><td data-background-color="#fff7df" style="background-color: #fff7df">A</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!
    selectCellsByCoords(editor, tablePos, [{ row: 0, col: 0 }], {
      mode: 'dispatch',
      dispatch: editor.view.dispatch.bind(editor.view),
    })

    expect(applyEditorBackgroundColor(editor, null)).toBe(true)

    expect(getCellAttrs(editor, 0, 0)?.backgroundColor).toBeNull()
    expect(getEditorBackgroundColor(editor)).toBeNull()
    editor.destroy()
  })

  it('applies text color through textStyle outside tables', () => {
    const editor = createEditor('<p>Hello world</p>')

    editor.commands.setTextSelection({ from: 1, to: 6 })
    expect(applyEditorTextColor(editor, '#d14343')).toBe(true)

    expect(editor.getAttributes('textStyle').color).toBe('#d14343')
    expect(getEditorTextColor(editor)).toBe('#d14343')

    expect(applyEditorTextColor(editor, null)).toBe(true)
    expect(getEditorTextColor(editor)).toBeNull()
    editor.destroy()
  })

  it('applies text color to selected table cell content', () => {
    const editor = createEditor(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!
    selectCellsByCoords(editor, tablePos, [{ row: 0, col: 0 }], {
      mode: 'dispatch',
      dispatch: editor.view.dispatch.bind(editor.view),
    })

    expect(applyEditorTextColor(editor, '#d14343')).toBe(true)

    expect(editor.getAttributes('textStyle').color).toBe('#d14343')
    expect(getEditorTextColor(editor)).toBe('#d14343')
    editor.destroy()
  })

  it('applies text alignment to paragraphs outside tables', () => {
    const editor = createEditor('<p>Hello world</p>')

    editor.commands.setTextSelection({ from: 1, to: 6 })
    expect(applyEditorTextAlignment(editor, 'center')).toBe(true)

    expect(editor.getAttributes('paragraph').textAlign).toBe('center')
    expect(getEditorTextAlignment(editor)).toBe('center')
    editor.destroy()
  })

  it('applies text alignment to selected table cells instead of paragraph alignment', () => {
    const editor = createEditor(`
      <table>
        <tr><td>A</td><td>B</td></tr>
      </table>
    `)
    const tablePos = findTablePos(editor)!
    selectCellsByCoords(editor, tablePos, [{ row: 0, col: 0 }], {
      mode: 'dispatch',
      dispatch: editor.view.dispatch.bind(editor.view),
    })

    expect(applyEditorTextAlignment(editor, 'right')).toBe(true)

    expect(getCellAttrs(editor, 0, 0)?.textAlign).toBe('right')
    expect(editor.getAttributes('paragraph').textAlign).toBeNull()
    expect(getEditorTextAlignment(editor)).toBe('right')
    editor.destroy()
  })
})
