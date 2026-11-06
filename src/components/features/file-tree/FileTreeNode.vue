<template>
    <div class="file-tree-node" role="treeitem" :aria-selected="isSelected" :aria-expanded="node.type === 'folder' ? isExpanded : undefined">
        <div class="tree-row" :class="{
            'tree-row--active': isSelected,
            'tree-row--expanded': node.type === 'folder' && isExpanded,
            'tree-row--branch': node.type === 'folder',
            'is-focused': isFocused,
            'menu-open': showMenu,
            'drag-over-before': localDropPosition === 'before',
            'drag-over-after': localDropPosition === 'after',
            'drag-over-inside': localDropPosition === 'inside'
        }" :style="depthStyle"
            :data-node-id="node.id"
            :data-node-type="node.type"
            @click="handleClick" @contextmenu="handleContextMenu"
            @pointerdown="handlePointerDown">
            <span class="tree-row__state-bg" aria-hidden="true"></span>
            <span v-if="depth > 0" class="depth-guide" aria-hidden="true"></span>
            <span v-if="depth > 0" class="depth-connector" aria-hidden="true"></span>

            <div class="tree-row__main" :class="{
                'tree-row__main--active': isSelected
            }">
                <button
                    v-if="node.type === 'folder'"
                    type="button"
                    class="tree-row__toggle"
                    :class="{ 'tree-row__toggle--expanded': isExpanded }"
                    :aria-label="isExpanded ? 'Collapse folder' : 'Expand folder'"
                    @click.stop="$emit('toggle', props.node.id)"
                >
                    <ChevronRight class="tree-row__toggle-icon" />
                </button>
                <span v-else class="tree-row__toggle-spacer" aria-hidden="true"></span>

                <span class="tree-row__icon">
                    <component :is="isExpanded ? FolderOpen : Folder" v-if="node.type === 'folder'" />
                    <FileText v-else />
                </span>

                <span class="tree-row__label" v-if="!isRenaming">
                    <span
                        v-for="(segment, index) in highlightedSegments"
                        :key="`${node.id}-${index}`"
                        :class="{ 'match-highlight': segment.highlighted }"
                    >
                        {{ segment.text }}
                    </span>
                </span>

                <Star v-if="node.isFavorite && !isRenaming" class="favorite-icon" />

                <span v-if="nodeStatusBadge && !isRenaming" class="status-badge" :class="nodeStatusBadge" :title="nodeStatusLabel"></span>

                <input v-if="isRenaming" ref="renameInput" v-model="renameName" class="rename-input"
                    @blur="handleRenameSubmit" @keyup.enter="handleRenameSubmit" @keyup.escape="handleRenameCancel" />
            </div>

            <div class="tree-row__actions" v-if="!isRenaming">
                <AppButton
                    variant="ghost"
                    size="sm"
                    :icon-only="true"
                    class="tree-action-btn"
                    :class="{ 'tree-action-btn--visible': showMenu }"
                    @click.stop="toggleMenu"
                    ref="triggerRef"
                >
                    <MoreHorizontal :size="14" />
                </AppButton>
            </div>
        </div>

        <div v-if="node.type === 'folder' && isExpanded && node.children" class="tree-children" role="group">
            <FileTreeNode v-for="child in node.children" :key="child.id" :node="child" :current-file-id="currentFileId"
                :expanded-folders="expandedFolders" :is-trash="isTrash" :highlight-query="highlightQuery"
                :focused-id="focusedId" :depth="depth + 1" @select="$emit('select', $event)"
                @toggle="$emit('toggle', $event)" @rename="(nodeId, newName) => $emit('rename', nodeId, newName)"
                @delete="$emit('delete', $event)" @restore="$emit('restore', $event)"
                @permanently-delete="$emit('permanently-delete', $event)" @create-file="$emit('create-file', $event)"
                @create-folder="$emit('create-folder', $event)" @copy="$emit('copy', $event)"
                @move="$emit('move', $event)" @export="$emit('export', $event)" />
        </div>
    </div>

    <Teleport to="body">
        <div v-if="showMenu" class="tree-context-menu" ref="menuRef" :style="menuStyle" @click.stop>
            <template v-if="!isTrash">
                <button class="tree-context-menu__item" v-if="node.type === 'folder'" @click="handleAction('create-file')">
                    <FilePlus :size="14" /> <span>{{ $t('fileTree.contextMenu.newFile') }}</span>
                </button>
                <button class="tree-context-menu__item" v-if="node.type === 'folder'" @click="handleAction('create-folder')">
                    <FolderPlus :size="14" /> <span>{{ $t('fileTree.contextMenu.newFolder') }}</span>
                </button>
                <div class="tree-context-menu__divider" v-if="node.type === 'folder'"></div>

                <button class="tree-context-menu__item" @click="handleAction('copy')">
                    <Copy :size="14" /> <span>{{ $t('fileTree.contextMenu.copy') }}</span>
                </button>
                <button class="tree-context-menu__item" @click="handleAction('move')">
                    <Scissors :size="14" /> <span>{{ $t('fileTree.contextMenu.move') }}</span>
                </button>
                <button class="tree-context-menu__item" @click="handleAction('export')">
                    <FileOutput :size="14" /> <span>{{ $t('fileTree.contextMenu.export') }}</span>
                </button>
                <div class="tree-context-menu__divider"></div>

                <button class="tree-context-menu__item" @click="handleAction('rename')">
                    <Pencil :size="14" /> <span>{{ $t('fileTree.contextMenu.rename') }}</span>
                </button>
                <button class="tree-context-menu__item tree-context-menu__item--danger" @click="handleAction('delete')">
                    <Trash2 :size="14" /> <span>{{ $t('fileTree.contextMenu.delete') }}</span>
                </button>
            </template>
            <template v-else>
                <button class="tree-context-menu__item" @click="handleAction('restore')">
                    <RotateCcw :size="14" /> <span>{{ $t('fileTree.contextMenu.restore') }}</span>
                </button>
                <button class="tree-context-menu__item tree-context-menu__item--danger" @click="handleAction('permanently-delete')">
                    <X :size="14" /> <span>{{ $t('fileTree.contextMenu.permanentlyDelete') }}</span>
                </button>
            </template>
        </div>
    </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch, inject } from 'vue'
