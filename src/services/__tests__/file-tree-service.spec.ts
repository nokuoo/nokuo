import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { createFileTreeService } from '@/services/file-tree-service'
import type { FileNode } from '@/stores/files'

const ROOTS = {
  NOTES: 'root_notes',
  SNIPPETS: 'root_snippets',
  DIARIES: 'root_diaries',
  TRASH: 'root_trash',
}

const createNode = (overrides: Partial<FileNode> = {}): FileNode => ({
  id: overrides.id || 'node-1',
  name: overrides.name || 'node.md',
  type: overrides.type || 'file',
  parentId: overrides.parentId,
  path: overrides.path || overrides.name || 'node.md',
  content: overrides.content,
  children: overrides.children,
  createdAt: overrides.createdAt || new Date('2026-04-15T00:00:00.000Z'),
  updatedAt: overrides.updatedAt || new Date('2026-04-15T00:00:00.000Z'),
  deletedAt: overrides.deletedAt,
  originalParentId: overrides.originalParentId,
})

const createService = (initialNodes: FileNode[], vaultUnlocked = false) => {
  const files = ref(initialNodes)
  const currentFile = ref<FileNode | null>(initialNodes.find(node => node.type === 'file') || null)
  const expandedFolders = ref(new Set<string>())
  const saveToStorage = vi.fn(async () => {})
  const deleteContent = vi.fn(async () => {})
  const copyContent = vi.fn(async () => {})
  const purgeDocument = vi.fn(async () => {})
  const deleteDocument = vi.fn(async () => {})
  const restoreDocument = vi.fn(async () => {})
  let idCounter = 0
  const getNodeById = (id: string) => files.value.find(node => node.id === id)
  const getChildrenByParentId = (parentId?: string) => files.value.filter(node => node.parentId === parentId)
  const getFolderSubtreeHeight = (nodeId: string) => {
    const node = getNodeById(nodeId)
    if (!node || node.type !== 'folder') return 0

    const walk = (currentId: string): number => {
      const children = files.value.filter(child => child.parentId === currentId && child.type === 'folder')
      if (children.length === 0) {
        return 1
      }

      return 1 + Math.max(...children.map(child => walk(child.id)))
    }

    return walk(nodeId)
  }

  const service = createFileTreeService({
    files,
    currentFile,
    expandedFolders,
    isVaultUnlocked: () => vaultUnlocked,
    getNodeById,
    getChildrenByParentId,
    saveToStorage,
    deleteContent,
    copyContent,
    purgeDocument,
    deleteDocument,
    restoreDocument,
    generateId: () => `generated-${++idCounter}`,
    rootCategories: ROOTS,
    getFolderSubtreeHeight,
    validateFolderPlacement: () => ({ ok: true }),
    onFolderDepthLimitExceeded: vi.fn(),
  })

  return {
    files,
    currentFile,
    expandedFolders,
    saveToStorage,
    deleteContent,
    copyContent,
    purgeDocument,
    deleteDocument,
    restoreDocument,
    service,
  }
}

