import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { host } from '@/platform/host'
import { useVaultStore } from './vault'
import { createFileContentRepository } from '@/services/file-content-repository'
import { importFolderFromPath, importFolderWithDialog } from '@/services/file-import-service'
import { createFileTreeService } from '@/services/file-tree-service'
import { fixDuplicateFileIds, initSampleFiles } from '@/services/file-seed-service'
import { browserStorage } from '@/services/browser-storage'
import { notificationService } from '@/services/notification-service'
import { criticalOperationService } from '@/services/critical-operation-service'
import { useSyncStore } from './sync'
import i18n from '@/i18n'

const t = (key: string, params?: Record<string, unknown>) => i18n.global.t(key, params)
const FILE_TREE_VIEW_CONFIGS_STORAGE_KEY = 'nokuo_file_tree_view_configs'
const LEGACY_FILE_TREE_VIEW_CONFIGS_STORAGE_KEY = 'melon_file_tree_view_configs'
const EXPANDED_FOLDERS_STORAGE_KEY = 'nokuo_file_tree_expanded_folders'
const LEGACY_EXPANDED_FOLDERS_STORAGE_KEY = 'melon_file_tree_expanded_folders'
const MAX_FOLDER_DEPTH = 3
const TREE_METADATA_SAVE_DEBOUNCE_MS = 400

export type FileTreeSortMode = 'manual' | 'name' | 'updatedAt' | 'type'

export interface FileTreeViewConfig {
  sortMode: FileTreeSortMode
  foldersFirst: boolean
}

const defaultFileTreeViewConfig = (): FileTreeViewConfig => ({
  sortMode: 'manual',
  foldersFirst: true,
})

const normalizeFileTreeViewConfig = (config?: Partial<FileTreeViewConfig> | null): FileTreeViewConfig => ({
  sortMode: config?.sortMode === 'updatedAt' || config?.sortMode === 'type' || config?.sortMode === 'name' ? config.sortMode : 'manual',
  foldersFirst: config?.foldersFirst ?? true,
})

export interface FileNode {
  id: string
  name: string
  type: 'file' | 'folder'
  content?: string
  children?: FileNode[]
  parentId?: string
  path: string
  createdAt: Date
  updatedAt: Date
  deletedAt?: Date
  originalParentId?: string
  isFavorite?: boolean
}

export const SPECIAL_CATEGORIES = {
  RECENT: '__recent__',
  FAVORITES: '__favorites__',
  CONFLICTS: '__conflicts__',
} as const

export type SpecialCategory = typeof SPECIAL_CATEGORIES[keyof typeof SPECIAL_CATEGORIES]

const RECENTLY_OPENED_LIMIT = 20
const RECENTLY_OPENED_STORAGE_KEY = 'nokuo_recently_opened'
const LEGACY_RECENTLY_OPENED_STORAGE_KEY = 'melon_recently_opened'

export const ROOT_CATEGORIES = {
  NOTES: 'root_notes',
  SNIPPETS: 'root_snippets',
  DIARIES: 'root_diaries',
  TRASH: 'root_trash',
  DEV_WORKSPACE: 'root_dev_workspace'
}

export const ROOT_CATEGORY_NAMES = {
  [ROOT_CATEGORIES.NOTES]: 'sidebar.notes',
  [ROOT_CATEGORIES.SNIPPETS]: 'sidebar.snippets',
  [ROOT_CATEGORIES.DIARIES]: 'sidebar.diaries',
  [ROOT_CATEGORIES.TRASH]: 'sidebar.trash'
}
const rootCategoryIds = new Set(Object.values(ROOT_CATEGORIES))
const writableRootCategoryIds = new Set([
  ROOT_CATEGORIES.NOTES,
  ROOT_CATEGORIES.SNIPPETS,
  ROOT_CATEGORIES.DIARIES,
])

