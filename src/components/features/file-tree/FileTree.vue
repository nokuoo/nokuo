<template>
    <div class="tree-root file-tree">
        <div class="file-tree-header">
            <h3 class="file-tree-title">{{ title }}</h3>
<div class="toolbar" v-if="!isTrash && !isSpecialView">
                <div class="view-menu-wrapper">
                    <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" @click.stop="toggleViewMenu" :title="$t('fileTree.viewOptions')">
                        <ArrowUpDown :size="13" />
                    </AppButton>

                    <div v-if="showViewMenu" ref="viewMenuRef" class="tree-context-menu view-menu" @click.stop>
                        <div class="menu-section-label">{{ $t('fileTree.sortLabel') }}</div>
                        <button
                            v-for="option in sortOptions"
                            :key="option.value"
                            class="tree-context-menu__item"
                            type="button"
                            @click="handleSortModeChange(option.value)"
                        >
                            <span>{{ option.label }}</span>
                            <Check v-if="viewConfig.sortMode === option.value" class="menu-icon trailing-icon" />
                        </button>

                        <div class="tree-context-menu__divider"></div>

                        <button class="tree-context-menu__item" type="button" @click="handleToggleFoldersFirst">
                            <span>{{ $t('fileTree.foldersFirst') }}</span>
                            <Check v-if="viewConfig.foldersFirst" class="menu-icon trailing-icon" />
                        </button>

                        <div class="tree-context-menu__divider"></div>

                        <button class="tree-context-menu__item" type="button" @click="handleExpandAll">
                            <FolderOpen class="menu-icon" />
                            <span>{{ $t('fileTree.expandAll') }}</span>
                        </button>
<button class="tree-context-menu__item" type="button" @click="handleCollapseAll">
                            <Folder class="menu-icon" />
                            <span>{{ $t('fileTree.collapseAll') }}</span>
                        </button>
                        <button class="tree-context-menu__item" type="button" @click="handleExpandCurrentPath">
                            <GitBranch class="menu-icon" />
                            <span>{{ $t('fileTree.expandCurrentPath') }}</span>
                        </button>
                    </div>
                </div>

                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" @click="createNewFile" :title="$t('fileTree.newFile')">
                    <FilePlus :size="13" />
                </AppButton>
                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" @click="createNewFolder" :title="$t('fileTree.newFolder')">
                    <FolderPlus :size="13" />
                </AppButton>
                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" @click="handleImportFolder" :title="$t('fileTree.import')">
                    <Upload :size="13" />
                </AppButton>
                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" @click="handleImportFolderFromPath" :title="$t('fileTree.importFromPath')">
                    <Folder :size="13" />
                </AppButton>
                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" :class="{ 'sync-success': syncStore.showSuccess }" @click="handleSyncAll"
                    :title="$t('settings.sync.manualSync')">
                    <Check v-if="syncStore.showSuccess" :size="13" />
                    <RefreshCw v-else :size="13" :class="{ 'spin': syncStore.isSyncing }" />
                </AppButton>
            </div>
            <div class="toolbar" v-else-if="isSpecialView">
                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" :class="{ 'sync-success': syncStore.showSuccess }" @click="handleSyncAll"
                    :title="$t('settings.sync.manualSync')">
                    <Check v-if="syncStore.showSuccess" :size="13" />
                    <RefreshCw v-else :size="13" :class="{ 'spin': syncStore.isSyncing }" />
                </AppButton>
            </div>
            <div class="toolbar" v-else>
                <AppButton variant="ghost" size="sm" :icon-only="true" class="tree-toolbar-btn" @click="handleEmptyTrash" :title="$t('fileTree.emptyTrash')">
                    <Trash2 :size="13" />
                </AppButton>
            </div>
        </div>

        <div v-if="!isTrash && !isSpecialView" class="file-tree-search">
            <div class="tree-search">
                <Search :size="13" class="tree-search__icon" />
                <input
                    ref="searchInputRef"
                    v-model="searchInputQuery"
                    class="tree-search__input"
                    type="text"
                    :placeholder="$t('fileTree.searchPlaceholder')"
                    @keydown="handleSearchKeydown"
                />
                <button
                    v-if="hasSearchQuery"
                    class="tree-search__clear"
                    type="button"
                    :title="$t('fileTree.clearSearch')"
                    @click="clearSearch"
                >
                    <X :size="13" />
                </button>
            </div>
        </div>

