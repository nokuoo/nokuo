import { reactive } from 'vue'
import type { TableHoverState } from '../types'

const EMPTY_HOVER_STATE: TableHoverState = {
  tablePos: null,
  rowIndex: null,
  colIndex: null,
  cellPos: null,
  tableRect: null,
  cellRect: null,
  rowRect: null,
  colRect: null,
  tableElement: null,
}

type TableHoverOwner = object

const hoverStates = new WeakMap<TableHoverOwner, TableHoverState>()

/**
 * Per-editor reactive hover state.
 * Shared between TableHoverPlugin (producer) and Vue overlay components (consumer),
 * but scoped to the editor instance to avoid cross-editor hover leakage.
 */
export function getTableHoverState(owner: TableHoverOwner): TableHoverState {
  const existing = hoverStates.get(owner)
  if (existing) return existing

  const nextState = reactive<TableHoverState>({ ...EMPTY_HOVER_STATE })
  hoverStates.set(owner, nextState)
  return nextState
}

export function updateTableHoverState(owner: TableHoverOwner, state: Partial<TableHoverState>) {
  Object.assign(getTableHoverState(owner), {
    ...EMPTY_HOVER_STATE,
    ...state,
  })
}

export function clearTableHoverState(owner: TableHoverOwner) {
  Object.assign(getTableHoverState(owner), EMPTY_HOVER_STATE)
}
