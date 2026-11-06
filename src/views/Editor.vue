<template>
    <div class="editor-page">
        <EditorPreview v-if="isPresentationMode" :content="editorContent" :title="fileTitle" mode="presentation"
            :full-width="isEditorFullWidth"
            @close="handleExitPresentation" />
        <!-- 主内容区域 -->
        <div class="main-content" v-show="!isPresentationMode">
            <!-- 第二栏：文件列表 (List Pane) -->
                    <div class="list-pane" :style="listPaneStyle">
                        <FileTree :category-id="currentCategory" :title="currentCategoryName" />
                    </div>

                    <button
                        v-if="showListPaneResizeHandle"
                        ref="listPaneResizerRef"
                        class="list-pane-resizer"
                        :class="{ 'is-resizing': isResizingListPane }"
                        :style="listPaneResizerStyle"
                        type="button"
                        aria-label="调整文件树宽度"
                        title="拖动调整文件树宽度"
                        @contextmenu.prevent
                        @pointerenter="handleListPaneResizerPointerSync"
                        @pointermove="handleListPaneResizerPointerSync"
                        @pointerleave="handleListPaneResizerPointerLeave"
                        @pointerdown="handleListPaneResizeStart"
                    >
                        <span class="list-pane-resizer-knob" aria-hidden="true">
                            <MoveHorizontal class="list-pane-resizer-icon" />
                        </span>
                    </button>

                    <!-- 第三栏：编辑器区域 (Editor Pane) -->
                    <div class="editor-pane">
                    <!-- 编辑器顶部工具栏 -->
                    <EditorHeader :current-file="currentFile" :has-unsaved-changes="hasUnsavedChanges"
                        :is-device-preview-mode="isDevicePreviewMode" :is-editor-full-width="isEditorFullWidth"
                        :sync-status="syncStatus" :sync-status-text="syncStatusText"
                        :linked-project-count="relatedProjectEntries.length"
                        :related-entry-count="relatedEntryCount"
                        :show-related-toggle="isRelatedPanelCompact"
                        :is-related-panel-open="isRelatedPanelOpen"
                        :remote-sync-state="remoteSyncState" :remote-sync-error="remoteSyncError"
                        :remote-conflict-count="remoteConflictCount" :remote-conflict-tooltip="remoteConflictTooltip"
                        @copy-wechat="handleCopyToWeChat"
                        @toggle-device-preview="isDevicePreviewMode = !isDevicePreviewMode"
                        @toggle-full-width="uiStore.toggleEditorFullWidth()"
                        @open-related-panel="openRelatedPanel"
                        @start-presentation="handleStartPresentation" />

                    <EditorConflictBanner v-if="activeConflict" :conflict="activeConflict"
                        @resolve="handleResolveConflict" />

                    <EditorPreview v-if="isDevicePreviewMode" :content="editorContent" :title="fileTitle" mode="device"
                        :full-width="isEditorFullWidth"
                        @close="isDevicePreviewMode = false" />
                    <template v-else>

                        <EditorEmptyState v-if="vaultLocked" mode="locked" @open-settings="handleSettingsClick" />

                        <EditorEmptyState v-else-if="!currentFile"
                            :mode="currentCategory === ROOT_CATEGORIES.TRASH ? 'trash' : 'category'"
                            :category-name="currentCategoryName"
                            @create-file="createNewFile" />

                        <div v-else class="editor-container" :class="{ 'has-related-configs': relatedConfigEntries.length > 0 || relatedProjectEntries.length > 0 }">
                            <div class="editor-wrapper">
                                <TiptapEditor v-if="currentFile" :key="currentFile.id" :model-value="editorContent"
                                    :editable="true" :full-width="isEditorFullWidth" placeholder="输入内容..." @update:model-value="handleEditorUpdate"
                                    ref="editorRef">
                                    <template #header>
                                        <div class="notion-like-editor-header notion-like-editor-header--editable">
                                            <h1 class="notion-like-title" contenteditable="true"
                                                :data-placeholder="`${t('common.title')}...`"
                                                spellcheck="false"
                                                @input="handleTitleInput" @compositionstart="handleCompositionStart"
                                                @compositionend="handleCompositionEnd" @blur="handleTitleBlur"
                                                ref="titleRef"></h1>
                                        </div>
                                    </template>
                                </TiptapEditor>
                            </div>
                            <RelatedConfigPanel
                                v-if="relatedConfigEntries.length > 0 || relatedProjectEntries.length > 0"
                                v-model="isRelatedPanelOpen"
                                :entries="relatedConfigEntries"
                                :linked-projects="linkedProjectEntries"
                                @open-config="handleOpenConfigPreview"
                                @open-project="handleOpenLinkedProject"
                            />
                        </div>
                    </template>

                    <!-- 底部状态栏 -->
                    <EditorStatusBar
                        :current-file="currentFile"
                        :file-stats="fileStats"
                    />
                </div>
        </div>

        <SettingsModal :visible="isSettingsOpen" @close="isSettingsOpen = false" />
        <GlobalSearchModal :visible="isSearchOpen" @close="isSearchOpen = false" @select-file="handleSearchSelect" />
    </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import { useVaultStore } from '../stores/vault'