<div class="file-tree-content"
            role="tree" :aria-label="title || 'File tree'" @keydown="handleTreeKeydown" tabindex="0">
            <div v-if="displayedFileTree.length === 0 && hasSearchQuery" class="tree-empty empty-search-state">
                <p>{{ $t('fileTree.noMatches') }}</p>
            </div>

            <div v-else-if="displayedFileTree.length === 0" class="empty-state">
                <p>{{ $t('fileTree.emptyState') }}</p>
                <button v-if="!isTrash" class="btn btn-primary" @click="createNewFile">
                    {{ $t('fileTree.createFirst') }}
                </button>
            </div>

            <FileTreeNode v-for="node in displayedFileTree" :key="node.id" :node="node"
                :current-file-id="currentFile?.id" :expanded-folders="effectiveExpandedFolders" :is-trash="isTrash"
                :highlight-query="normalizedSearchQuery"
                :depth="0"
                :focused-id="focusedNodeId"
                @select="handleSelectNode" @toggle="handleToggleFolder" @rename="handleRename" @delete="handleDelete"
                @restore="handleRestore" @permanently-delete="handlePermanentlyDelete" @create-file="handleCreateFile"
                @create-folder="handleCreateFolder" @copy="handleCopy" @move="handleMove"
                @export="handleExport" />
        </div>

        <!-- 文件夹选择弹窗 -->
        <FolderSelectModal v-if="showFolderSelect" v-model:visible="showFolderSelect" :title="folderSelectTitle"
            :source-node-id="currentActionNodeId" :current-parent-id="currentActionParentId"
            @confirm="handleFolderSelectConfirm" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, nextTick, watch, provide, onMounted, onUnmounted } from 'vue'
import { useFilesStore, type FileNode, type FileTreeSortMode, ROOT_CATEGORIES, SPECIAL_CATEGORIES } from '@/stores/files'
import { useSyncStore } from '@/stores/sync'
import { host } from '@/platform/host'
import { jsonToMarkdown } from '@/utils/jsonToMarkdown'
import { useFileTreeKeyboard } from '@/hooks/use-file-tree-keyboard'
import { useDebouncedRef } from '@/hooks/use-debounced-ref'
import FileTreeNode from './FileTreeNode.vue'
import FolderSelectModal from './FolderSelectModal.vue'
import { useFileTreeDragSort, FILE_TREE_DRAG_SORT_KEY } from './use-file-tree-drag-sort'
import { sortFileTreeNodes } from './file-tree-sort'
import { FilePlus, FolderPlus, Trash2, Upload, RefreshCw, Check, Search, X, ArrowUpDown, FolderOpen, Folder, GitBranch } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import { useI18n } from 'vue-i18n'
import { notificationService } from '@/services/notification-service'
import { useEventListener } from '@/hooks/use-event-listener'
import { confirmDialogService } from '@/services/confirm-dialog-service'

const { t } = useI18n()

const props = defineProps<{
    categoryId?: string,
    title?: string
}>()

const filesStore = useFilesStore()
const syncStore = useSyncStore()

// 拖拽排序 composable —— provide 给所有 FileTreeNode 子组件
const dragSort = useFileTreeDragSort({
    moveNode: async (dragId, targetId, position) => {
        await filesStore.setFileTreeViewConfig(props.categoryId, { sortMode: 'manual' })
        await filesStore.moveNode(dragId, targetId, position)
    },
    getNodeById: (id: string) => filesStore.getNodeById(id),
    expandFolder: (id: string) => filesStore.expandFolder(id),
    isFolderExpanded: (id: string) => filesStore.expandedFolders.has(id),
})
provide(FILE_TREE_DRAG_SORT_KEY, dragSort)

// 全局 pointer 事件：拖拽进行中时追踪鼠标位置和释放
const DRAG_THRESHOLD = 4
let _dragStartX = 0
let _dragStartY = 0
let _dragButton = -1

