import type { Ref } from 'vue'
import type { FileNode } from '@/stores/files'

interface FileTreeServiceOptions {
  files: Ref<FileNode[]>
  currentFile: Ref<FileNode | null>
  expandedFolders: Ref<Set<string>>
  isVaultUnlocked: () => boolean
  getNodeById: (id: string) => FileNode | undefined
  getChildrenByParentId: (parentId?: string) => FileNode[]
  saveToStorage: () => Promise<void> | void
  deleteContent: (id: string) => Promise<void>
  copyContent: (sourceId: string, targetId: string) => Promise<void>
  purgeDocument: (id: string) => Promise<void>
  deleteDocument: (id: string) => Promise<void>
  restoreDocument: (id: string) => Promise<void>
  generateId: () => string
  rootCategories: Record<string, string>
  getFolderSubtreeHeight: (nodeId: string) => number
  validateFolderPlacement: (parentId: string | undefined, folderHeight?: number) => { ok: boolean; message?: string }
  onFolderDepthLimitExceeded: (message: string) => void
}

export const createFileTreeService = ({
  files,
  currentFile,
  expandedFolders,
  isVaultUnlocked,
  getNodeById,
  getChildrenByParentId,
  saveToStorage,
  deleteContent,
  copyContent,
  purgeDocument,
  deleteDocument,
  restoreDocument,
  generateId,
  rootCategories,
  getFolderSubtreeHeight,
  validateFolderPlacement,
  onFolderDepthLimitExceeded,
}: FileTreeServiceOptions) => {
  const rootCategoryIds = Object.values(rootCategories)

  const updateNodePath = (node: FileNode) => {
    const parentPath = node.parentId ? getNodeById(node.parentId)?.path || '' : ''
    node.path = parentPath ? `${parentPath}/${node.name}` : node.name

    if (node.type === 'folder') {
      const children = getChildrenByParentId(node.id)
      children.forEach(child => updateNodePath(child))
    }
  }

  const permanentlyDeleteNode = async (id: string): Promise<void> => {
    if (rootCategoryIds.includes(id)) {
      console.warn('Cannot delete root category folder')
      return
    }

    const node = getNodeById(id)
    if (!node) return

    if (node.type === 'folder') {
      const children = files.value.filter(f => f.parentId === id)
      for (const child of children) {
        await permanentlyDeleteNode(child.id)
      }
    }

    const index = files.value.findIndex(f => f.id === id)
    if (index > -1) {
      files.value.splice(index, 1)
      if (node.type === 'file') {
        if (isVaultUnlocked()) {
          try {
            await purgeDocument(id)
          } catch (error) {
            console.error('[Files] Failed to purge document:', error)
            throw error
          }
        } else {
          await deleteContent(id)
        }
      }
    }

    if (currentFile.value?.id === id) {
      currentFile.value = null
    }

    await saveToStorage()
  }

  const moveToTrash = async (id: string) => {
    const node = getNodeById(id)
    if (!node) return

    node.originalParentId = node.parentId
    node.parentId = rootCategories.TRASH
    node.deletedAt = new Date()

    updateNodePath(node)

    if (node.type === 'file' && isVaultUnlocked()) {
      try {
        await deleteDocument(id)
      } catch (error) {
        console.error('[Files] Failed to delete document:', error)
        node.parentId = node.originalParentId
        node.originalParentId = undefined
        node.deletedAt = undefined
        updateNodePath(node)
        throw error
      }
    }

    if (currentFile.value?.id === id) {
      currentFile.value = null
    }

    await saveToStorage()
  }

  const restoreNode = async (id: string) => {
    const node = getNodeById(id)
    if (!node) return

    if (rootCategoryIds.includes(id)) {
      console.warn('Cannot restore root category folder')
      return
    }

    let targetParentId = node.originalParentId

    if (targetParentId && !getNodeById(targetParentId) && !rootCategoryIds.includes(targetParentId)) {
      targetParentId = rootCategories.NOTES
    }

    if (!targetParentId) {
      targetParentId = rootCategories.NOTES
    }

    node.parentId = targetParentId
    node.originalParentId = undefined
    node.deletedAt = undefined

    updateNodePath(node)
    if (node.type === 'file' && isVaultUnlocked()) {
      try {
        await restoreDocument(id)
      } catch (error) {
        console.error('[Files] Failed to restore document:', error)
        node.parentId = rootCategories.TRASH
        node.originalParentId = targetParentId
        node.deletedAt = new Date()
        updateNodePath(node)
        throw error
      }
    }

    await saveToStorage()
  }

  const emptyTrash = async () => {
    const trashItems = files.value.filter(f => f.parentId === rootCategories.TRASH)
    for (const item of trashItems) {
      await permanentlyDeleteNode(item.id)
    }
  }

  const deleteNode = async (id: string) => {
    const node = getNodeById(id)
    if (!node) return

    if (rootCategoryIds.includes(id)) {
      console.warn('Cannot delete root category folder')
      return
    }

    let current = node
    let isInTrash = false
    while (current.parentId) {
      if (current.parentId === rootCategories.TRASH) {
        isInTrash = true
        break
      }
      const parent = getNodeById(current.parentId)
      if (!parent) break
      current = parent
    }

    if (isInTrash) {
      await permanentlyDeleteNode(id)
    } else {
      await moveToTrash(id)
    }
  }

  const renameNode = (id: string, newName: string) => {
    const node = getNodeById(id)
    if (!node) return

    node.name = newName
    node.updatedAt = new Date()
    updateNodePath(node)
    void saveToStorage()
  }

  const moveNode = async (dragId: string, targetId: string, position: 'before' | 'after' | 'inside') => {
    if (dragId === targetId) return

    const dragNode = getNodeById(dragId)
    const targetNode = getNodeById(targetId)
    if (!dragNode || !targetNode) return

    if (dragNode.type === 'folder') {
      let current = targetNode
      while (current.parentId) {
        if (current.parentId === dragId) return
        const parent = getNodeById(current.parentId)
        if (!parent) break
        current = parent
      }
    }

    let newParentId = dragNode.parentId
    let insertIndex = -1

    if (position === 'inside') {
      if (targetNode.type !== 'folder') return
      newParentId = targetNode.id
      insertIndex = files.value.length
    } else {
      newParentId = targetNode.parentId
      const targetIndex = files.value.findIndex(f => f.id === targetId)
      if (targetIndex === -1) {
        files.value.push(dragNode)
        await saveToStorage()
        return
      }

      insertIndex = position === 'before' ? targetIndex : targetIndex + 1
    }

    if (dragNode.type === 'folder') {
      const validation = validateFolderPlacement(newParentId, getFolderSubtreeHeight(dragId))
      if (!validation.ok) {
        onFolderDepthLimitExceeded(validation.message || 'Folder depth limit exceeded')
        return
      }
    }

    const dragIndex = files.value.findIndex(f => f.id === dragId)

    // 移除前先修正插入索引：如果被拖节点在目标之前，移除后目标索引会偏移 -1
    if (position !== 'inside' && dragIndex > -1 && dragIndex < insertIndex) {
      insertIndex--
    }

    if (dragIndex > -1) {
      files.value.splice(dragIndex, 1)
    }

    dragNode.parentId = newParentId

    if (insertIndex >= files.value.length) {
      files.value.push(dragNode)
    } else {
      files.value.splice(insertIndex, 0, dragNode)
    }

    updateNodePath(dragNode)

    if (position === 'inside' && !expandedFolders.value.has(targetId)) {
      expandedFolders.value.add(targetId)
    }

    await saveToStorage()
  }

  const copyNode = async (
    id: string,
    targetParentId: string | undefined,
    setCurrentFile: (file: FileNode | null) => Promise<void> | void
  ) => {
    const node = getNodeById(id)
    if (!node) return

    const destParentId = targetParentId !== undefined ? targetParentId : node.parentId

    if (destParentId) {
      let current = getNodeById(destParentId)
      while (current) {
        if (current.id === id) return
        if (current.parentId) {
          current = getNodeById(current.parentId)
        } else {
          break
        }
      }
    }

    if (node.type === 'folder') {
      const validation = validateFolderPlacement(destParentId, getFolderSubtreeHeight(id))
      if (!validation.ok) {
        onFolderDepthLimitExceeded(validation.message || 'Folder depth limit exceeded')
        return
      }
    }

    const clone = async (source: FileNode, parentId?: string): Promise<FileNode> => {
      const newId = generateId()
      let newName = source.name
      if (parentId === node.parentId && source.id === node.id) {
        newName = `${source.name} (副本)`
      }

      const newNode: FileNode = {
        ...source,
        id: newId,
        parentId,
        name: newName,
        path: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      }

      if (source.type === 'file') {
        await copyContent(source.id, newId)
      }

      return newNode
    }

    const nodesToPush: FileNode[] = []

    const processClone = async (originalId: string, newParentId?: string) => {
      const originalNode = getNodeById(originalId)
      if (!originalNode) return

      const newNode = await clone(originalNode, newParentId)
      nodesToPush.push(newNode)

      if (originalNode.type === 'folder') {
        const children = files.value.filter(f => f.parentId === originalId)
        for (const child of children) {
          await processClone(child.id, newNode.id)
        }
      }
    }

    await processClone(id, destParentId)

    files.value.push(...nodesToPush)
    nodesToPush.forEach(node => updateNodePath(node))

    if (destParentId && !expandedFolders.value.has(destParentId)) {
      expandedFolders.value.add(destParentId)
    }

    if (nodesToPush.length > 0) {
      await setCurrentFile(nodesToPush[0])
    }

    await saveToStorage()
  }

  return {
    updateNodePath,
    permanentlyDeleteNode,
    moveToTrash,
    restoreNode,
    emptyTrash,
    deleteNode,
    renameNode,
    moveNode,
    copyNode,
  }
}