import { useFilesStore, type FileNode, ROOT_CATEGORIES } from '@/stores/files'
import { useSyncStore } from '@/stores/sync'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/button/AppButton.vue'
import { FILE_TREE_DRAG_SORT_KEY } from './use-file-tree-drag-sort'
import {
    FolderOpen, Folder, FileText, MoreHorizontal, ChevronRight,
    FilePlus, FolderPlus, Copy, Scissors, FileOutput,
    Pencil, Trash2, RotateCcw, X, Star
} from 'lucide-vue-next'

interface Props {
    node: FileNode
    currentFileId?: string
    expandedFolders: Set<string>
    isTrash?: boolean
    highlightQuery?: string
    focusedId?: string | null
    depth?: number
}

interface Emits {
    (e: 'select', node: FileNode): void
    (e: 'toggle', nodeId: string): void
    (e: 'rename', nodeId: string, newName: string): void
    (e: 'delete', nodeId: string): void
    (e: 'restore', nodeId: string): void
    (e: 'permanently-delete', nodeId: string): void
    (e: 'create-file', parentId: string): void
    (e: 'create-folder', parentId: string): void
    (e: 'copy', nodeId: string): void
    (e: 'move', nodeId: string): void
    (e: 'export', node: FileNode): void
}

const props = withDefaults(defineProps<Props>(), {
    depth: 0,
})
const emit = defineEmits<Emits>()
const { t } = useI18n()
const filesStore = useFilesStore()
const syncStore = useSyncStore()
const dragSort = inject(FILE_TREE_DRAG_SORT_KEY)!
const onDragStart = inject<(nodeId: string, e: PointerEvent) => void>('fileTreeDragStart')!

const isRenaming = ref(false)
const renameName = ref('')
const renameInput = ref<HTMLInputElement>()
const showMenu = ref(false)
const menuRef = ref<HTMLElement>()
const triggerRef = ref<InstanceType<typeof AppButton>>()
const menuPosition = ref({ x: 0, y: 0 })

const menuStyle = computed(() => ({
    left: `${menuPosition.value.x}px`,
    top: `${menuPosition.value.y}px`,
}))

const displayName = computed(() => {
    switch (props.node.id) {
        case ROOT_CATEGORIES.NOTES: return t('sidebar.notes')
        case ROOT_CATEGORIES.SNIPPETS: return t('sidebar.snippets')
        case ROOT_CATEGORIES.DIARIES: return t('sidebar.diaries')
        case ROOT_CATEGORIES.TRASH: return t('sidebar.trash')
        default: return props.node.name
    }
})

