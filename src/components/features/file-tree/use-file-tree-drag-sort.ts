import { ref, type InjectionKey } from 'vue'
import { calculateDropPosition, type DropPosition } from './drop-position'

export interface DragSortStore {
  moveNode: (dragId: string, targetId: string, position: 'before' | 'after' | 'inside') => Promise<void> | void
  getNodeById: (id: string) => { type: 'file' | 'folder' } | undefined
  expandFolder?: (id: string) => void
  isFolderExpanded?: (id: string) => boolean
}

export type FileTreeDragSort = ReturnType<typeof useFileTreeDragSort>
export const FILE_TREE_DRAG_SORT_KEY: InjectionKey<FileTreeDragSort> = Symbol('fileTreeDragSort')
const AUTO_EXPAND_DELAY_MS = 550

/**
 * 文件树拖拽排序 composable。
 *
 * 使用 pointer events 代替 HTML5 DnD API，兼容 Tauri WebView。
 * 状态机：idle → dragging → idle
 *
 * 组件层负责 pointer events 和 DOM 查询（elementFromPoint），
 * 本 composable 只管理状态和业务逻辑，便于单元测试。
 */
export function useFileTreeDragSort(store: DragSortStore) {
  const isDragging = ref(false)
  const dragNodeId = ref<string | null>(null)
  const dropTargetNodeId = ref<string | null>(null)
  const dropPosition = ref<DropPosition | null>(null)
  const suppressClickNodeId = ref<string | null>(null)
  let autoExpandTimer: ReturnType<typeof setTimeout> | null = null
  let autoExpandTargetId: string | null = null

  function clearAutoExpandTimer() {
    if (autoExpandTimer) {
      clearTimeout(autoExpandTimer)
      autoExpandTimer = null
    }
    autoExpandTargetId = null
  }

  function scheduleAutoExpand(folderId: string) {
    if (!store.expandFolder) return
    if (store.isFolderExpanded?.(folderId)) return
    if (autoExpandTargetId === folderId && autoExpandTimer) return

    clearAutoExpandTimer()
    autoExpandTargetId = folderId
    autoExpandTimer = setTimeout(() => {
      store.expandFolder?.(folderId)
      clearAutoExpandTimer()
    }, AUTO_EXPAND_DELAY_MS)
  }

  function resetState() {
    clearAutoExpandTimer()
    isDragging.value = false
    dragNodeId.value = null
    dropTargetNodeId.value = null
    dropPosition.value = null
  }

  function handleDragStart(nodeId: string) {
    isDragging.value = true
    dragNodeId.value = nodeId
    suppressClickNodeId.value = nodeId
  }

  function consumeClickSuppression(nodeId: string) {
    if (suppressClickNodeId.value !== nodeId) return false
    suppressClickNodeId.value = null
    return true
  }

  /**
   * 指针悬浮在目标节点上时调用。
   * @returns 计算出的放置位置，如果目标无效或是自身则返回 null
   */
  function handleDragOverNode(
    targetNodeId: string,
    offsetY: number,
    height: number,
  ): DropPosition | null {
    if (!isDragging.value) return null
    if (!dragNodeId.value || dragNodeId.value === targetNodeId) return null

    const targetNode = store.getNodeById(targetNodeId)
    if (!targetNode) return null

    const pos = calculateDropPosition(offsetY, height, targetNode.type === 'folder')

    dropTargetNodeId.value = targetNodeId
    dropPosition.value = pos
    if (targetNode.type === 'folder' && pos === 'inside') {
      scheduleAutoExpand(targetNodeId)
    } else {
      clearAutoExpandTimer()
    }

    return pos
  }

  function handleDragLeaveNode(nodeId: string) {
    if (dropTargetNodeId.value === nodeId) {
      clearAutoExpandTimer()
      dropTargetNodeId.value = null
      dropPosition.value = null
    }
  }

  async function executeDrop() {
    if (!isDragging.value || !dragNodeId.value || !dropTargetNodeId.value || !dropPosition.value) {
      resetState()
      return
    }

    try {
      await store.moveNode(dragNodeId.value, dropTargetNodeId.value, dropPosition.value)
    } finally {
      resetState()
    }
  }

  function cancelDrag() {
    resetState()
  }

  return {
    isDragging,
    dragNodeId,
    dropTargetNodeId,
    dropPosition,
    handleDragStart,
    consumeClickSuppression,
    handleDragOverNode,
    handleDragLeaveNode,
    executeDrop,
    cancelDrag,
  }
}