export const useFilesStore = defineStore('files', () => {
  const vaultStore = useVaultStore()
const files = ref<FileNode[]>([])
  const currentFile = ref<FileNode | null>(null)
  const expandedFolders = ref<Set<string>>(new Set())
  const fileTreeViewConfigs = ref<Record<string, FileTreeViewConfig>>({})
  const renamingNodeId = ref<string | null>(null)
  const recentlyOpenedIds = ref<string[]>([])
  let treeMetadataSaveTimer: ReturnType<typeof setTimeout> | null = null

  // Sync currentFile to vaultStore.currentDocId
  watch(currentFile, (file) => {
    if (file) {
      vaultStore.setCurrentDocId(file.id)
      addRecentlyOpened(file.id)
    } else {
      vaultStore.setCurrentDocId(null)
    }
  }, { immediate: true })

  // Listen to vault lock state
  watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked) {
      files.value = []
      currentFile.value = null
      expandedFolders.value = new Set()
      renamingNodeId.value = null
      recentlyOpenedIds.value = []
    } else {
      loadFromStorage()
    }
  })

  // 计算属性
  const nodesById = computed(() => {
    return new Map(files.value.map(node => [node.id, node]))
  })

  const childrenByParentId = computed(() => {
    const groups = new Map<string | undefined, FileNode[]>()
    files.value.forEach((node) => {
      const siblings = groups.get(node.parentId) || []
      siblings.push(node)
      groups.set(node.parentId, siblings)
    })
    return groups
  })

  const fileTree = computed(() => buildTreeFromIndex())

  // 构建树形结构
  const buildTreeFromIndex = (parentId?: string): FileNode[] => {
    const children = childrenByParentId.value.get(parentId) || []
    return children.map(node => ({
      ...node,
      children: buildTreeFromIndex(node.id),
    }))
  }

  // 生成唯一ID
  const generateId = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
    return Date.now().toString() + Math.random().toString(36).substr(2, 9)
  }

  const isVaultAvailable = () => {
    return host.runtime.hasNativeHost && !!vaultStore.state.vaultRoot && !!vaultStore.state.vaultConfig
  }

  const isVaultUnlocked = () => {
    return isVaultAvailable() && vaultStore.state.isUnlocked
  }

  const getFolderDepth = (nodeId?: string) => {
    if (!nodeId) return 0

    let depth = 0
    let current = getNodeById(nodeId)

    while (current) {
      if (rootCategoryIds.has(current.id)) {
        break
      }

      if (current.type === 'folder') {
        depth += 1
      }

      if (!current.parentId) {
        break
      }

      current = getNodeById(current.parentId)
    }

    return depth
  }

  const getFolderSubtreeHeight = (nodeId: string) => {
    const node = getNodeById(nodeId)
    if (!node || node.type !== 'folder') return 0

    const walk = (currentId: string): number => {
      const children = getChildrenByParentId(currentId).filter(child => child.type === 'folder')
      if (children.length === 0) {
        return 1
      }

      return 1 + Math.max(...children.map(child => walk(child.id)))
    }

    return walk(nodeId)
  }

  const validateFolderPlacement = (parentId: string | undefined, folderHeight: number = 1) => {
    const parentDepth = getFolderDepth(parentId)
    const finalDepth = parentDepth + folderHeight

    if (finalDepth > MAX_FOLDER_DEPTH) {
      return {
        ok: false,
        message: t('fileTree.dialogs.folderDepthLimit', { limit: MAX_FOLDER_DEPTH }),
      }
    }

    return { ok: true as const }
  }

  const validateFolderImport = (targetParentId: string, relativeFolderDepth: number) => {
    const finalDepth = getFolderDepth(targetParentId) + relativeFolderDepth
    if (finalDepth > MAX_FOLDER_DEPTH) {
      return {
        ok: false,
        message: t('fileTree.dialogs.folderImportDepthLimit', { limit: MAX_FOLDER_DEPTH }),
      }
    }

    return { ok: true as const }
  }

  const ensureRootCategoryNode = (categoryId: string) => {
    if (!rootCategoryIds.has(categoryId as typeof ROOT_CATEGORIES[keyof typeof ROOT_CATEGORIES])) {
      return
    }

    if (getNodeById(categoryId)) {
      return
    }

    const nameKey = ROOT_CATEGORY_NAMES[categoryId as keyof typeof ROOT_CATEGORY_NAMES]
    files.value.push(_createFolderNode(t(nameKey), undefined, categoryId))
  }

  const resolveWritableCreateParentId = (parentId?: string) => {
    if (!parentId) {
      ensureRootCategoryNode(ROOT_CATEGORIES.NOTES)
      return ROOT_CATEGORIES.NOTES
    }

    const parent = getNodeById(parentId)
    if (parent?.type === 'folder') {
      return parent.id
    }

    if (writableRootCategoryIds.has(parentId as typeof ROOT_CATEGORIES[keyof typeof ROOT_CATEGORIES])) {
      ensureRootCategoryNode(parentId)
      return parentId
    }

    ensureRootCategoryNode(ROOT_CATEGORIES.NOTES)
    return ROOT_CATEGORIES.NOTES
  }

  // 内部创建节点方法（不保存）
  const _createFileNode = (name: string, parentId?: string, content: string = '') => {
    const id = generateId()
    const parentPath = parentId ? getNodeById(parentId)?.path || '' : ''
    const path = parentPath ? `${parentPath}/${name}` : name
    
    const newFile: FileNode = {
      id,
      name,
      type: 'file',
      content,
      parentId,
      path,
      createdAt: new Date(),
      updatedAt: new Date()
    }
    return newFile
  }

  // 创建文件
  const createFile = async (name: string, parentId?: string) => {
    if (!vaultStore.canWriteCurrentVault()) {
      notificationService.error('当前团队角色没有写入权限。')
      throw new Error('Current team role does not allow writing to this Vault')
    }
    const targetParentId = resolveWritableCreateParentId(parentId)
    const newFile = _createFileNode(name, targetParentId, '')
    files.value.push(newFile)
    await saveToStorage()
    await saveContent(newFile.id, '') // 保存空内容文件
    return newFile
  }

  // 内部创建文件夹节点（不保存）
  const _createFolderNode = (name: string, parentId?: string, customId?: string) => {
    const id = customId || generateId()
    const parentPath = parentId ? getNodeById(parentId)?.path || '' : ''
    const path = parentPath ? `${parentPath}/${name}` : name
    
    const newFolder: FileNode = {
      id,
      name,
      type: 'folder',
      parentId,
      path,
      createdAt: new Date(),
      updatedAt: new Date()
    }
    return newFolder
  }

  // 创建文件夹
  const createFolder = (name: string, parentId?: string, customId?: string): FileNode => {
    if (!vaultStore.canWriteCurrentVault()) {
      notificationService.error('当前团队角色没有写入权限。')
      throw new Error('Current team role does not allow writing to this Vault')
    }
    const validation = validateFolderPlacement(parentId, 1)
    if (!validation.ok) {
      notificationService.error(validation.message)
      throw new Error(validation.message)
    }

    const newFolder = _createFolderNode(name, parentId, customId)
    files.value.push(newFolder)
    saveToStorage()
    return newFolder
  }

  // 根据 ID 获取节点
  const getNodeById = (id: string): FileNode | undefined => {
    return nodesById.value.get(id)
  }

  const getChildrenByParentId = (parentId?: string): FileNode[] => {
    return childrenByParentId.value.get(parentId) || []
  }

  const contentRepository = createFileContentRepository({
    vaultStore,
    isVaultUnlocked,
    getNodeById
  })
  const { saveContent, loadContent, deleteContent, copyContent } = contentRepository

  const treeService = createFileTreeService({
    files,
    currentFile,
    expandedFolders,
    isVaultUnlocked,
    getNodeById,
    getChildrenByParentId,
    saveToStorage,
    deleteContent,
    copyContent,
    purgeDocument: (id) => vaultStore.purgeDocument(id),
    deleteDocument: (id) => vaultStore.deleteDocument(id),
    restoreDocument: (id) => vaultStore.restoreDocument(id),
    generateId,
    rootCategories: ROOT_CATEGORIES,
    getFolderSubtreeHeight,
    validateFolderPlacement,
    onFolderDepthLimitExceeded: (message) => notificationService.error(message),
  })
  const {
    updateNodePath,
    permanentlyDeleteNode: permanentlyDeleteNodeRaw,
    moveToTrash: moveToTrashRaw,
    restoreNode: restoreNodeRaw,
    emptyTrash: emptyTrashRaw,
    deleteNode: deleteNodeRaw,
    renameNode: renameNodeRaw,
    moveNode: moveNodeRaw,
    copyNode: copyNodeWithTree,
  } = treeService

  const assertCanWriteCurrentVault = () => {
    if (vaultStore.canWriteCurrentVault()) return true
    notificationService.error('当前团队角色没有写入权限。')
    return false
  }

  const permanentlyDeleteNode = async (id: string) => {
    if (!assertCanWriteCurrentVault()) return
    const node = getNodeById(id)
    await permanentlyDeleteNodeRaw(id)
    if (node && node.type === 'file') {
      window.dispatchEvent(new CustomEvent('nokuo:documents-deleted', { detail: { ids: [id] } }))
    }
  }

  const moveToTrash = async (id: string) => {
    if (!assertCanWriteCurrentVault()) return
    await moveToTrashRaw(id)
  }

  const restoreNode = async (id: string) => {
    if (!assertCanWriteCurrentVault()) return
    await restoreNodeRaw(id)
  }

  const emptyTrash = async () => {
    if (!assertCanWriteCurrentVault()) return
    const trashFileIds = files.value
      .filter((f) => f.type === 'file' && f.deletedAt)
      .map((f) => f.id)
    await emptyTrashRaw()
    if (trashFileIds.length > 0) {
      window.dispatchEvent(new CustomEvent('nokuo:documents-deleted', { detail: { ids: trashFileIds } }))
    }
  }

  const deleteNode = async (id: string) => {
    if (!assertCanWriteCurrentVault()) return
    const node = getNodeById(id)
    await deleteNodeRaw(id)
    if (node && node.type === 'file') {
      window.dispatchEvent(new CustomEvent('nokuo:documents-deleted', { detail: { ids: [id] } }))
    }
  }

  const renameNode = (id: string, newName: string) => {
    if (!assertCanWriteCurrentVault()) return
    renameNodeRaw(id, newName)
  }

  const moveNode = async (dragId: string, targetId: string, position: 'before' | 'after' | 'inside') => {
    if (!assertCanWriteCurrentVault()) return
    await moveNodeRaw(dragId, targetId, position)
  }

  let currentFileSelectionSequence = 0

  // 设置当前文件
  const setCurrentFile = async (file: FileNode | null) => {
    const selectionSequence = ++currentFileSelectionSequence
    const canonicalFile = file ? getNodeById(file.id) || file : null
    if (currentFile.value?.id && currentFile.value.id !== canonicalFile?.id
      && (!host.runtime.hasNativeHost || vaultStore.state.isUnlocked)) {
      try {
        // 切换前等待当前编辑器落盘，避免取消尚未触发的自动保存。
        await useSyncStore().flushCurrentEditor()
      } catch (error) {
        console.error('[files] Failed to save before switching documents', error)
        notificationService.error(t('editor.saveBeforeSwitchFailed'))
        return
      }
    }
    if (selectionSequence !== currentFileSelectionSequence) return
    currentFile.value = canonicalFile

    // 如果是文件且内容为空(可能是刚加载)，尝试加载内容
    if (canonicalFile && canonicalFile.type === 'file') {
      // 总是尝试加载最新内容，或者只在内容缺失时加载？
      // 为了确保同步，建议加载。但如果已经有内容且是最新编辑的呢？
      // 我们假设内存中的 content 是最新的。
      // 但如果是刚打开应用，content 是 undefined (因为 loadFromStorage 不加载 content)
      if (canonicalFile.content === undefined) {
        const content = await loadContent(canonicalFile.id)
        canonicalFile.content = content || ''
      }
    }
  }

  // 更新文件内容
  const updateFileContent = async (id: string, content: string) => {
    if (criticalOperationService.isActive.value) {
      console.warn('A critical sync operation is active, save prevented.')
      return
    }

    // 检查冲突锁定
    try {
      const syncStore = useSyncStore()
      if (syncStore.isFileLocked(id)) {
        console.warn('[files] File is locked due to conflict, save prevented.')
        return
      }
    } catch (e) {
      // Lock check failed — treat as locked to prevent writing to a conflicted file.
      console.warn('[files] Could not verify file lock status, save prevented.', e)
      return
    }

    const file = getNodeById(id)
    if (file && file.type === 'file') {
      if (!vaultStore.canWriteCurrentVault()) {
        notificationService.error('当前团队角色没有写入权限。')
        return
      }
      file.content = content
      file.updatedAt = new Date()
      await saveContent(id, content) // 保存内容到独立文件
      await saveToStorage() // 保存元数据
    }
  }

  const setRenamingNodeId = (id: string | null) => {
    renamingNodeId.value = id
  }

  const getFileTreeViewConfig = (categoryId?: string) => {
    const key = categoryId || '__all__'
    return fileTreeViewConfigs.value[key] || defaultFileTreeViewConfig()
  }

  const saveFileTreeViewConfigs = async () => {
    if (host.runtime.hasNativeHost) {
      await host.storage.setValue(FILE_TREE_VIEW_CONFIGS_STORAGE_KEY, fileTreeViewConfigs.value)
      return
    }

    browserStorage.setJson(FILE_TREE_VIEW_CONFIGS_STORAGE_KEY, fileTreeViewConfigs.value)
  }

  const setFileTreeViewConfig = async (categoryId: string | undefined, patch: Partial<FileTreeViewConfig>) => {
    const key = categoryId || '__all__'
    const currentConfig = getFileTreeViewConfig(categoryId)
    fileTreeViewConfigs.value = {
      ...fileTreeViewConfigs.value,
      [key]: normalizeFileTreeViewConfig({
        ...currentConfig,
        ...patch,
      }),
    }
    await saveFileTreeViewConfigs()
  }

  const loadFileTreeViewConfigs = async () => {
    try {
      let data: Record<string, Partial<FileTreeViewConfig>> | null = null

      if (host.runtime.hasNativeHost) {
        data = await host.storage.getValue(FILE_TREE_VIEW_CONFIGS_STORAGE_KEY)
          || await host.storage.getValue(LEGACY_FILE_TREE_VIEW_CONFIGS_STORAGE_KEY)
      } else {
        data = browserStorage.getJsonWithFallback<Record<string, Partial<FileTreeViewConfig>>>(FILE_TREE_VIEW_CONFIGS_STORAGE_KEY, LEGACY_FILE_TREE_VIEW_CONFIGS_STORAGE_KEY)
      }

      const normalizedEntries = Object.entries(data || {}).map(([key, value]) => [
        key,
        normalizeFileTreeViewConfig(value),
      ])
      fileTreeViewConfigs.value = Object.fromEntries(normalizedEntries)
    } catch (error) {
      console.error('Load file tree view configs error:', error)
      fileTreeViewConfigs.value = {}
    }
  }

  const setFolderExpanded = (id: string, expanded: boolean) => {
    const nextExpanded = new Set(expandedFolders.value)
    if (expanded) {
      if (nextExpanded.has(id)) return
      nextExpanded.add(id)
    } else {
      const changed = nextExpanded.delete(id)
      if (!changed) return
    }
    expandedFolders.value = nextExpanded
    scheduleTreeMetadataSave()
  }

  const expandFolder = (id: string) => setFolderExpanded(id, true)
  const collapseFolder = (id: string) => setFolderExpanded(id, false)

  // 切换文件夹展开状态
  const toggleFolder = (id: string) => {
    setFolderExpanded(id, !expandedFolders.value.has(id))
  }

  const collectFolderIds = (categoryId?: string) => {
    const targetRootId = categoryId
    const ids: string[] = []
    const walk = (parentId?: string) => {
      getChildrenByParentId(parentId).forEach((node) => {
        if (node.type !== 'folder') {
          return
        }

        ids.push(node.id)
        walk(node.id)
      })
    }

    if (targetRootId) {
      walk(targetRootId)
      return ids
    }

    walk()
    return ids
  }

  const expandFolders = async (folderIds: string[]) => {
    if (folderIds.length === 0) return

    const nextExpanded = new Set(expandedFolders.value)
    folderIds.forEach(id => nextExpanded.add(id))
    expandedFolders.value = nextExpanded
    await saveToStorage()
  }

  const collapseFolders = async (folderIds: string[]) => {
    if (folderIds.length === 0) return

    const nextExpanded = new Set(expandedFolders.value)
    folderIds.forEach(id => nextExpanded.delete(id))
    expandedFolders.value = nextExpanded
    await saveToStorage()
  }

  const expandAllFolders = async (categoryId?: string) => {
    await expandFolders(collectFolderIds(categoryId))
  }

