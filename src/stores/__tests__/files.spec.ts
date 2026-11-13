import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { FileNode } from '../files'
import { useFilesStore } from '../files'
import { useVaultStore } from '../vault'
import { useSyncStore } from '../sync'
import { notificationService } from '@/services/notification-service'

const hostMock = vi.hoisted(() => ({
  runtime: {
    hasNativeHost: false,
    isDesktop: false,
    kind: 'browser',
    platform: 'test',
    versions: { node: process.versions.node },
  },
  storage: {
    getValue: vi.fn(),
    setValue: vi.fn(),
  },
}))

vi.mock('@/platform/host', () => ({
  host: hostMock,
}))

const createFileNode = (overrides: Partial<FileNode> = {}): FileNode => ({
  id: overrides.id || 'file-1',
  name: overrides.name || 'Original.md',
  type: overrides.type || 'file',
  parentId: Object.prototype.hasOwnProperty.call(overrides, 'parentId') ? overrides.parentId : 'root_notes',
  path: overrides.path || overrides.name || 'Original.md',
  content: overrides.content,
  children: overrides.children,
  createdAt: overrides.createdAt || new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: overrides.updatedAt || new Date('2026-06-12T00:00:00.000Z'),
  deletedAt: overrides.deletedAt,
  originalParentId: overrides.originalParentId,
  isFavorite: overrides.isFavorite,
})

