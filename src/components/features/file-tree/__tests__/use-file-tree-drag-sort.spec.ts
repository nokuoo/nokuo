import { describe, it, expect, vi } from 'vitest'
import { useFileTreeDragSort } from '../use-file-tree-drag-sort'

describe('useFileTreeDragSort', () => {
  const createStore = () => ({
    moveNode: vi.fn(),
    expandFolder: vi.fn(),
    isFolderExpanded: vi.fn(() => false),
    getNodeById: vi.fn((id: string) => {
      const nodes: Record<string, { id: string; type: 'file' | 'folder' }> = {
        'file-1': { id: 'file-1', type: 'file' },
        'file-2': { id: 'file-2', type: 'file' },
        'folder-1': { id: 'folder-1', type: 'folder' },
        'folder-2': { id: 'folder-2', type: 'folder' },
      }
      return nodes[id]
    }),
  })

  // ── 初始状态 ──────────────────────────────────────────────
  it('has correct initial state', () => {
    const sort = useFileTreeDragSort(createStore())

    expect(sort.isDragging.value).toBe(false)
    expect(sort.dragNodeId.value).toBeNull()
    expect(sort.dropTargetNodeId.value).toBeNull()
    expect(sort.dropPosition.value).toBeNull()
  })

  // ── 开始拖动 ──────────────────────────────────────────────
  it('handleDragStart sets drag state', () => {
    const sort = useFileTreeDragSort(createStore())

    sort.handleDragStart('file-1')

    expect(sort.dragNodeId.value).toBe('file-1')
    expect(sort.isDragging.value).toBe(true)
  })

  it('suppresses the source node click once after a drag starts', () => {
    const sort = useFileTreeDragSort(createStore())

    expect(sort.consumeClickSuppression('file-1')).toBe(false)

    sort.handleDragStart('file-1')

    expect(sort.consumeClickSuppression('file-1')).toBe(true)
    expect(sort.consumeClickSuppression('file-1')).toBe(false)
  })

  // ── 悬浮在文件节点上 ─────────────────────────────────────
  it('handleDragOverNode on file middle zone returns "after"', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')

    const pos = sort.handleDragOverNode('file-2', 20, 40)

    expect(pos).toBe('after')
    expect(sort.dropTargetNodeId.value).toBe('file-2')
    expect(sort.dropPosition.value).toBe('after')
  })

  it('handleDragOverNode on file top zone returns "before"', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')

    const pos = sort.handleDragOverNode('file-2', 5, 40)

    expect(pos).toBe('before')
    expect(sort.dropPosition.value).toBe('before')
  })

  // ── 悬浮在文件夹上 ───────────────────────────────────────
  it('handleDragOverNode on folder middle zone returns "inside"', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')

    const pos = sort.handleDragOverNode('folder-1', 20, 40)

    expect(pos).toBe('inside')
    expect(sort.dropTargetNodeId.value).toBe('folder-1')
    expect(sort.dropPosition.value).toBe('inside')
  })

  it('auto-expands a collapsed folder after hovering inside it', async () => {
    vi.useFakeTimers()
    try {
      const store = createStore()
      const sort = useFileTreeDragSort(store)
      sort.handleDragStart('file-1')

      sort.handleDragOverNode('folder-1', 20, 40)

      await vi.advanceTimersByTimeAsync(549)
      expect(store.expandFolder).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(store.expandFolder).toHaveBeenCalledWith('folder-1')
    } finally {
      vi.useRealTimers()
    }
  })

  it('cancels auto-expand when leaving the folder before the delay', async () => {
    vi.useFakeTimers()
    try {
      const store = createStore()
      const sort = useFileTreeDragSort(store)
      sort.handleDragStart('file-1')

      sort.handleDragOverNode('folder-1', 20, 40)
      sort.handleDragLeaveNode('folder-1')
      await vi.advanceTimersByTimeAsync(550)

      expect(store.expandFolder).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('handleDragOverNode on folder top zone returns "before"', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')

    const pos = sort.handleDragOverNode('folder-1', 5, 40)

    expect(pos).toBe('before')
  })

  // ── 拖到自己 → 忽略 ──────────────────────────────────────
  it('handleDragOverNode on self returns null and doesn\'t update target', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')

    const pos = sort.handleDragOverNode('file-1', 20, 40)

    expect(pos).toBeNull()
    expect(sort.dropTargetNodeId.value).toBeNull()
    expect(sort.dropPosition.value).toBeNull()
  })

  // ── 移出节点 → 清除目标 ──────────────────────────────────
  it('handleDragLeaveNode clears drop target when leaving current target', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('file-2', 20, 40)

    sort.handleDragLeaveNode('file-2')

    expect(sort.dropTargetNodeId.value).toBeNull()
    expect(sort.dropPosition.value).toBeNull()
  })

  it('handleDragLeaveNode ignores when leaving a different node', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('file-2', 20, 40)

    sort.handleDragLeaveNode('folder-1') // leaving a different node

    // drop target should remain file-2
    expect(sort.dropTargetNodeId.value).toBe('file-2')
  })

  // ── 执行放置 ─────────────────────────────────────────────
  it('executeDrop calls moveNode with correct args for "inside" position', () => {
    const store = createStore()
    const sort = useFileTreeDragSort(store)
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('folder-1', 20, 40) // inside

    sort.executeDrop()

    expect(store.moveNode).toHaveBeenCalledWith('file-1', 'folder-1', 'inside')
  })

  it('executeDrop calls moveNode for "before" position', () => {
    const store = createStore()
    const sort = useFileTreeDragSort(store)
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('file-2', 5, 40) // before

    sort.executeDrop()

    expect(store.moveNode).toHaveBeenCalledWith('file-1', 'file-2', 'before')
  })

  it('executeDrop calls moveNode for "after" position', () => {
    const store = createStore()
    const sort = useFileTreeDragSort(store)
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('file-2', 35, 40) // after

    sort.executeDrop()

    expect(store.moveNode).toHaveBeenCalledWith('file-1', 'file-2', 'after')
  })

  it('executeDrop resets all state after drop', async () => {
    const store = createStore()
    const sort = useFileTreeDragSort(store)
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('folder-1', 20, 40)

    await sort.executeDrop()

    expect(sort.isDragging.value).toBe(false)
    expect(sort.dragNodeId.value).toBeNull()
    expect(sort.dropTargetNodeId.value).toBeNull()
    expect(sort.dropPosition.value).toBeNull()
  })

  // ── 无目标时不执行 ───────────────────────────────────────
  it('executeDrop does nothing when no target is set', () => {
    const store = createStore()
    const sort = useFileTreeDragSort(store)
    sort.handleDragStart('file-1')
    // no handleDragOverNode called

    sort.executeDrop()

    expect(store.moveNode).not.toHaveBeenCalled()
    // state should still be reset
    expect(sort.isDragging.value).toBe(false)
  })

  it('executeDrop does nothing when not dragging', () => {
    const store = createStore()
    const sort = useFileTreeDragSort(store)

    sort.executeDrop()

    expect(store.moveNode).not.toHaveBeenCalled()
  })

  // ── 取消拖动 ─────────────────────────────────────────────
  it('cancelDrag resets all state', () => {
    const sort = useFileTreeDragSort(createStore())
    sort.handleDragStart('file-1')
    sort.handleDragOverNode('folder-1', 20, 40)

    sort.cancelDrag()

    expect(sort.isDragging.value).toBe(false)
    expect(sort.dragNodeId.value).toBeNull()
    expect(sort.dropTargetNodeId.value).toBeNull()
    expect(sort.dropPosition.value).toBeNull()
  })

  // ── 未知节点 → 忽略 ──────────────────────────────────────
  it('handleDragOverNode returns null for unknown node id', () => {
    const store = createStore()
    store.getNodeById = vi.fn((id: string) => undefined)
    const sort = useFileTreeDragSort(store)
    sort.handleDragStart('file-1')

    const pos = sort.handleDragOverNode('unknown-node', 20, 40)

    expect(pos).toBeNull()
    expect(sort.dropTargetNodeId.value).toBeNull()
  })
})