const collapseAllFolders = async (categoryId?: string) => {
    await collapseFolders(collectFolderIds(categoryId))
  }

  const expandCurrentPath = async () => {
    if (!currentFile.value) return
    const ancestorIds: string[] = []
    let nodeId: string | undefined = currentFile.value.parentId
    while (nodeId) {
      ancestorIds.push(nodeId)
      const node = getNodeById(nodeId)
      nodeId = node?.parentId
    }
    if (ancestorIds.length === 0) return
    const nextExpanded = new Set(expandedFolders.value)
    const categoryFolderIds = collectFolderIds()
    categoryFolderIds.forEach(id => nextExpanded.delete(id))
    ancestorIds.forEach(id => nextExpanded.add(id))
    expandedFolders.value = nextExpanded
    await saveToStorage()
  }

  const addRecentlyOpened = (fileId: string) => {
    const ids = recentlyOpenedIds.value.filter(id => id !== fileId)
    ids.unshift(fileId)
    recentlyOpenedIds.value = ids.slice(0, RECENTLY_OPENED_LIMIT)
    persistRecentlyOpened()
  }

  const persistRecentlyOpened = () => {
    if (host.runtime.hasNativeHost) {
      host.storage.setValue(RECENTLY_OPENED_STORAGE_KEY, recentlyOpenedIds.value)
    } else {
      browserStorage.setJson(RECENTLY_OPENED_STORAGE_KEY, recentlyOpenedIds.value)
    }
  }

  const persistExpandedFolders = () => {
    const ids = Array.from(expandedFolders.value)
    if (host.runtime.hasNativeHost) {
      host.storage.setValue(EXPANDED_FOLDERS_STORAGE_KEY, ids)
    } else {
      browserStorage.setJson(EXPANDED_FOLDERS_STORAGE_KEY, ids)
    }
  }

  const loadExpandedFolders = async (fallbackIds: string[] = []) => {
    try {
      let ids: string[] | null = null
      if (host.runtime.hasNativeHost) {
        ids = await host.storage.getValue(EXPANDED_FOLDERS_STORAGE_KEY)
          || await host.storage.getValue(LEGACY_EXPANDED_FOLDERS_STORAGE_KEY)
      } else {
        ids = browserStorage.getJsonWithFallback<string[]>(EXPANDED_FOLDERS_STORAGE_KEY, LEGACY_EXPANDED_FOLDERS_STORAGE_KEY)
      }
      expandedFolders.value = new Set(Array.isArray(ids) ? ids : fallbackIds)
    } catch {
      expandedFolders.value = new Set(fallbackIds)
    }
  }

  const loadRecentlyOpened = async () => {
    try {
      let ids: string[] | null = null
      if (host.runtime.hasNativeHost) {
      ids = await host.storage.getValue(RECENTLY_OPENED_STORAGE_KEY)
        || await host.storage.getValue(LEGACY_RECENTLY_OPENED_STORAGE_KEY)
      } else {
        ids = browserStorage.getJsonWithFallback<string[]>(RECENTLY_OPENED_STORAGE_KEY, LEGACY_RECENTLY_OPENED_STORAGE_KEY)
      }
      recentlyOpenedIds.value = Array.isArray(ids) ? ids : []
    } catch {
      recentlyOpenedIds.value = []
    }
  }

  const recentFiles = computed(() => {
    const allFiles = files.value
    const activeIds = new Set(recentlyOpenedIds.value)
    return recentlyOpenedIds.value
      .map(id => allFiles.find(f => f.id === id))
      .filter((f): f is FileNode => !!f && f.type === 'file' && !f.deletedAt)
  })

  const favoriteFiles = computed(() => {
    return files.value.filter(f => f.isFavorite && f.type === 'file' && !f.deletedAt)
  })

  const toggleFavorite = (fileId: string) => {
    const file = getNodeById(fileId)
    if (file) {
      file.isFavorite = !file.isFavorite
      saveToStorage()
    }
  }

  const scheduleTreeMetadataSave = () => {
    if (treeMetadataSaveTimer) {
      clearTimeout(treeMetadataSaveTimer)
    }

    treeMetadataSaveTimer = setTimeout(() => {
      treeMetadataSaveTimer = null
      persistExpandedFolders()
    }, TREE_METADATA_SAVE_DEBOUNCE_MS)
  }

  // 保存到本地存储
  async function saveToStorage() {
    if (isVaultUnlocked()) {
      const serializedFiles = files.value.map((node) => {
        return {
          ...node,
          content: undefined,
          children: undefined,
          createdAt: node.createdAt instanceof Date ? node.createdAt.toISOString() : node.createdAt,
          updatedAt: node.updatedAt instanceof Date ? node.updatedAt.toISOString() : node.updatedAt,
          deletedAt: node.deletedAt instanceof Date ? node.deletedAt.toISOString() : node.deletedAt
        }
      })
      await vaultStore.updateIndex(serializedFiles)
      persistExpandedFolders()
      return
    }

    const serializedFiles = files.value.map((node) => {
      return {
        ...node,
        content: undefined,
        children: undefined,
        createdAt: node.createdAt instanceof Date ? node.createdAt.toISOString() : node.createdAt,
        updatedAt: node.updatedAt instanceof Date ? node.updatedAt.toISOString() : node.updatedAt,
        deletedAt: node.deletedAt instanceof Date ? node.deletedAt.toISOString() : node.deletedAt
      }
    })

    const data = {
      files: serializedFiles,
      expandedFolders: Array.from(expandedFolders.value)
    }

    if (host.runtime.hasNativeHost) {
      await host.storage.setValue('filesData', data)
    } else {
      browserStorage.setJson('filesData', data)
    }
  }

  // 从本地存储加载
  async function loadFromStorage() {
    try {
      if (isVaultAvailable()) {
        if (!vaultStore.state.isUnlocked || !vaultStore.state.manifest) {
          files.value = []
          expandedFolders.value = new Set()
          return
        }
        const loadedFiles = Array.isArray(vaultStore.state.manifest.nodes) ? vaultStore.state.manifest.nodes : []
        files.value = loadedFiles.map((node: any) => {
          const createdAt = node.createdAt ? new Date(node.createdAt) : new Date()
          const updatedAt = node.updatedAt ? new Date(node.updatedAt) : new Date()
          const deletedAt = node.deletedAt ? new Date(node.deletedAt) : undefined

          return {
            ...node,
            content: undefined,
            children: undefined,
            createdAt,
            updatedAt,
            deletedAt
          } as FileNode
        })
        await loadExpandedFolders(vaultStore.state.manifest.expandedFolders || [])
        return
      }

      let data
      
      if (host.runtime.hasNativeHost) {
        data = await host.storage.getValue('filesData')
      } else {
        data = browserStorage.getJson<{
          files?: FileNode[]
          expandedFolders?: string[]
        }>('filesData')
      }

      if (data) {
        const loadedFiles = Array.isArray(data.files) ? data.files : []
        files.value = loadedFiles.map((node: any) => {
          const createdAt = node.createdAt ? new Date(node.createdAt) : new Date()
          const updatedAt = node.updatedAt ? new Date(node.updatedAt) : new Date()
          const deletedAt = node.deletedAt ? new Date(node.deletedAt) : undefined

          return {
            ...node,
            content: undefined,
            children: undefined,
            createdAt,
            updatedAt,
            deletedAt
          } as FileNode
        })
        expandedFolders.value = new Set(data.expandedFolders || [])
        await loadExpandedFolders(data.expandedFolders || [])
      }
    } catch (error) {
      console.error('Load files error:', error)
    }
  }

  // Alias for external use
  const refreshFiles = loadFromStorage

  // 检查并修复重复ID
  const fixDuplicateIds = () => {
    fixDuplicateFileIds({
      files: files.value,
      generateId,
      saveToStorage,
    })
  }

  // 初始化