import { useFilesStore, type FileNode, ROOT_CATEGORIES, ROOT_CATEGORY_NAMES, SPECIAL_CATEGORIES } from '../stores/files'
import { useSyncStore } from '../stores/sync'
import { useUiStore } from '../stores/ui'
import { useDevWorkspaceStore } from '../stores/devWorkspace'
import { useEditorSession } from '@/hooks/use-editor-session'
import { useEditorAutoSave } from '@/hooks/use-editor-auto-save'
import { useEditorConflict } from '@/hooks/use-editor-conflict'
import { useEditorClipboard } from '@/hooks/use-editor-clipboard'
import { useEditorSaveCommand } from '@/hooks/use-editor-save-command'
import { useEditorShortcuts } from '@/hooks/use-editor-shortcuts'
import { useEventListener } from '@/hooks/use-event-listener'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { linkDocumentToCurrentProject } from '@/services/project-document-linking'
import { MoveHorizontal } from 'lucide-vue-next'
import FileTree from '../components/features/file-tree/FileTree.vue'
import TiptapEditor from '../components/editor/TiptapEditor.vue'
import EditorPreview from '../components/editor/EditorPreview.vue'
import EditorHeader from '../components/editor/EditorHeader.vue'
import EditorConflictBanner from '../components/editor/EditorConflictBanner.vue'
import EditorStatusBar from '../components/editor/EditorStatusBar.vue'
import EditorEmptyState from '../components/editor/EditorEmptyState.vue'
import SettingsModal from '../components/features/settings/SettingsModal.vue'
import GlobalSearchModal from '../components/features/search/GlobalSearchModal.vue'
import RelatedConfigPanel from '../components/editor/RelatedConfigPanel.vue'
import { getWeChatStyledHTML } from '../utils/wechat-formatter'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const filesStore = useFilesStore()
const vaultStore = useVaultStore()
const devWorkspaceStore = useDevWorkspaceStore() // needed for relatedConfigEntries
const uiStore = useUiStore()

const editorRef = ref()
const isEditorFullWidth = computed({
    get: () => uiStore.isEditorFullWidth,
    set: (value: boolean) => uiStore.setEditorFullWidth(value)
})
const isPresentationMode = ref(false)
const isDevicePreviewMode = ref(false)
const isSettingsOpen = ref(false)
const isSearchOpen = ref(false)
const isRelatedPanelOpen = ref(false)
const LIST_PANE_WIDTH_STORAGE_KEY = 'nokuo_editor_list_pane_width'
const LEGACY_LIST_PANE_WIDTH_STORAGE_KEY = 'melon_editor_list_pane_width'
const DEFAULT_LIST_PANE_WIDTH = 260
const MIN_LIST_PANE_WIDTH = 220
const MAX_LIST_PANE_WIDTH = 520
const LIST_PANE_RESIZE_BREAKPOINT = 960
const listPaneWidth = ref(DEFAULT_LIST_PANE_WIDTH)
const isResizingListPane = ref(false)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 0)
const listPaneResizerRef = ref<HTMLElement | null>(null)
const listPaneResizerKnobTop = ref(28)
let listPaneResizeFrame: number | null = null
let pendingListPaneResizeX: number | null = null
let pendingListPaneResizeY: number | null = null
let listPaneResizeStartX = 0
let listPaneResizeStartWidth = DEFAULT_LIST_PANE_WIDTH
const currentFile = computed<FileNode | null>(() => filesStore.currentFile)
const syncStore = useSyncStore()

