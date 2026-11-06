import { describe, expect, it } from 'vitest'

import {
  clearTableHoverState,
  getTableHoverState,
  updateTableHoverState,
} from '../composables/useTableHoverStore'

describe('table hover state', () => {
  it('keeps hover state isolated per editor instance', () => {
    const editorA = { id: 'editor-a' }
    const editorB = { id: 'editor-b' }

    updateTableHoverState(editorA, { tablePos: 10, rowIndex: 1 })
    updateTableHoverState(editorB, { tablePos: 20, colIndex: 2 })

    expect(getTableHoverState(editorA).tablePos).toBe(10)
    expect(getTableHoverState(editorA).rowIndex).toBe(1)
    expect(getTableHoverState(editorA).colIndex).toBeNull()

    expect(getTableHoverState(editorB).tablePos).toBe(20)
    expect(getTableHoverState(editorB).rowIndex).toBeNull()
    expect(getTableHoverState(editorB).colIndex).toBe(2)
  })

  it('clears only the target editor hover state', () => {
    const editorA = { id: 'editor-a' }
    const editorB = { id: 'editor-b' }

    updateTableHoverState(editorA, { tablePos: 10, rowIndex: 1 })
    updateTableHoverState(editorB, { tablePos: 20, colIndex: 2 })

    clearTableHoverState(editorA)

    expect(getTableHoverState(editorA).tablePos).toBeNull()
    expect(getTableHoverState(editorA).rowIndex).toBeNull()

    expect(getTableHoverState(editorB).tablePos).toBe(20)
    expect(getTableHoverState(editorB).colIndex).toBe(2)
  })
})