describe('file-tree-service', () => {
  it('permanently deletes nested files and clears current selection', async () => {
    const folder = createNode({ id: 'folder', type: 'folder', name: 'Folder', path: 'Folder', parentId: ROOTS.NOTES })
    const file = createNode({ id: 'file', name: 'doc.md', parentId: 'folder', path: 'Folder/doc.md' })
    const { files, currentFile, deleteContent, saveToStorage, service } = createService([folder, file])

    await service.permanentlyDeleteNode('folder')

    expect(files.value).toEqual([])
    expect(currentFile.value).toBeNull()
    expect(deleteContent).toHaveBeenCalledWith('file')
    expect(saveToStorage).toHaveBeenCalledTimes(2)
  })

  it('restores trashed files back to notes when the original parent is gone', async () => {
    const node = createNode({
      id: 'file',
      name: 'doc.md',
      parentId: ROOTS.TRASH,
      originalParentId: 'missing-folder',
      deletedAt: new Date('2026-04-15T00:00:00.000Z'),
      path: 'Trash/doc.md',
    })
    const { files, restoreDocument, service } = createService([node], true)

    await service.restoreNode('file')

    expect(files.value[0].parentId).toBe(ROOTS.NOTES)
    expect(files.value[0].originalParentId).toBeUndefined()
    expect(files.value[0].deletedAt).toBeUndefined()
    expect(files.value[0].path).toBe('doc.md')
    expect(restoreDocument).toHaveBeenCalledWith('file')
  })

  it('copies a file into a folder, duplicates content, and expands destination', async () => {
    const file = createNode({ id: 'file', name: 'doc.md', parentId: ROOTS.NOTES, path: 'doc.md' })
    const folder = createNode({ id: 'folder', type: 'folder', name: 'Folder', parentId: ROOTS.NOTES, path: 'Folder' })
    const setCurrentFile = vi.fn()
    const { files, expandedFolders, copyContent, saveToStorage, service } = createService([file, folder])

    await service.copyNode('file', 'folder', setCurrentFile)

    expect(files.value).toHaveLength(3)
    const copied = files.value.find(node => node.id === 'generated-1')
    expect(copied).toEqual(expect.objectContaining({
      parentId: 'folder',
      name: 'doc.md',
      path: 'Folder/doc.md',
    }))
    expect(copyContent).toHaveBeenCalledWith('file', 'generated-1')
    expect(expandedFolders.value.has('folder')).toBe(true)
    expect(setCurrentFile).toHaveBeenCalledWith(expect.objectContaining({ id: 'generated-1' }))
    expect(saveToStorage).toHaveBeenCalledTimes(1)
  })

  it('reorders a file after a later sibling without index shift bug', async () => {
    const folder = createNode({ id: 'folder', type: 'folder', name: 'Folder', parentId: ROOTS.NOTES, path: 'Folder' })
    const a = createNode({ id: 'a', name: 'a.md', parentId: 'folder', path: 'Folder/a.md' })
    const b = createNode({ id: 'b', name: 'b.md', parentId: 'folder', path: 'Folder/b.md' })
    const c = createNode({ id: 'c', name: 'c.md', parentId: 'folder', path: 'Folder/c.md' })
    const { files, service } = createService([folder, a, b, c])

    // 把 a 拖到 c 后面
    await service.moveNode('a', 'c', 'after')

    const ids = files.value.map(f => f.id)
    // folder, b, c, a
    expect(ids).toEqual(['folder', 'b', 'c', 'a'])
  })

  it('reorders a file before an earlier sibling correctly', async () => {
    const folder = createNode({ id: 'folder', type: 'folder', name: 'Folder', parentId: ROOTS.NOTES, path: 'Folder' })
    const a = createNode({ id: 'a', name: 'a.md', parentId: 'folder', path: 'Folder/a.md' })
    const b = createNode({ id: 'b', name: 'b.md', parentId: 'folder', path: 'Folder/b.md' })
    const c = createNode({ id: 'c', name: 'c.md', parentId: 'folder', path: 'Folder/c.md' })
    const { files, service } = createService([folder, a, b, c])

    // 把 c 拖到 a 前面
    await service.moveNode('c', 'a', 'before')

    const ids = files.value.map(f => f.id)
    // folder, c, a, b
    expect(ids).toEqual(['folder', 'c', 'a', 'b'])
  })

  it('waits for metadata persistence after moving a node', async () => {
    let persisted = false
    let resolveSave: (() => void) | undefined
    const folder = createNode({ id: 'folder', type: 'folder', name: 'Folder', parentId: ROOTS.NOTES, path: 'Folder' })
    const a = createNode({ id: 'a', name: 'a.md', parentId: 'folder', path: 'Folder/a.md' })
    const b = createNode({ id: 'b', name: 'b.md', parentId: 'folder', path: 'Folder/b.md' })
    const setup = createService([folder, a, b])
    setup.saveToStorage.mockImplementation(() => new Promise<void>((resolve) => {
      resolveSave = () => {
        persisted = true
        resolve()
      }
    }))

    const movePromise = setup.service.moveNode('a', 'b', 'after')

    expect(movePromise).toBeInstanceOf(Promise)
    expect(persisted).toBe(false)

    resolveSave?.()
    await movePromise

    expect(persisted).toBe(true)
  })
})