const onGlobalPointerMove = (e: PointerEvent) => {
    if (!dragSort.isDragging.value) {
        // 还没开始拖，判断是否超过阈值
        if (_dragButton < 0) return
        const dx = e.clientX - _dragStartX
        const dy = e.clientY - _dragStartY
        if (Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) return
        // 超过阈值，正式进入拖拽，禁止文本选中
        document.body.style.userSelect = 'none'
        dragSort.handleDragStart(_pendingDragNodeId!)
        // 让源节点穿透 pointer events，避免 elementFromPoint 命中自身
        const sourceRow = document.querySelector(`[data-node-id="${_pendingDragNodeId}"]`) as HTMLElement | null
        if (sourceRow) {
            _dragSourceEl = sourceRow
            sourceRow.style.pointerEvents = 'none'
        }
        return
    }

    // 已在拖拽中：找到指针下的 tree-row
    const el = document.elementFromPoint(e.clientX, e.clientY)
    const row = el?.closest?.('[data-node-id]') as HTMLElement | null
    if (!row) {
        // 指针不在任何节点上，清除目标
        if (dragSort.dropTargetNodeId.value) {
            dragSort.handleDragLeaveNode(dragSort.dropTargetNodeId.value)
        }
        return
    }
    const targetId = row.dataset.nodeId!
    const rect = row.getBoundingClientRect()
    dragSort.handleDragOverNode(targetId, e.clientY - rect.top, rect.height)
}

const onGlobalPointerUp = async (e: PointerEvent) => {
    if (e.button !== _dragButton && _dragButton >= 0) return

    // 恢复文本选中和源节点 pointer events
    document.body.style.userSelect = ''
    if (_dragSourceEl) {
        _dragSourceEl.style.pointerEvents = ''
        _dragSourceEl = null
    }

    if (dragSort.isDragging.value) {
        // 检查是否拖到回收站区域
        const el = document.elementFromPoint(e.clientX, e.clientY)
        const treeContent = el?.closest?.('.file-tree-content')
        if (treeContent && isTrash.value && dragSort.dragNodeId.value) {
            filesStore.permanentlyDeleteNode(dragSort.dragNodeId.value)
            dragSort.cancelDrag()
        } else {
            await dragSort.executeDrop()
        }
    }

    _dragButton = -1
    _pendingDragNodeId = null
}

const onGlobalKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && dragSort.isDragging.value) {
        document.body.style.userSelect = ''
        if (_dragSourceEl) {
            _dragSourceEl.style.pointerEvents = ''
            _dragSourceEl = null
        }
        dragSort.cancelDrag()
    }
}

let _pendingDragNodeId: string | null = null
let _dragSourceEl: HTMLElement | null = null

/** 子节点 pointerdown 时调用，记录起始位置 */
const onNodePointerDown = (nodeId: string, e: PointerEvent) => {
    if (e.button !== 0) return // 只响应左键
    _dragStartX = e.clientX
    _dragStartY = e.clientY
    _dragButton = e.button
    _pendingDragNodeId = nodeId
}
provide('fileTreeDragStart', onNodePointerDown)

onMounted(() => {
    document.addEventListener('pointermove', onGlobalPointerMove)
    document.addEventListener('pointerup', onGlobalPointerUp)
    document.addEventListener('keydown', onGlobalKeyDown)
})
onUnmounted(() => {
    document.removeEventListener('pointermove', onGlobalPointerMove)
    document.removeEventListener('pointerup', onGlobalPointerUp)
    document.removeEventListener('keydown', onGlobalKeyDown)
})

const fileTree = computed(() => filesStore.fileTree)
const searchInputRef = ref<HTMLInputElement>()
const searchInputQuery = ref('')
const searchQuery = useDebouncedRef(searchInputQuery, 180)
const showViewMenu = ref(false)
const viewMenuRef = ref<HTMLElement>()

// 记录最后一次点击的文件夹，用于顶部新建按钮定位目标目录
const lastClickedFolderId = ref<string | undefined>(undefined)

// 切换分类时清空，避免跨分类误建文件
watch(() => props.categoryId, () => {
    lastClickedFolderId.value = undefined
})

// 是否是回收站
const isTrash = computed(() => props.categoryId === ROOT_CATEGORIES.TRASH)
const isSpecialView = computed(() =>
    props.categoryId === SPECIAL_CATEGORIES.RECENT ||
    props.categoryId === SPECIAL_CATEGORIES.FAVORITES ||
    props.categoryId === SPECIAL_CATEGORIES.CONFLICTS
)