const highlightedSegments = computed(() => {
    const query = props.highlightQuery?.trim()
    const name = displayName.value

    if (!query) {
        return [{ text: name, highlighted: false }]
    }

    const normalizedName = name.toLocaleLowerCase()
    const normalizedQuery = query.toLocaleLowerCase()
    const segments = []
    let cursor = 0

    while (cursor < name.length) {
        const matchIndex = normalizedName.indexOf(normalizedQuery, cursor)

        if (matchIndex === -1) {
            segments.push({
                text: name.slice(cursor),
                highlighted: false
            })
            break
        }

        if (matchIndex > cursor) {
            segments.push({
                text: name.slice(cursor, matchIndex),
                highlighted: false
            })
        }

        segments.push({
            text: name.slice(matchIndex, matchIndex + normalizedQuery.length),
            highlighted: true
        })

        cursor = matchIndex + normalizedQuery.length
    }

    return segments.length > 0 ? segments : [{ text: name, highlighted: false }]
})

const isSelected = computed(() => props.currentFileId === props.node.id)
const isExpanded = computed(() => props.expandedFolders.has(props.node.id))
const isFocused = computed(() => props.focusedId === props.node.id)
const depth = computed(() => props.depth)
const depthStyle = computed(() => {
    const currentDepth = depth.value
    const leadingSlot = props.node.type === 'file' ? 22 : 0
    return {
        '--tree-depth': String(currentDepth),
        '--guide-left': `${14 + Math.max(currentDepth - 1, 0) * 22 + leadingSlot}px`,
        '--tree-leading-slot': `${leadingSlot}px`,
    }
})

const nodeStatusBadge = computed(() => {
    if (props.node.type !== "file" || props.isTrash) return null
    if (syncStore.conflicts.has(props.node.id)) return "conflict"
    return null
})

const nodeStatusLabel = computed(() => {
    if (nodeStatusBadge.value === "conflict") return t("fileTree.statusConflict")
    return ""
})
// 本节点是否是当前拖放目标
const isDropTarget = computed(() =>
    dragSort.dropTargetNodeId.value === props.node.id
)
const localDropPosition = computed(() =>
    isDropTarget.value ? dragSort.dropPosition.value : null
)

// 监听全局重命名状态
watch(() => filesStore.renamingNodeId, (newId) => {
    if (newId === props.node.id) {
        startRename()
    }
})

// 点击外部关闭菜单
const closeMenu = (e: MouseEvent) => {
    if (showMenu.value &&
        menuRef.value &&
        !menuRef.value.contains(e.target as Node) &&
        triggerRef.value &&
        !(triggerRef.value.$el as HTMLElement).contains(e.target as Node)) {
        showMenu.value = false
    }
}

watch(showMenu, (isOpen, _wasOpen, onCleanup) => {
    if (!isOpen) return

    window.addEventListener('click', closeMenu)
    onCleanup(() => {
        window.removeEventListener('click', closeMenu)
    })
})

const toggleMenu = () => {
    if (!showMenu.value && triggerRef.value) {
        const el = triggerRef.value.$el as HTMLElement
        const rect = el.getBoundingClientRect()
        menuPosition.value = {
            x: rect.left,
            y: rect.bottom + 4,
        }
    }
    showMenu.value = !showMenu.value
}

const handleAction = (action: string) => {
    showMenu.value = false
    if (action === 'rename') {
        startRename()
    } else if (action === 'export') {
        emit(action as any, props.node)
    } else {
        emit(action as any, props.node.id)
    }
}

// 点击节点
const handleClick = () => {
    if (dragSort.consumeClickSuppression(props.node.id)) return
    emit('select', props.node)
}

// 右键菜单
const handleContextMenu = (event: MouseEvent) => {
    event.preventDefault()
    if (props.isTrash) {
        menuPosition.value = { x: event.clientX, y: event.clientY }
        showMenu.value = true
    } else if (!isRenaming.value) {
        menuPosition.value = { x: event.clientX, y: event.clientY }
        showMenu.value = true
    }
}

// 开始重命名
const startRename = async () => {
    isRenaming.value = true
    renameName.value = props.node.name

    await nextTick()
    if (renameInput.value) {
        renameInput.value.focus()
        renameInput.value.select()
    }
}

// 提交重命名
const handleRenameSubmit = () => {
    if (renameName.value.trim() && renameName.value.trim() !== props.node.name) {
        emit('rename', props.node.id, renameName.value.trim())
    }
    isRenaming.value = false
    if (filesStore.renamingNodeId === props.node.id) {
        filesStore.setRenamingNodeId(null)
    }
}

// 取消重命名
const handleRenameCancel = () => {
    isRenaming.value = false
    renameName.value = props.node.name
    if (filesStore.renamingNodeId === props.node.id) {
        filesStore.setRenamingNodeId(null)
    }
}

