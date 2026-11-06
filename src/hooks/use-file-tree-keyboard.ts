import { ref, computed, type Ref } from 'vue'
import { type FileNode } from '@/stores/files'

interface UseFileTreeKeyboardOptions {
  displayedNodes: Ref<FileNode[]>
  expandedFolders: Ref<Set<string>>
  isRenaming: Ref<boolean>
  isTrash: boolean
  onSelect: (node: FileNode) => void
  onToggle: (nodeId: string) => void
  onExpand?: (nodeId: string) => void
  onCollapse?: (nodeId: string) => void
  onRename: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onCreateFile: () => void
  onCreateFolder: () => void
}

export function useFileTreeKeyboard(options: UseFileTreeKeyboardOptions) {
  const focusedNodeId = ref<string | null>(null)

  const flatVisibleNodes = computed(() => {
    const nodes = options.displayedNodes.value
    const expanded = options.expandedFolders.value
    const result: FileNode[] = []

    const walk = (items: FileNode[]) => {
      for (const node of items) {
        result.push(node)
        if (node.type === 'folder' && expanded.has(node.id) && node.children?.length) {
          walk(node.children)
        }
      }
    }

    walk(nodes)
    return result
  })

  const focusedIndex = computed(() => {
    if (!focusedNodeId.value) return -1
    return flatVisibleNodes.value.findIndex(n => n.id === focusedNodeId.value)
  })

  const focusedNode = computed(() => {
    const idx = focusedIndex.value
    return idx >= 0 ? flatVisibleNodes.value[idx] : null
  })

  const setFocus = (nodeId: string | null) => {
    focusedNodeId.value = nodeId
  }

  const handleKeydown = (event: KeyboardEvent) => {
    if (options.isRenaming.value) return

    const nodes = flatVisibleNodes.value
    if (nodes.length === 0) return

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault()
        if (!focusedNodeId.value) {
          focusedNodeId.value = nodes[0].id
        } else {
          const currentIdx = focusedIndex.value
          const nextIdx = Math.min(currentIdx + 1, nodes.length - 1)
          focusedNodeId.value = nodes[nextIdx].id
        }
        break
      }
      case 'ArrowUp': {
        event.preventDefault()
        if (!focusedNodeId.value) {
          focusedNodeId.value = nodes[nodes.length - 1].id
        } else {
          const currentIdx = focusedIndex.value
          const prevIdx = Math.max(currentIdx - 1, 0)
          focusedNodeId.value = nodes[prevIdx].id
        }
        break
      }
      case 'ArrowRight': {
        event.preventDefault()
        if (!focusedNode.value) break
        if (focusedNode.value.type === 'folder') {
          if (!options.expandedFolders.value.has(focusedNode.value.id)) {
            ;(options.onExpand || options.onToggle)(focusedNode.value.id)
          }
        }
        break
      }
      case 'ArrowLeft': {
        event.preventDefault()
        if (!focusedNode.value) break
        if (focusedNode.value.type === 'folder' && options.expandedFolders.value.has(focusedNode.value.id)) {
          ;(options.onCollapse || options.onToggle)(focusedNode.value.id)
        }
        break
      }
      case 'Enter': {
        event.preventDefault()
        if (focusedNode.value) {
          options.onSelect(focusedNode.value)
        }
        break
      }
      case 'F2': {
        event.preventDefault()
        if (focusedNodeId.value) {
          options.onRename(focusedNodeId.value)
        }
        break
      }
      case 'Delete': {
        if (!options.isTrash && focusedNodeId.value) {
          event.preventDefault()
          options.onDelete(focusedNodeId.value)
        }
        break
      }
      default: {
        const isMod = event.metaKey || event.ctrlKey
        if (isMod && event.key === 'n') {
          if (event.shiftKey) {
            event.preventDefault()
            options.onCreateFolder()
          } else {
            event.preventDefault()
            options.onCreateFile()
          }
        }
      }
    }
  }

  return {
    focusedNodeId,
    flatVisibleNodes,
    focusedNode,
    setFocus,
    handleKeydown,
  }
}
