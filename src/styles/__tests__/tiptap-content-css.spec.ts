import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const css = fs.readFileSync(path.resolve(__dirname, '../tiptap-content.scss'), 'utf8')

describe('tiptap content global css', () => {
  it('keeps the drag handle plugin hit area constrained to the handle content', () => {
    const dragHandleRule = css.match(/\.drag-handle-plugin\s*\{[^}]+\}/)?.[0] ?? ''

    expect(dragHandleRule).toContain('display: inline-flex')
    expect(dragHandleRule).toContain('width: max-content')
    expect(dragHandleRule).toContain('height: max-content')
  })

  it('styles the ProseMirror dropcursor classes from the editor global stylesheet', () => {
    expect(css).toContain('.prosemirror-dropcursor-block')
    expect(css).toContain('.prosemirror-dropcursor-inline')
  })
})