// 拖拽：pointerdown 通知父组件开始追踪
const handlePointerDown = (e: PointerEvent) => {
    if (isRenaming.value || props.isTrash) return
    onDragStart(props.node.id, e)
}
</script>

<style scoped lang="scss">
@use '@/styles/tree-shared';

.file-tree-node {
    user-select: none;
}

.tree-row {
    --tree-indent-step: 22px;
    --tree-content-left: calc(var(--tree-row-padding-x) + var(--tree-depth, 0) * var(--tree-indent-step));
    --tree-state-left: calc(var(--tree-content-left) + var(--tree-leading-slot, 0px));
    padding-left: var(--tree-content-left);
    isolation: isolate;
    user-select: none;
    -webkit-user-select: none;
}

.tree-row:hover {
    background: transparent;
}

.tree-row.tree-row--active,
.tree-row.tree-row--expanded {
    background: transparent;
}

.tree-row.tree-row--active {
    color: var(--app-text-secondary);
    font-weight: 600;
}

.tree-row__state-bg {
    position: absolute;
    z-index: 0;
    left: var(--tree-state-left);
    right: 0;
    top: 0;
    bottom: 0;
    border-radius: var(--tree-row-radius);
    background: transparent;
    opacity: 0;
    pointer-events: none;
    transition: background-color 0.12s ease, opacity 0.12s ease;
}

.tree-row:hover .tree-row__state-bg,
.tree-row.menu-open .tree-row__state-bg,
.tree-row.is-focused .tree-row__state-bg {
    opacity: 1;
    background: var(--app-surface-subtle);
}

.tree-row.tree-row--active .tree-row__state-bg,
.tree-row.tree-row--active:hover .tree-row__state-bg,
.tree-row.tree-row--active.menu-open .tree-row__state-bg {
    opacity: 1;
    background: color-mix(in srgb, var(--app-accent-soft) 55%, var(--app-surface-subtle));
}

.tree-row__main {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    position: relative;
    z-index: 2;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    padding: 0 8px;
    border-radius: var(--tree-row-radius);
    transition: background-color 0.12s ease, color 0.12s ease;
}

.tree-row__actions {
    position: relative;
    z-index: 2;
    margin-left: auto;
}

.tree-row__main--active {
    color: var(--app-accent);
}

.tree-row__main--active .tree-row__icon,
.tree-row__main--active .tree-row__label,
.tree-row__main--active .favorite-icon,
.tree-row__main--active .status-badge,
.tree-row__main--active .status-badge {
    color: var(--app-accent);
}

.tree-row__main--active .rename-input,
.tree-row__main--active .rename-input {
    color: var(--app-text-primary);
}

.depth-guide,
.depth-connector {
    position: absolute;
    z-index: 1;
    pointer-events: none;
}

.depth-guide {
    left: var(--guide-left);
    top: 3px;
    bottom: 3px;
    width: 1px;
    background: var(--app-border-soft);
}

.depth-connector {
    left: calc(var(--guide-left) + 1px);
    top: 50%;
    width: 16px;
    height: 1px;
    transform: translateY(-50%);
    background: var(--app-border-soft);
}

.tree-row.drag-over-before::before {
    content: '';
    position: absolute;
    z-index: 3;
    top: -1px;
    left: 4px;
    right: 4px;
    height: 2px;
    background-color: var(--app-accent);
    border-radius: 1px;
}

.tree-row.drag-over-after::after {
    content: '';
    position: absolute;
    z-index: 3;
    bottom: -1px;
    left: 4px;
    right: 4px;
    height: 2px;
    background-color: var(--app-accent);
    border-radius: 1px;
}

.tree-row.drag-over-inside {
    background: transparent;
}

.tree-row.drag-over-inside .tree-row__state-bg {
    opacity: 1;
    background: var(--app-accent-muted);
    outline: 1.5px dashed var(--app-accent);
    outline-offset: -1px;
}

.rename-input {
    flex: 1;
    border: 1.5px solid var(--app-accent);
    border-radius: var(--app-radius-md);
    padding: 3px 8px;
    outline: none;
    font-size: 13px;
    width: 100%;
    background: var(--app-surface);
    color: var(--app-text-primary);
    box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.favorite-icon {
    width: 12px;
    height: 12px;
    color: var(--app-warning);
    flex-shrink: 0;
}

.status-badge {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;

    &.conflict {
        background: var(--app-warning);
    }
}

.match-highlight {
    background: color-mix(in srgb, var(--app-warning-soft) 80%, transparent);
    border-radius: 2px;
}
</style>