// 文件夹选择弹窗状态
const showFolderSelect = ref(false)
const folderSelectMode = ref<'move' | 'copy'>('move')
const currentActionNodeId = ref<string | undefined>(undefined)
const currentActionParentId = ref<string | undefined>(undefined)

const folderSelectTitle = computed(() => {
    return folderSelectMode.value === 'move' ? t('fileTree.moveTitle') : t('fileTree.copyTitle')
})

// 根据 categoryId 过滤树
const categoryFileTree = computed(() => {
    if (!props.categoryId) return fileTree.value

    if (props.categoryId === SPECIAL_CATEGORIES.RECENT) {
        return filesStore.recentFiles
    }
    if (props.categoryId === SPECIAL_CATEGORIES.FAVORITES) {
        return filesStore.favoriteFiles
    }
    if (props.categoryId === SPECIAL_CATEGORIES.CONFLICTS) {
        const conflictIds = new Set(syncStore.conflicts.keys())
        return filesStore.files.filter(f => f.type === 'file' && !f.deletedAt && conflictIds.has(f.id))
    }

    // 在树中找到对应的根节点
    const rootNode = fileTree.value.find(node => node.id === props.categoryId)
    return rootNode?.children || []
})

const isRenamingActive = computed(() => !!filesStore.renamingNodeId)
const currentFile = computed(() => filesStore.currentFile)
const expandedFolders = computed(() => filesStore.expandedFolders)
const viewConfig = computed(() => filesStore.getFileTreeViewConfig(props.categoryId))
const normalizedSearchQuery = computed(() => searchQuery.value.trim().toLocaleLowerCase())
const hasSearchQuery = computed(() => normalizedSearchQuery.value.length > 0)
const sortOptions = computed(() => [
    { value: 'manual' as FileTreeSortMode, label: t('fileTree.sortManual') },
    { value: 'name' as FileTreeSortMode, label: t('fileTree.sortName') },
    { value: 'updatedAt' as FileTreeSortMode, label: t('fileTree.sortUpdatedAt') },
    { value: 'type' as FileTreeSortMode, label: t('fileTree.sortType') }
])

const isWritableDocumentCategory = (categoryId?: string) => {
    return (
        categoryId === ROOT_CATEGORIES.NOTES ||
        categoryId === ROOT_CATEGORIES.SNIPPETS ||
        categoryId === ROOT_CATEGORIES.DIARIES
    )
}

const resolveCreateParentId = (parentId?: string) => {
    if (parentId) {
        return parentId
    }

    if (isWritableDocumentCategory(props.categoryId)) {
        return props.categoryId
    }

    return ROOT_CATEGORIES.NOTES
}

const sortedCategoryFileTree = computed(() => sortFileTreeNodes(
    categoryFileTree.value,
    viewConfig.value,
    hasSearchQuery.value ? undefined : { expandedFolders: expandedFolders.value },
))

const searchResult = computed(() => {
    if (!hasSearchQuery.value) {
        return {
            nodes: sortedCategoryFileTree.value,
            expandedIds: new Set<string>()
        }
    }

    const query = normalizedSearchQuery.value
    const expandedIds = new Set<string>()

    const filterNodes = (nodes: FileNode[], ancestors: string[] = []): FileNode[] => {
        const result: FileNode[] = []

        nodes.forEach((node) => {
            const nameMatches = node.name.toLocaleLowerCase().includes(query)

            if (node.type === 'folder') {
                const children = filterNodes(node.children || [], [...ancestors, node.id])

                if (nameMatches || children.length > 0) {
                    ancestors.forEach(id => expandedIds.add(id))

                    if (children.length > 0) {
                        expandedIds.add(node.id)
                    }

                    result.push({
                        ...node,
                        children
                    })
                }

                return
            }

            if (nameMatches) {
                ancestors.forEach(id => expandedIds.add(id))
                result.push(node)
            }
        })

        return result
    }

    return {
        nodes: filterNodes(sortedCategoryFileTree.value),
        expandedIds
    }
})

const displayedFileTree = computed(() => searchResult.value.nodes)
const effectiveExpandedFolders = computed(() => {
    if (!hasSearchQuery.value) {
        return expandedFolders.value
    }

    return new Set([
        ...expandedFolders.value,
        ...searchResult.value.expandedIds
    ])
})