const resolveCategoryFromRoute = () => {
    if (route.path === '/recent') return SPECIAL_CATEGORIES.RECENT
    if (route.path === '/favorites') return SPECIAL_CATEGORIES.FAVORITES
    if (route.path === '/trash') return ROOT_CATEGORIES.TRASH
    if (route.params.category === 'snippets') return ROOT_CATEGORIES.SNIPPETS
    if (route.params.category === 'diaries') return ROOT_CATEGORIES.DIARIES
    return ROOT_CATEGORIES.NOTES
}

const currentCategory = ref<string>(resolveCategoryFromRoute())
const currentCategoryName = computed(() => {
    if (currentCategory.value === SPECIAL_CATEGORIES.RECENT) return t('sidebar.recent')
    if (currentCategory.value === SPECIAL_CATEGORIES.FAVORITES) return t('sidebar.favorites')
    if (currentCategory.value === SPECIAL_CATEGORIES.CONFLICTS) return t('sidebar.conflicts')
    return t(ROOT_CATEGORY_NAMES[currentCategory.value as keyof typeof ROOT_CATEGORY_NAMES])
})
const lastOpenedFileIdsByCategory = ref<Record<string, string | null>>({})
const { handleCopyToWeChat } = useEditorClipboard({
    editorRef,
    getWeChatStyledHTML
})

const clampListPaneWidth = (value: number) => Math.min(MAX_LIST_PANE_WIDTH, Math.max(MIN_LIST_PANE_WIDTH, value))

const listPaneStyle = computed(() => ({
    width: `${listPaneWidth.value}px`
}))

const listPaneResizerStyle = computed(() => ({
    '--list-pane-resizer-knob-top': `${listPaneResizerKnobTop.value}px`
}))

const showListPaneResizeHandle = computed(() => viewportWidth.value >= LIST_PANE_RESIZE_BREAKPOINT)
const isRelatedPanelCompact = computed(() => viewportWidth.value > 0 && viewportWidth.value < 1220)
const relatedEntryCount = computed(() => relatedProjectEntries.value.length + relatedConfigEntries.value.length)

const updateViewportWidth = () => {
    viewportWidth.value = window.innerWidth
}

const syncListPaneResizerKnobPosition = (clientY: number) => {
    const element = listPaneResizerRef.value
    if (!element) {
        return
    }

    const rect = element.getBoundingClientRect()
    const nextTop = clientY - rect.top
    listPaneResizerKnobTop.value = Math.min(rect.height - 20, Math.max(20, nextTop))
}

const flushListPaneResizeFrame = () => {
    listPaneResizeFrame = null

    if (pendingListPaneResizeY !== null) {
        syncListPaneResizerKnobPosition(pendingListPaneResizeY)
    }

    if (isResizingListPane.value && pendingListPaneResizeX !== null) {
        listPaneWidth.value = clampListPaneWidth(
            listPaneResizeStartWidth + (pendingListPaneResizeX - listPaneResizeStartX)
        )
    }
}

const scheduleListPaneResizeFrame = (clientY?: number) => {
    if (typeof clientY === 'number') {
        pendingListPaneResizeY = clientY
    }

    if (listPaneResizeFrame !== null) {
        return
    }

    listPaneResizeFrame = window.requestAnimationFrame(flushListPaneResizeFrame)
}

const persistListPaneWidth = async (width: number) => {
    try {
        await host.storage.setValue(LIST_PANE_WIDTH_STORAGE_KEY, width)
    } catch (error) {
        console.error('Persist list pane width error:', error)
        browserStorage.setJson(LIST_PANE_WIDTH_STORAGE_KEY, width)
    }
}

