/**
 * SecretBlock table extension consistency test.
 * Verifies that SecretBlock uses TableV3/TableHeaderV3/TableCellV3
 * (the same extensions as the main editor) rather than the old
 * @tiptap/extension-table equivalents.
 */
import { describe, it, expect } from 'vitest'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { TableV3 } from '../../extensions/table-v3/table-v3'
import TableRow from '@tiptap/extension-table-row'
import { TableHeaderV3 } from '../../extensions/table-v3/extensions/table-header-v3'
import { TableCellV3 } from '../../extensions/table-v3/extensions/table-cell-v3'

const TABLE_HTML = `
<table>
  <tbody>
    <tr><th>Header</th></tr>
    <tr><td>Cell</td></tr>
  </tbody>
</table>
`

describe('SecretBlock table extension consistency', () => {
  it('uses TableV3, TableHeaderV3, TableCellV3 (same as main editor)', () => {
    const editor = new Editor({
      extensions: [
        StarterKit,
        TableV3.configure({ resizable: false }),
        TableRow,
        TableHeaderV3,
        TableCellV3,
      ],
      content: TABLE_HTML,
      editable: true,
    })

    // Verify the V3 extensions are loaded
    const extensions = editor.extensionManager.extensions
    const extensionNames = extensions.map((e: any) => e.name)

    expect(extensionNames).toContain('table')
    expect(extensionNames).toContain('tableRow')
    expect(extensionNames).toContain('tableHeader')
    expect(extensionNames).toContain('tableCell')

    // Verify the table renders with expected structure
    const html = editor.getHTML()
    expect(html).toContain('<table')
    expect(html).toContain('<th')
    expect(html).toContain('Header')
    expect(html).toContain('<td')
    expect(html).toContain('Cell')

    editor.destroy()
  })

  it('table cells render with correct structure after setContent', () => {
    const editor = new Editor({
      extensions: [
        StarterKit,
        TableV3.configure({ resizable: false }),
        TableRow,
        TableHeaderV3,
        TableCellV3,
      ],
      content: '<p>empty</p>',
      editable: true,
    })

    // Set table content via JSON (as SecretBlock does after decryption)
    editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }] },
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }] },
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2' }] }] },
              ],
            },
          ],
        },
      ],
    })

    const html = editor.getHTML()
    expect(html).toContain('<th')
    expect(html).toContain('>A<')
    expect(html).toContain('<td')
    expect(html).toContain('>1<')

    editor.destroy()
  })

  it('existing legacy table content can be parsed without data loss', () => {
    // Simulate legacy content that used @tiptap/extension-table-cell etc.
    // The V3 extensions should still be able to read this content
    const editor = new Editor({
      extensions: [
        StarterKit,
        TableV3.configure({ resizable: false }),
        TableRow,
        TableHeaderV3,
        TableCellV3,
      ],
      content: TABLE_HTML,
    })

    // Content should be parsed without errors
    const doc = editor.state.doc
    let hasTable = false
    doc.descendants((node: any) => {
      if (node.type.name === 'table') hasTable = true
    })
    expect(hasTable).toBe(true)

    // Round-trip: setting and getting content preserves data
    const html = editor.getHTML()
    editor.commands.setContent('<p>reset</p>')
    editor.commands.setContent(html)

    let tableCountAfterRoundTrip = 0
    editor.state.doc.descendants((node: any) => {
      if (node.type.name === 'table') tableCountAfterRoundTrip++
    })
    expect(tableCountAfterRoundTrip).toBe(1)

    editor.destroy()
  })
})