const clearSearch = () => {
    searchInputQuery.value = ''
    searchQuery.value = ''
    searchInputRef.value?.focus()
}

const handleSearchKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
        event.preventDefault()
        clearSearch()
    }
}

const closeViewMenu = (event: MouseEvent) => {
    if (showViewMenu.value && viewMenuRef.value && !viewMenuRef.value.contains(event.target as Node)) {
        showViewMenu.value = false
    }
}

useEventListener('click', closeViewMenu)

const toggleViewMenu = () => {
    showViewMenu.value = !showViewMenu.value
}

const handleSortModeChange = async (sortMode: FileTreeSortMode) => {
    await filesStore.setFileTreeViewConfig(props.categoryId, { sortMode })
    showViewMenu.value = false
}

const handleToggleFoldersFirst = async () => {
    await filesStore.setFileTreeViewConfig(props.categoryId, {
        foldersFirst: !viewConfig.value.foldersFirst
    })
}

const handleExpandAll = async () => {
    await filesStore.expandAllFolders(props.categoryId)
    showViewMenu.value = false
}

const handleCollapseAll = async () => {
    await filesStore.collapseAllFolders(props.categoryId)
    showViewMenu.value = false
}

const handleExpandCurrentPath = async () => {
    await filesStore.expandCurrentPath()
    showViewMenu.value = false
}

// 选择节点
const handleSelectNode = (node: FileNode) => {
    if (node.type === 'file') {
        filesStore.setCurrentFile(node)
    } else {
        filesStore.toggleFolder(node.id)
        lastClickedFolderId.value = node.id
    }
}

// 切换文件夹
const handleToggleFolder = (nodeId: string) => {
    filesStore.toggleFolder(nodeId)
    lastClickedFolderId.value = nodeId
}

// 重命名
const handleRename = (nodeId: string, newName: string) => {
    filesStore.renameNode(nodeId, newName)
}

// 删除
const handleDelete = async (nodeId: string) => {
    if (isTrash.value) {
        await handlePermanentlyDelete(nodeId)
        return
    }

    const confirmed = await confirmDialogService.confirm({
        title: t('fileTree.dialogs.moveToTrashTitle'),
        message: t('confirm.moveToTrash'),
        confirmLabel: t('common.confirm'),
        cancelLabel: t('common.cancel'),
    })
    if (confirmed) {
        await filesStore.deleteNode(nodeId)
    }
}

// 恢复
const handleRestore = async (nodeId: string) => {
    await filesStore.restoreNode(nodeId)
}

// 永久删除
const handlePermanentlyDelete = async (nodeId: string) => {
    const confirmed = await confirmDialogService.confirm({
        title: t('fileTree.dialogs.permanentlyDeleteTitle'),
        message: t('confirm.permanentlyDelete'),
        confirmLabel: t('fileTree.dialogs.deleteConfirmLabel'),
        cancelLabel: t('common.cancel'),
        tone: 'danger',
    })
    if (confirmed) {
        await filesStore.permanentlyDeleteNode(nodeId)
    }
}

// 清空回收站
const handleEmptyTrash = async () => {
    const confirmed = await confirmDialogService.confirm({
        title: t('fileTree.emptyTrash'),
        message: t('fileTree.dialogs.emptyTrashConfirm'),
        confirmLabel: t('fileTree.emptyTrash'),
        cancelLabel: t('common.cancel'),
        tone: 'danger',
    })
    if (confirmed) {
        await filesStore.emptyTrash()
    }
}

// 复制
const handleCopy = (nodeId: string) => {
    currentActionNodeId.value = nodeId
    const node = filesStore.getNodeById(nodeId)
    currentActionParentId.value = node?.parentId

    folderSelectMode.value = 'copy'
    showFolderSelect.value = true
}

// 移动
const handleMove = (nodeId: string) => {
    currentActionNodeId.value = nodeId
    const node = filesStore.getNodeById(nodeId)
    currentActionParentId.value = node?.parentId

    folderSelectMode.value = 'move'
    showFolderSelect.value = true
}