const loadListPaneWidth = async () => {
    try {
        const storedWidth = await host.storage.getValue(LIST_PANE_WIDTH_STORAGE_KEY)
            || await host.storage.getValue(LEGACY_LIST_PANE_WIDTH_STORAGE_KEY)
        if (typeof storedWidth === 'number' && Number.isFinite(storedWidth)) {
            listPaneWidth.value = clampListPaneWidth(storedWidth)
            return
        }
    } catch (error) {
        console.error('Load list pane width error:', error)
    }

    const browserStoredWidth = browserStorage.getJsonWithFallback<number>(LIST_PANE_WIDTH_STORAGE_KEY, LEGACY_LIST_PANE_WIDTH_STORAGE_KEY)
    if (typeof browserStoredWidth === 'number' && Number.isFinite(browserStoredWidth)) {
        listPaneWidth.value = clampListPaneWidth(browserStoredWidth)
    }
}

const stopListPaneResize = () => {
    isResizingListPane.value = false
    document.body.classList.remove('is-resizing-list-pane')
}

const handleListPaneResizeMove = (event: PointerEvent) => {
    if (!isResizingListPane.value || !showListPaneResizeHandle.value) {
        return
    }

    pendingListPaneResizeX = event.clientX
    pendingListPaneResizeY = event.clientY
    scheduleListPaneResizeFrame()
}

const handleListPaneResizeEnd = () => {
    if (!isResizingListPane.value) {
        return
    }

    stopListPaneResize()
    void persistListPaneWidth(listPaneWidth.value)
}

const handleListPaneResizeStart = (event: PointerEvent) => {
    if (!showListPaneResizeHandle.value || event.button !== 0) {
        return
    }

    event.preventDefault()
    if (event.currentTarget instanceof HTMLElement) {
        event.currentTarget.setPointerCapture(event.pointerId)
    }
    listPaneResizeStartX = event.clientX
    listPaneResizeStartWidth = listPaneWidth.value
    pendingListPaneResizeX = event.clientX
    pendingListPaneResizeY = event.clientY
    isResizingListPane.value = true
    document.body.classList.add('is-resizing-list-pane')
    scheduleListPaneResizeFrame()
}

const handleListPaneResizerPointerSync = (event: PointerEvent) => {
    if (isResizingListPane.value) {
        pendingListPaneResizeY = event.clientY
        scheduleListPaneResizeFrame()
    } else {
        syncListPaneResizerKnobPosition(event.clientY)
    }
}

const handleListPaneResizerPointerLeave = () => {
    if (isResizingListPane.value) {
        return
    }

    listPaneResizerKnobTop.value = 28
}

// 计算属性
const isDesktop = computed(() => host.runtime.isDesktop)
const vaultLocked = computed(() => isDesktop.value && !!vaultStore.state.vaultConfig && !vaultStore.state.isUnlocked)
const {
    editorContent,
    fileTitle,
    hasUnsavedChanges,
    titleRef,
    fileStats,
    refreshEditorContent,
    setEditorContent,
    setHasUnsavedChanges,
    handleTitleInput,
    handleCompositionStart,
    handleCompositionEnd,
    handleTitleBlur
} = useEditorSession({
    currentFile,
    filesStore,
    vaultStore,
    vaultLocked
})
const {
    isSaving,
    saveCurrentFile,
    handleEditorUpdate,
    clearAutoSaveTimer
} = useEditorAutoSave({
    currentFile,
    editorContent,
    hasUnsavedChanges,
    filesStore
})
let unregisterCurrentEditorSaver: (() => void) | null = null
const {
    activeConflict,
    handleResolveConflict,
    syncStatus,
    syncStatusText,
    remoteSyncState,
    remoteSyncError,
    remoteConflictCount,
    remoteConflictTooltip
} = useEditorConflict({
    currentFile,
    filesStore,
    syncStore,
    vaultStore,
    isSaving,
    hasUnsavedChanges,
    setEditorContent,
    setHasUnsavedChanges
})

const { saveCurrentFileFromShortcut } = useEditorSaveCommand({
    currentFile,
    editorContent,
    saveCurrentFile,
    markEditorActivity: syncStore.markEditorActivity,
})

const relatedConfigEntries = computed(() => {
    const docId = currentFile.value?.id
    const projectSpace = devWorkspaceStore.projectSpace
    if (!docId || !projectSpace) {
        return []
    }

    return projectSpace.projects.flatMap((project) => {
        const ownerLabel = project.affiliation || '独立项目'

        return project.items
            .filter((item) => item.relatedDocIds?.includes(docId))
            .map((item) => ({
                item,
                projectName: project.name,
                ownerLabel,
            }))
    })
})

