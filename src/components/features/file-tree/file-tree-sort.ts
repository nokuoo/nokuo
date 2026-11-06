import type { FileNode, FileTreeViewConfig } from '@/stores/files'

interface SortFileTreeNodesOptions {
  expandedFolders?: Set<string>
}

const shouldSortChildren = (node: FileNode, options?: SortFileTreeNodesOptions) => {
  return !options?.expandedFolders || options.expandedFolders.has(node.id)
}

export const sortFileTreeNodes = (
  nodes: FileNode[],
  viewConfig: FileTreeViewConfig,
  options?: SortFileTreeNodesOptions,
): FileNode[] => {
  if (viewConfig.sortMode === 'manual') {
    return nodes.map((node) => ({
      ...node,
      children: node.children && shouldSortChildren(node, options)
        ? sortFileTreeNodes(node.children, viewConfig, options)
        : node.children,
    }))
  }

  const getTypeKey = (node: FileNode) => {
    if (node.type === 'folder') {
      return ''
    }

    const parts = node.name.split('.')
    return parts.length > 1 ? parts[parts.length - 1].toLocaleLowerCase() : ''
  }

  const compareNodes = (a: FileNode, b: FileNode) => {
    if (viewConfig.foldersFirst && a.type !== b.type) {
      return a.type === 'folder' ? -1 : 1
    }

    switch (viewConfig.sortMode) {
      case 'updatedAt':
        return b.updatedAt.getTime() - a.updatedAt.getTime() || a.name.localeCompare(b.name, 'zh-CN')
      case 'type': {
        const typeCompare = getTypeKey(a).localeCompare(getTypeKey(b), 'zh-CN')
        if (typeCompare !== 0) {
          return typeCompare
        }
        return a.name.localeCompare(b.name, 'zh-CN')
      }
      case 'name':
      default:
        return a.name.localeCompare(b.name, 'zh-CN')
    }
  }

  return nodes
    .map((node) => ({
      ...node,
      children: node.children && shouldSortChildren(node, options)
        ? sortFileTreeNodes(node.children, viewConfig, options)
        : node.children,
    }))
    .sort(compareNodes)
}