// 处理文件夹选择确认
const handleFolderSelectConfirm = async (targetId: string | undefined) => {
    if (!currentActionNodeId.value) return

    const finalTargetId = targetId || props.categoryId
    if (!finalTargetId) return

    if (folderSelectMode.value === 'move') {
        await filesStore.moveNode(currentActionNodeId.value, finalTargetId, 'inside')
    } else {
        if (typeof filesStore.copyNode !== 'function') {
            console.error('copyNode is not a function! Attempting to reload store...')
            notificationService.error(t('error.systemReload'))
            return
        }
        await filesStore.copyNode(currentActionNodeId.value, finalTargetId)
    }

    currentActionNodeId.value = undefined
    currentActionParentId.value = undefined
}

// 导出
const handleExport = async (node: FileNode) => {
    if (node.type === 'folder') {
        notificationService.info(t('fileTree.dialogs.exportUnsupported'))
        return
    }

    // 确保内容已加载
    let content = node.content
    if (content === undefined) {
        content = await filesStore.loadContent(node.id)
        content = content || ''
    }

    // 转换 JSON 为 Markdown
    const markdown = jsonToMarkdown(content)
    const fileName = node.name.endsWith('.md') ? node.name : node.name + '.md'

    // Tauri 环境：使用原生保存对话框
    if (host.runtime.hasNativeHost) {
        try {
            await host.dialog.exportFile(markdown, fileName)
            return
        } catch (e) {
            // 用户取消或出错
            return
        }
    }

    // 浏览器环境：使用 Blob 下载
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    // 延迟释放 URL，确保浏览器已开始下载
    setTimeout(() => window.URL.revokeObjectURL(url), 1000)
}

// 创建文件
const handleCreateFile = async (parentId?: string) => {
    const targetParentId = resolveCreateParentId(parentId)

    const file = await filesStore.createFile(t('fileTree.untitledNote'), targetParentId)

    // 展开父文件夹，确保新文件在树中可见
    if (parentId) {
        filesStore.expandFolder(parentId)
    }

    filesStore.setCurrentFile(file)

    // 触发重命名
    nextTick(() => {
        filesStore.setRenamingNodeId(file.id)
    })
}

// 创建文件夹
const handleCreateFolder = (parentId?: string) => {
    const targetParentId = resolveCreateParentId(parentId)

    let folder
    try {
        folder = filesStore.createFolder(t('fileTree.newFolderDefault'), targetParentId)
    } catch {
        return
    }

    // 展开父文件夹以便看到新文件夹（如果是在文件夹中创建）
    if (parentId) {
        filesStore.expandFolder(parentId)
    }

    // 触发重命名
    nextTick(() => {
        filesStore.setRenamingNodeId(folder.id)
    })
}

// 在最后点击的文件夹（或当前文档同目录）下创建新文件，否则在根目录创建
const createNewFile = () => {
    handleCreateFile(lastClickedFolderId.value ?? currentFile.value?.parentId)
}

// 在最后点击的文件夹（或当前文档同目录）下创建新文件夹，否则在根目录创建
const createNewFolder = () => {
    handleCreateFolder(lastClickedFolderId.value ?? currentFile.value?.parentId)
}

const handleImportFolder = async () => {
    if (props.categoryId) {
        await filesStore.importFolder(props.categoryId)
    }
}

const handleImportFolderFromPath = async () => {
    if (!host.runtime.hasNativeHost) return

    const result = await host.dialog.showOpenFolderDialog()
    if (result.canceled || !result.filePaths.length) return

    const folderPath = result.filePaths[0]
    await filesStore.importFolderByPath(folderPath, ROOT_CATEGORIES.NOTES)

    if (props.categoryId !== ROOT_CATEGORIES.NOTES) {
        notificationService.info(t('fileTree.dialogs.importIntoNotes'))
    }
}

const handleSyncAll = () => {
    syncStore.syncAll()
}

const {
    focusedNodeId,
    flatVisibleNodes: keyboardFlatNodes,
    handleKeydown: keyboardHandleKeydown,
} = useFileTreeKeyboard({
    displayedNodes: displayedFileTree,
    expandedFolders: effectiveExpandedFolders,
    isRenaming: isRenamingActive,
    isTrash: isTrash.value,
    onSelect: handleSelectNode,
    onToggle: handleToggleFolder,
    onExpand: (nodeId: string) => filesStore.expandFolder(nodeId),
    onCollapse: (nodeId: string) => filesStore.collapseFolder(nodeId),
    onRename: (nodeId: string) => filesStore.setRenamingNodeId(nodeId),
    onDelete: handleDelete,
    onCreateFile: createNewFile,
    onCreateFolder: createNewFolder,
})