const relationLabels = {
    spec: '需求 / 规格',
    api: 'API 说明',
    deploy: '部署文档',
    note: '项目笔记',
    meeting: '会议纪要',
    other: '其他',
}

const relatedProjectEntries = computed(() => {
    const docId = currentFile.value?.id
    if (!docId || !devWorkspaceStore.workspaceData) {
        return []
    }

    return devWorkspaceStore.getDocumentProjectLinks(docId)
        .map((link) => {
            const project = devWorkspaceStore.projects.find((item) => item.id === link.projectId)
            if (!project) return null
            return {
                link,
                project,
                relationLabel: relationLabels[link.relationType] || '项目关联',
            }
        })
        .filter((entry): entry is NonNullable<typeof entry> => !!entry)
})

const linkedProjectEntries = computed(() =>
    relatedProjectEntries.value.map((entry) => ({
        linkId: entry.link.id,
        projectId: entry.project.id,
        projectName: entry.project.name,
        relationLabel: relationLabels[entry.link.relationType] || '项目关联',
    })),
)

const findFirstFileInCategory = (categoryId: string) => {
    const walk = (parentId?: string): FileNode | null => {
        const children = filesStore.getChildrenByParentId(parentId)
        for (const node of children) {
            if (node.type === 'file' && !node.deletedAt) {
                return node
            }

            if (node.type === 'folder') {
                const nested = walk(node.id)
                if (nested) {
                    return nested
                }
            }
        }

        return null
    }

    return walk(categoryId)
}

const selectDefaultDocumentForCategory = async (categoryId: string) => {
    if (categoryId === ROOT_CATEGORIES.TRASH) {
        return
    }

    if (currentFile.value) {
        const currentCategoryId = getCategoryForFile(currentFile.value)
        if (currentCategoryId === categoryId) {
            return
        }
    }

    const firstFile = findFirstFileInCategory(categoryId)
    if (firstFile) {
        await filesStore.setCurrentFile(firstFile)
    }
}

const handleCategoryClick = (category: string) => {
    currentCategory.value = category
    isSettingsOpen.value = false

    if (currentFile.value) {
        refreshEditorContent()
    }
}

const handleSettingsClick = () => {
    isSettingsOpen.value = true
}

const handleSearchClick = () => {
    isSearchOpen.value = true
}

const handleSearchSelect = async (file: FileNode) => {
    const targetCategory = getCategoryForFile(file) || ROOT_CATEGORIES.NOTES
    currentCategory.value = targetCategory
    await filesStore.setCurrentFile(file)
    isSearchOpen.value = false
}

const handleOpenConfigPreview = () => {
    router.push('/dev-workspace')
}

const openRelatedPanel = () => {
    isRelatedPanelOpen.value = true
}

const handleOpenLinkedProject = async (projectId: string) => {
    await devWorkspaceStore.setCurrentProject(projectId)
    await router.push('/dev-workspace')
}

const handleUnlinkFromProject = async (linkId: string) => {
    await devWorkspaceStore.deleteProjectDocumentLink(linkId)
}

const handleFileSelect = (file: FileNode) => {
    filesStore.setCurrentFile(file)
}

// 处理登出 (Lock Vault)
const handleLockVault = async () => {
    if (hasUnsavedChanges.value) {
        const confirmed = await confirmDialogService.confirm({
            title: '锁定保险库',
            message: '您有未保存的更改，确定要锁定吗？',
            confirmLabel: '继续锁定',
            cancelLabel: '取消',
            tone: 'danger',
        })
        if (!confirmed) {
            return
        }
    }

    // Clear local cache if user wants to force lock (optional behavior)
    // For now we just lock the store and redirect
    try {
        vaultStore.lock()
    } catch (error) {
        console.error('Lock failed:', error)
    } finally {
        router.push('/unlock-vault')
    }
}

// 处理退出演示模式
const handleStartPresentation = async () => {
    isPresentationMode.value = true
}

// 处理退出演示模式
const handleExitPresentation = async () => {
    isPresentationMode.value = false
}

