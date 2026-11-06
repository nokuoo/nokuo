/**
 * EditorPreview table style consistency test.
 * Verifies that the read-only editor renders with the same table CSS
 * that the editor uses (both go through TiptapEditor → table-v3.scss).
 */
import { describe, it, expect } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { TableV3 } from '../extensions/table-v3/table-v3'
import TableRow from '@tiptap/extension-table-row'
import { TableCellV3 } from '../extensions/table-v3/extensions/table-cell-v3'
import { TableHeaderV3 } from '../extensions/table-v3/extensions/table-header-v3'

const TABLE_HTML = `
<table>
  <tbody>
    <tr><th>H1</th><th>H2</th></tr>
    <tr><td>A1</td><td>B1</td></tr>
    <tr><td>A2</td><td>B2</td></tr>
  </tbody>
</table>
`

describe('EditorPreview table consistency', () => {
  it('editable editor and non-editable editor produce same table structure', () => {
    const editableEditor = new Editor({
      extensions: [StarterKit, TableV3.configure({ resizable: true }), TableRow, TableHeaderV3, TableCellV3],
      content: TABLE_HTML,
      editable: true,
    })

    const readOnlyEditor = new Editor({
      extensions: [StarterKit, TableV3.configure({ resizable: true }), TableRow, TableHeaderV3, TableCellV3],
      content: TABLE_HTML,
      editable: false,
    })

    // Both should produce the same HTML table structure
    const editableHtml = editableEditor.getHTML()
    const readOnlyHtml = readOnlyEditor.getHTML()

    // Both should contain a <table> element
    expect(editableHtml).toContain('<table')
    expect(readOnlyHtml).toContain('<table')
    expect(editableHtml).toContain('class="tableWrapper"')
    expect(readOnlyHtml).toContain('class="tableWrapper"')

    // Both should have the same number of rows
    const editableRows = (editableHtml.match(/<tr/g) || []).length
    const readOnlyRows = (readOnlyHtml.match(/<tr/g) || []).length
    expect(readOnlyRows).toBe(editableRows)

    // Both should have the same header cells
    const editableThs = (editableHtml.match(/<th/g) || []).length
    const readOnlyThs = (readOnlyHtml.match(/<th/g) || []).length
    expect(readOnlyThs).toBe(editableThs)
    expect(readOnlyHtml).toContain('<colgroup')

    editableEditor.destroy()
    readOnlyEditor.destroy()
  })

  it('non-editable editor should have isEditable = false', () => {
    const editor = new Editor({
      extensions: [StarterKit, TableV3.configure({ resizable: true }), TableRow, TableHeaderV3, TableCellV3],
      content: TABLE_HTML,
      editable: false,
    })

    expect(editor.isEditable).toBe(false)
    editor.destroy()
  })
})
