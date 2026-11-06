import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const tableStyles = readFileSync(
  resolve(process.cwd(), 'src/components/editor/extensions/table-v3/table-v3.scss'),
  'utf8',
).replace(/\r\n/g, '\n')

function findRule(selector: string): string {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = tableStyles.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`))
  return match?.[1] ?? ''
}

describe('table v3 layout css', () => {
  it('keeps the table wrapper shrink-wrapped instead of forcing full editor width', () => {
    const wrapperRule = findRule('.ProseMirror .tableWrapper,\n.tiptap .tableWrapper')

    expect(wrapperRule).toContain('width: fit-content;')
    expect(wrapperRule).not.toMatch(/(^|\n)\s*width:\s*100%;/)
    expect(wrapperRule).toContain('border: none;')
    expect(wrapperRule).not.toContain('border: 1px solid')
  })
})