const getCategoryForFile = (file: FileNode | null) => {
    let node: FileNode | undefined | null = file

    while (node?.parentId) {
        if (Object.values(ROOT_CATEGORIES).includes(node.parentId as typeof ROOT_CATEGORIES[keyof typeof ROOT_CATEGORIES])) {
            return node.parentId
        }
        node = filesStore.getNodeById(node.parentId)
    }

    return null
}

const isWritableDocumentCategory = (category: string) => {
    return (
        category === ROOT_CATEGORIES.NOTES ||
        category === ROOT_CATEGORIES.SNIPPETS ||
        category === ROOT_CATEGORIES.DIARIES
    )
}

const resolveNewFileParentCategory = () => {
    if (isWritableDocumentCategory(currentCategory.value)) {
        return currentCategory.value
    }

    const currentFileCategory = getCategoryForFile(currentFile.value)
    if (currentFileCategory && isWritableDocumentCategory(currentFileCategory)) {
        return currentFileCategory
    }

    return ROOT_CATEGORIES.NOTES
}

// 创建新文件
const createNewFile = async () => {
    if (currentCategory.value === ROOT_CATEGORIES.TRASH) {
        return
    }

    const parentCategory = resolveNewFileParentCategory()
    const file = await filesStore.createFile(t('fileTree.untitledNote'), parentCategory)
    await filesStore.setCurrentFile(file)

    await linkDocumentToCurrentProject(devWorkspaceStore, file.id)

    nextTick(() => {
        filesStore.setRenamingNodeId(file.id)
    })
}

watch(currentFile, (file) => {
    if (!file || file.type !== 'file') {
        return
    }

    const category = getCategoryForFile(file)
    if (!category) {
        return
    }

    lastOpenedFileIdsByCategory.value[category] = file.id
})

watch(currentCategory, async (category) => {
    const rememberedFileId = lastOpenedFileIdsByCategory.value[category]

    if (!rememberedFileId) {
        await selectDefaultDocumentForCategory(category)
        return
    }

    const rememberedFile = filesStore.getNodeById(rememberedFileId)
    if (!rememberedFile || rememberedFile.type !== 'file' || getCategoryForFile(rememberedFile) !== category) {
        lastOpenedFileIdsByCategory.value[category] = null
        await selectDefaultDocumentForCategory(category)
        return
    }

    await filesStore.setCurrentFile(rememberedFile)
})

watch(
    () => [currentCategory.value, filesStore.files.length],
    async () => {
        if (currentFile.value) {
            return
        }

        await selectDefaultDocumentForCategory(currentCategory.value)
    },
    { immediate: true },
)

watch(showListPaneResizeHandle, (visible) => {
    if (!visible) {
        stopListPaneResize()
    }
})

useEditorShortcuts({
    currentFile,
    editorContent,
    hasUnsavedChanges,
    saveCurrentFile,
    saveCurrentFileFromShortcut,
    createNewFile,
    openSearch: handleSearchClick
})

onMounted(() => {
    void loadListPaneWidth()
    void selectDefaultDocumentForCategory(currentCategory.value)
    unregisterCurrentEditorSaver = syncStore.registerCurrentEditorSaver(async () => {
        if (!currentFile.value || !hasUnsavedChanges.value) return
        clearAutoSaveTimer()
        await saveCurrentFile(editorContent.value)
    })
})

onUnmounted(() => {
    unregisterCurrentEditorSaver?.()
    unregisterCurrentEditorSaver = null
    stopListPaneResize()
    if (listPaneResizeFrame !== null) {
        window.cancelAnimationFrame(listPaneResizeFrame)
    }
    clearAutoSaveTimer()
})

useEventListener('resize', updateViewportWidth, window)
useEventListener('pointermove', handleListPaneResizeMove, window)
useEventListener('pointerup', handleListPaneResizeEnd, window)
useEventListener('pointercancel', handleListPaneResizeEnd, window)
useEventListener('nokuo-open-settings', handleSettingsClick)

watch(viewportWidth, (width) => {
    if (width >= 1220) {
        isRelatedPanelOpen.value = false
    }
})

watch(() => route.fullPath, () => {
    currentCategory.value = resolveCategoryFromRoute()
})
</script>

<style scoped lang="scss">
@use '@/components/editor/editor-title.scss' as *;