const handleTreeKeydown = (event: KeyboardEvent) => {
    keyboardHandleKeydown(event)
}
</script>

<style scoped lang="scss">
@use '@/styles/tree-shared';

.file-tree-header {
    padding: 10px var(--app-space-2) var(--app-space-2);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-shrink: 0;
}

.file-tree-title {
    flex: 0 0 auto;
    font-size: var(--app-font-xs);
    font-weight: 600;
    color: var(--app-text-muted);
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    user-select: none;
}

.view-menu-wrapper {
    position: relative;
}

.view-menu {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    width: 188px;
    z-index: 30;
}

.menu-section-label {
    padding: var(--app-space-15) 10px var(--app-space-1);
    font-size: var(--app-font-xs);
    font-weight: 600;
    color: var(--app-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
}

.file-tree-search {
    padding: 0 var(--app-space-2) 10px;
    flex-shrink: 0;
}

.toolbar {
    display: flex;
    gap: var(--app-space-05);
}

.menu-icon {
    width: var(--tree-row-menu-icon-size);
    height: var(--tree-row-menu-icon-size);
    flex-shrink: 0;
}

.trailing-icon {
    margin-left: auto;
}

.file-tree-content {
    flex: 1;
    overflow-y: auto;
    padding: var(--app-space-1) var(--app-space-2) var(--app-space-3);
}

.file-tree-content::-webkit-scrollbar {
    width: 4px;
}

.file-tree-content::-webkit-scrollbar-track {
    background: transparent;
}

.file-tree-content::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 2px;
}

.file-tree-content:hover::-webkit-scrollbar-thumb {
    background: color-mix(in srgb, var(--app-text-muted) 28%, transparent);
}

.file-tree-content::-webkit-scrollbar-thumb:hover {
    background: color-mix(in srgb, var(--app-text-muted) 44%, transparent);
}

.empty-state {
    padding: 48px 20px;
    text-align: center;
    color: var(--app-text-muted);
}

.empty-state p {
    margin-bottom: 20px;
    font-size: var(--app-font-base);
    line-height: 1.6;
}

.empty-state .btn {
    font-size: var(--app-font-sm);
    padding: 7px var(--app-space-4);
    background-color: var(--app-accent);
    color: var(--app-text-inverse);
    border: 1px solid var(--app-accent);
    border-radius: var(--app-radius-md);
    cursor: pointer;
    transition: all 0.2s;
    font-weight: 500;
}

.empty-state .btn:hover {
    background-color: var(--app-accent-strong);
    box-shadow: none;
}

.empty-state .btn:active {
    transform: scale(0.97);
}

.empty-search-state {
    padding-top: 40px;

    p {
        margin-bottom: 0;
    }
}

@keyframes spin {
    from {
        transform: rotate(0deg);
    }

    to {
        transform: rotate(360deg);
    }
}

.spin {
    animation: spin 1s linear infinite;
}

.sync-success {
    color: var(--app-success) !important;
}

.sync-success :deep(.lucide) {
    transform: scale(1.1);
    transition: transform 0.2s;
}

.batch-toolbar {
    display: flex;
    align-items: center;
    gap: var(--app-space-1);
    padding: var(--app-space-15) var(--app-space-4);
    background: var(--app-surface-hover);
    border-bottom: 1px solid var(--app-border-soft);
}

.batch-info {
    flex: 1;
    font-size: var(--app-font-sm);
    color: var(--app-text-secondary);
    font-weight: 500;
}

.batch-btn {
    width: 26px;
    height: 26px;
    border: none;
    background: transparent;
    cursor: pointer;
    border-radius: var(--app-radius-sm);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--app-text-muted);
    transition: all 0.15s;
}

.batch-btn:hover {
    background-color: var(--app-surface-selected);
    color: var(--app-text-primary);
}

.batch-btn-danger:hover {
    background-color: var(--app-danger-soft);
    color: var(--app-danger);
}

.batch-icon {
    width: 14px;
    height: 14px;
}
</style>
```