const init = async () => {
    await loadFileTreeViewConfigs()
    await loadFromStorage()
    await loadRecentlyOpened()
    fixDuplicateIds()
    if (!isVaultAvailable() || isVaultUnlocked()) {
      await initSampleData()
    }
  }

  // 初始化示例数据
  const initSampleData = async () => {
    await initSampleFiles({
      files: files.value,
      getNodeById,
      createFolder,
      createFile,
      updateFileContent,
      setCurrentFile,
      rootCategories: [
        { id: ROOT_CATEGORIES.NOTES, name: t('sidebar.notes') },
        { id: ROOT_CATEGORIES.SNIPPETS, name: t('sidebar.snippets') },
        { id: ROOT_CATEGORIES.DIARIES, name: t('sidebar.diaries') },
        { id: ROOT_CATEGORIES.TRASH, name: t('sidebar.trash') },
      ],
      sampleText: {
        welcomeTitle: t('sample.welcome.title'),
        welcomeContent: t('sample.welcome.content'),
        workFolder: t('sample.work'),
        meetingNotesTitle: t('sample.meetingNotes'),
        reactTipsTitle: t('sample.reactTips'),
        diaryTitle: t('sample.diary'),
      },
    })
  }

  const copyNode = async (id: string, targetParentId?: string) => {
    if (!assertCanWriteCurrentVault()) return
    await copyNodeWithTree(id, targetParentId, setCurrentFile)
  }

  // 导入文件夹
  const importFolder = async (targetParentId: string = ROOT_CATEGORIES.NOTES) => {
    if (!assertCanWriteCurrentVault()) return
    if (isVaultAvailable() && !isVaultUnlocked()) {
      notificationService.error('请先解锁当前保险库，再导入文档。')
      return
    }

    await importFolderWithDialog({
      targetParentId,
      validateFolderImport,
      createFileNode: _createFileNode,
      createFolderNode: _createFolderNode,
      pushNode: (node) => files.value.push(node),
      saveContent,
      saveToStorage,
    })
  }

  const importFolderByPath = async (folderPath: string, targetParentId: string = ROOT_CATEGORIES.NOTES) => {
    if (!assertCanWriteCurrentVault()) return
    if (isVaultAvailable() && !isVaultUnlocked()) {
      notificationService.error('请先解锁当前保险库，再导入文档。')
      return
    }

    await importFolderFromPath(folderPath, {
      targetParentId,
      validateFolderImport,
      createFileNode: _createFileNode,
      createFolderNode: _createFolderNode,
      pushNode: (node) => files.value.push(node),
      saveContent,
      saveToStorage,
    })
  }

return {
    files,
    currentFile,
    expandedFolders,
    fileTreeViewConfigs,
    nodesById,
    childrenByParentId,
    fileTree,
    getFileTreeViewConfig,
    setFileTreeViewConfig,
    loadFileTreeViewConfigs,
    createFile,
    createFolder,
    deleteNode,
    permanentlyDeleteNode,
    moveToTrash,
    restoreNode,
    emptyTrash,
    renameNode,
    getNodeById,
    getChildrenByParentId,
    setCurrentFile,
    updateFileContent,
    setFolderExpanded,
    expandFolder,
    collapseFolder,
    toggleFolder,
    expandAllFolders,
    collapseAllFolders,
    expandCurrentPath,
    moveNode,
    copyNode,
    importFolder,
    importFolderByPath,
    renamingNodeId,
    setRenamingNodeId,
    saveToStorage,
    loadFromStorage,
    refreshFiles,
    initSampleData,
    loadContent,
    recentlyOpenedIds,
    recentFiles,
    favoriteFiles,
    toggleFavorite,
    init
  }
})