.editor-wrapper {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 0;
    transition: all var(--app-motion-slow);
}

.editor-page {
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: color-mix(in srgb, var(--app-surface-subtle) 34%, var(--app-bg));
    color: var(--app-text-primary);
}

.main-content {
    flex: 1;
    display: flex;
    overflow: hidden;
    background: transparent;
}

/* 第二栏：文件列表 */
.list-pane {
    border-right: 1px solid var(--app-border);
    display: flex;
    flex-direction: column;
    background: transparent;
    flex-shrink: 0;
    min-width: 0;
}

.list-pane-resizer {
    width: 12px;
    margin-left: -6px;
    margin-right: -6px;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: col-resize;
    flex-shrink: 0;
    position: relative;
    z-index: 2;
}

.list-pane-resizer::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: 1px;
    transform: translateX(-50%);
    background-color: var(--app-border-soft);
    transition: background-color var(--app-motion-base), width var(--app-motion-base);
}

.list-pane-resizer-knob {
    position: absolute;
    top: var(--list-pane-resizer-knob-top, 28px);
    left: 50%;
    transform: translate(-50%, -50%);
    width: 16px;
    height: 22px;
    border-radius: var(--app-radius-pill);
    border: 1px solid var(--app-border);
    background-color: var(--app-surface-elevated);
    box-shadow: var(--app-shadow-card);
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    pointer-events: none;
    will-change: top, opacity;
    transition: opacity var(--app-motion-fast), border-color var(--app-motion-base), box-shadow var(--app-motion-base), background-color var(--app-motion-base);
}

.list-pane-resizer-icon {
    width: 11px;
    height: 11px;
    color: var(--app-text-muted);
}

.list-pane-resizer:hover::before,
.list-pane-resizer.is-resizing::before {
    width: 2px;
    background-color: var(--app-border-strong);
}

.list-pane-resizer:hover .list-pane-resizer-knob,
.list-pane-resizer.is-resizing .list-pane-resizer-knob {
    opacity: 1;
    border-color: var(--app-border-strong);
    background-color: var(--app-surface);
    box-shadow: var(--app-shadow-popover);
}

/* 第三栏：编辑器区域 */
.editor-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background-color: color-mix(in srgb, var(--app-surface-subtle) 42%, var(--app-bg));
    position: relative;
}

.editor-container {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-height: 0;
}

.editor-container.has-related-configs {
    flex-direction: row;
}

.editor-container.has-related-configs .editor-wrapper {
    min-width: 0;
}

:global(body.is-resizing-list-pane) {
    cursor: col-resize;
    user-select: none;
}

/* ── 关联提示条 ──────────────────────────────────── */
.link-prompt-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-space-3);
    padding: 8px 14px;
    border-top: 1px solid var(--app-border-soft);
    background: color-mix(in srgb, var(--app-accent, #2563eb) 4%, var(--app-surface, #fff));
    font-size: var(--app-font-sm);
    color: var(--app-text-secondary);
}

.link-prompt-text strong {
    color: var(--app-text-primary);
    font-weight: 650;
}

.link-prompt-actions {
    display: flex;
    gap: var(--app-space-15);
    flex-shrink: 0;
}

.link-prompt-btn {
    padding: 4px 10px;
    border: 1px solid var(--app-border-soft);
    border-radius: var(--app-radius-sm);
    background: var(--app-surface);
    color: var(--app-text-secondary);
    cursor: pointer;
    font: inherit;
    font-size: var(--app-font-sm);
    font-weight: 600;
    transition: border-color var(--app-motion-fast), background var(--app-motion-fast), color var(--app-motion-fast);
}

.link-prompt-btn:hover {
    border-color: var(--app-border);
    background: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.link-prompt-btn--confirm {
    border-color: var(--app-accent, #2563eb);
    background: var(--app-accent, #2563eb);
    color: #fff;
}

.link-prompt-btn--confirm:hover {
    opacity: 0.9;
    color: #fff;
}

.link-prompt-enter-active,
.link-prompt-leave-active {
    transition: opacity var(--app-motion-base), transform var(--app-motion-base);
}

.link-prompt-enter-from,
.link-prompt-leave-to {
    opacity: 0;
    transform: translateY(4px);
}
</style>