describe('files store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('keeps current file canonical when selected from a cloned tree node', async () => {
    const filesStore = useFilesStore()
    const canonicalFile = createFileNode()
    const treeClone = { ...canonicalFile, children: [] }

    filesStore.files.push(canonicalFile)
    await filesStore.setCurrentFile(treeClone)
    filesStore.renameNode(canonicalFile.id, 'Renamed.md')

    expect(filesStore.currentFile).toBe(filesStore.files[0])
    expect(filesStore.currentFile?.name).toBe('Renamed.md')
  })

  it('waits for the active editor to save before switching files', async () => {
    const filesStore = useFilesStore()
    const first = createFileNode({ id: 'first', content: 'first' })
    const second = createFileNode({ id: 'second', content: 'second' })
    filesStore.files.push(first, second)
    await filesStore.setCurrentFile(first)

    let finishSave!: () => void
    const saver = vi.fn(() => new Promise<void>(resolve => { finishSave = resolve }))
    const unregister = useSyncStore().registerCurrentEditorSaver(saver)
    const switching = filesStore.setCurrentFile(second)
    expect(saver).toHaveBeenCalledOnce()
    expect(filesStore.currentFile?.id).toBe('first')
    finishSave()
    await switching
    expect(filesStore.currentFile?.id).toBe('second')
    unregister()
  })

  it('keeps the current file open when saving before a switch fails', async () => {
    const filesStore = useFilesStore()
    const first = createFileNode({ id: 'first', content: 'first' })
    const second = createFileNode({ id: 'second', content: 'second' })
    filesStore.files.push(first, second)
    await filesStore.setCurrentFile(first)
    const notify = vi.spyOn(notificationService, 'error').mockImplementation(() => {})
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const unregister = useSyncStore().registerCurrentEditorSaver(async () => { throw new Error('save failed') })
    await filesStore.setCurrentFile(second)
    expect(filesStore.currentFile?.id).toBe('first')
    expect(notify).toHaveBeenCalled()
    unregister()
    notify.mockRestore()
    log.mockRestore()
  })

  it('keeps the latest choice when file switches overlap', async () => {
    const filesStore = useFilesStore()
    const first = createFileNode({ id: 'first', content: 'first' })
    const second = createFileNode({ id: 'second', content: 'second' })
    const third = createFileNode({ id: 'third', content: 'third' })
    filesStore.files.push(first, second, third)
    await filesStore.setCurrentFile(first)
    const finishSaves: Array<() => void> = []
    const unregister = useSyncStore().registerCurrentEditorSaver(() => new Promise<void>(resolve => finishSaves.push(resolve)))
    const selectSecond = filesStore.setCurrentFile(second)
    const selectThird = filesStore.setCurrentFile(third)
    expect(finishSaves).toHaveLength(2)
    finishSaves[1]()
    await selectThird
    finishSaves[0]()
    await selectSecond
    expect(filesStore.currentFile?.id).toBe('third')
    unregister()
  })

  it('does not flush plaintext after the native vault is locked', async () => {
    const filesStore = useFilesStore()
    const first = createFileNode({ id: 'first', content: 'first' })
    filesStore.files.push(first)
    await filesStore.setCurrentFile(first)
    const saver = vi.fn(async () => {})
    const unregister = useSyncStore().registerCurrentEditorSaver(saver)
    hostMock.runtime.hasNativeHost = true
    try {
      await filesStore.setCurrentFile(null)
      expect(saver).not.toHaveBeenCalled()
    } finally {
      hostMock.runtime.hasNativeHost = false
      unregister()
    }
  })

  it('exposes indexed children by parent in stored order', () => {
    const filesStore = useFilesStore()

    filesStore.files.push(
      createFileNode({ id: 'root_notes', name: 'Notes', type: 'folder', parentId: undefined }),
      createFileNode({ id: 'b', name: 'b.md', parentId: 'root_notes' }),
      createFileNode({ id: 'a', name: 'a.md', parentId: 'root_notes' }),
    )

    expect(filesStore.getChildrenByParentId('root_notes').map(node => node.id)).toEqual(['b', 'a'])
  })

  it('debounces expanded folder persistence', async () => {
    vi.useFakeTimers()
    try {
      const filesStore = useFilesStore()

      filesStore.toggleFolder('folder-a')
      filesStore.toggleFolder('folder-b')

      expect(localStorage.getItem('filesData')).toBeNull()

      await vi.advanceTimersByTimeAsync(399)
      expect(localStorage.getItem('filesData')).toBeNull()

      await vi.advanceTimersByTimeAsync(1)
      const stored = JSON.parse(localStorage.getItem('nokuo_file_tree_expanded_folders') || '[]')
      expect(stored).toEqual(['folder-a', 'folder-b'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('expands and collapses folders idempotently', () => {
    const filesStore = useFilesStore()

    filesStore.expandFolder('folder-a')
    filesStore.expandFolder('folder-a')
    expect(Array.from(filesStore.expandedFolders)).toEqual(['folder-a'])

    filesStore.collapseFolder('folder-a')
    filesStore.collapseFolder('folder-a')
    expect(Array.from(filesStore.expandedFolders)).toEqual([])
  })

  it('preserves descendant expansion state when a parent folder collapses', () => {
    const filesStore = useFilesStore()

    filesStore.files.push(
      createFileNode({ id: 'root_notes', name: 'Notes', type: 'folder', parentId: undefined }),
      createFileNode({ id: 'parent', name: 'Parent', type: 'folder', parentId: 'root_notes' }),
      createFileNode({ id: 'child', name: 'Child', type: 'folder', parentId: 'parent' }),
      createFileNode({ id: 'grandchild', name: 'Grandchild', type: 'folder', parentId: 'child' }),
    )

    filesStore.expandFolder('parent')
    filesStore.expandFolder('child')
    filesStore.expandFolder('grandchild')

    filesStore.collapseFolder('parent')

    expect(Array.from(filesStore.expandedFolders)).toEqual(['child', 'grandchild'])
  })

  it('leaves descendant expansion state unchanged when a closed parent collapses again', () => {
    const filesStore = useFilesStore()

    filesStore.files.push(
      createFileNode({ id: 'root_notes', name: 'Notes', type: 'folder', parentId: undefined }),
      createFileNode({ id: 'parent', name: 'Parent', type: 'folder', parentId: 'root_notes' }),
      createFileNode({ id: 'child', name: 'Child', type: 'folder', parentId: 'parent' }),
    )

    filesStore.expandFolder('child')
    filesStore.collapseFolder('parent')

    expect(Array.from(filesStore.expandedFolders)).toEqual(['child'])
  })

  it('opens a collapsed parent without clearing descendant folders', () => {
    const filesStore = useFilesStore()

    filesStore.files.push(
      createFileNode({ id: 'root_notes', name: 'Notes', type: 'folder', parentId: undefined }),
      createFileNode({ id: 'parent', name: 'Parent', type: 'folder', parentId: 'root_notes' }),
      createFileNode({ id: 'child', name: 'Child', type: 'folder', parentId: 'parent' }),
      createFileNode({ id: 'grandchild', name: 'Grandchild', type: 'folder', parentId: 'child' }),
    )

    filesStore.expandFolder('child')
    filesStore.expandFolder('grandchild')

    filesStore.expandFolder('parent')

    expect(Array.from(filesStore.expandedFolders)).toEqual(['child', 'grandchild', 'parent'])
  })

  it('keeps expanded folders local when a Vault is unlocked', async () => {
    vi.useFakeTimers()
    try {
      hostMock.runtime.hasNativeHost = true
      const vaultStore = useVaultStore()
      vaultStore.state.vaultRoot = 'F:/Vault'
      vaultStore.state.vaultConfig = { vaultId: 'vault-1' } as any
      vaultStore.state.isUnlocked = true
      vaultStore.state.manifest = { nodes: [], docs: {}, expandedFolders: ['legacy-folder'] } as any
      const updateIndex = vi.spyOn(vaultStore, 'updateIndex').mockResolvedValue(undefined as any)
      const filesStore = useFilesStore()

      filesStore.toggleFolder('folder-a')
      await vi.advanceTimersByTimeAsync(400)

      expect(updateIndex).not.toHaveBeenCalled()
      expect(hostMock.storage.setValue).toHaveBeenCalledWith('nokuo_file_tree_expanded_folders', ['folder-a'])
      updateIndex.mockRestore()
    } finally {
      hostMock.runtime.hasNativeHost = false
      vi.useRealTimers()
    }
  })
})
