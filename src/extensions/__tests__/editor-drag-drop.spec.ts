import { describe, expect, it } from 'vitest'
import { getExtensions } from '../index'

describe('editor drag and drop extensions', () => {
  it('enables DropCursor so block dragging has a visible ProseMirror drop target', () => {
    const extensionNames = getExtensions().map(extension => extension.name)

    expect(extensionNames).toContain('dropCursor')
  })
})
