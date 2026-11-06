<template>
    <div class="tiptap-editor notion-like-editor-wrapper" :class="{ 'is-full-width': fullWidth }">
        <ConflictResolution v-if="hasConflict && fileId" :fileId="fileId" />
        <editor-toolbar v-if="editor && editor.isEditable && !hideToolbar" :editor="editor"
            @open-settings="emit('open-settings')" />

        <div class="editor-main" :class="{ 'has-toc': tocItems.length && showToc }">
            <div ref="scrollContainerRef" class="editor-scroll-container">
                <div class="editor-layout-wrapper">
                    <!-- Main Editor Area -->
                    <div class="editor-content-column">
                        <div class="editor-header-slot">
                            <slot name="header"></slot>
                        </div>

                        <editor-content v-if="editor" :editor="editor" class="editor-content" />

                        <!-- Table UI Components -->
                        <TableOverlays v-if="editor && editor.isEditable && !isAiMenuOpen" :editor="editor" />

                        <!-- Block action handle: node operations only, content dragging disabled -->
                        <BlockActionHandle v-if="editor" :editor="editor" :on-node-change="onDragHandleNodeChange">
                            <DragHandle :editor="editor" :node-pos="dragHandlePos"
                                @menu-state="handleDragMenuState" />
                        </BlockActionHandle>

                        <!-- Floating Menus -->
                        <editor-bubble-menu v-if="editor && editor.isEditable && !isAiMenuOpen" :editor="editor"
                            :should-show="shouldShowBubbleMenu" />
                        <AiMenu v-if="editor && editor.isEditable" ref="aiMenuRef" :editor="editor"
                            @update:visible="isAiMenuOpen = $event" />
                    </div>

                    <!-- TOC Sidebar -->
                    <div v-if="tocItems.length && showToc" class="toc-sidebar">
                        <div class="toc-header">
                            <div class="toc-title">{{ $t('editor.toc') }}</div>
                            <button class="toc-close-btn" @click="showToc = false" :title="$t('editor.tocHide')">
                                <PanelRightClose :size="14" />
                            </button>
                        </div>
                        <button v-for="(item, index) in tocItems" :key="item.id + '-' + index" class="toc-item"
                            :class="{ 'is-active': item.isActive }"
                            :style="getTocItemStyle(item)" @click="scrollToTocItem(item)"
                            type="button">
                            <span class="toc-index">{{ item.itemIndex }}.</span>
                            <span class="toc-text">{{ item.textContent }}</span>
                        </button>
                    </div>
                </div>
            </div>

            <!-- TOC Toggle Button (when hidden) -->
            <div v-if="tocItems.length && !showToc" class="toc-toggle-container">
                <button class="toc-toggle-btn" @click="showToc = true" :title="$t('editor.tocShow')">
                    <List :size="18" />
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'
import { ref, watch, computed } from 'vue'
import { useEditorMediaUpload } from '@/hooks/use-editor-media-upload'
import { useEditorPaste } from '@/hooks/use-editor-paste'
import { useEditorToc } from '@/hooks/use-editor-toc'
import { useFloatingEditorMenus } from '@/hooks/use-floating-editor-menus'
import { useEditorRuntime } from '@/hooks/use-editor-runtime'
import { PanelRightClose, List } from 'lucide-vue-next'
import EditorToolbar from './ui/EditorToolbar.vue'
import EditorBubbleMenu from './ui/EditorBubbleMenu.vue'
import BlockActionHandle from './extensions/drag-handle/BlockActionHandle.vue'
import DragHandle from './extensions/drag-handle/DragHandle.vue'
import AiMenu from './ui/AiMenu.vue'
import TableOverlays from './extensions/table-v3/TableOverlays.vue'
import ConflictResolution from './ui/ConflictResolution.vue'
import { useSyncStore } from '../../stores/sync'

// Styles
import '@/styles/tiptap-content.scss'
import '@/components/editor/extensions/table-v3/table-v3.scss'

const props = defineProps<{
    editor?: any
    editable?: boolean
    hideToolbar?: boolean
    fullWidth?: boolean
    initialContent?: any
    modelValue?: string
    placeholder?: string
    fileId?: string
}>()

const emit = defineEmits(['open-settings', 'update', 'update:modelValue', 'save'])

const syncStore = useSyncStore()

const hasConflict = computed(() => props.fileId && syncStore.conflicts.has(props.fileId))
const fullWidth = computed(() => !!props.fullWidth)

const { uploadImage, isImageFile } = useEditorMediaUpload()

// editorRef 占位：paste composable 需要 editor，但 editor 创建时又需要 paste handlers
// editor 创建后立即通过 watch 赋值打破循环
const editorRef = ref<any>()
const { handlePaste, handleDrop } = useEditorPaste({ editor: editorRef, uploadImage, isImageFile })

const scrollContainerRef = ref<HTMLElement | null>(null)

const { tocItems, showToc, onTocUpdate, scrollToTocItem, getTocItemStyle } = useEditorToc({
    editor: editorRef,
    scrollContainerRef,
})

const {
    aiMenuRef,
    isAiMenuOpen,
    dragHandlePos,
    shouldShowBubbleMenu,
    onDragHandleNodeChange,
    handleDragMenuState,
    bindAiMenuListener,
} = useFloatingEditorMenus({ editor: editorRef })

const { editor } = useEditorRuntime({
    modelValue: computed(() => props.modelValue),
    editable: computed(() => props.editable),
    placeholder: computed(() => props.placeholder),
    externalEditor: computed(() => props.editor),
    handlePaste,
    handleDrop,
    onTocUpdate,
    scrollContainerRef,
    bindAiMenuListener,
    onContentUpdate: (ed, jsonStr) => {
        emit('update:modelValue', jsonStr ?? JSON.stringify(ed.getJSON()))
        emit('update', { editor: ed })
    },
})

// 同步 editor 到所有子 composable 的 ref，打破循环依赖
watch(editor, (ed) => { editorRef.value = ed }, { immediate: true })

defineExpose({
    editor
})
</script>

<style scoped lang="scss">
@use '@/components/editor/ui/slash-dropdown-menu/slash-dropdown-menu.scss' as *;
@import url("https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap");

.tiptap-editor {
    --tt-toolbar-height: 44px;
    --tt-theme-text: var(--app-text-primary);
    --tt-bg-color: var(--app-bg);
    --tt-scrollbar-color: color-mix(in srgb, var(--app-text-muted) 30%, transparent);
    --editor-content-padding-x: 32px;
    --editor-content-inline-width: clamp(640px, 62vw, 720px);
    --editor-paper-max-width: calc(var(--editor-content-inline-width) + var(--editor-content-padding-x) * 2);
    --editor-shell-max-width: 1180px;
    --editor-paper-bg: color-mix(in srgb, var(--app-surface) 97%, var(--app-bg));
    --editor-paper-border: color-mix(in srgb, var(--app-border-soft) 58%, transparent);
    --editor-paper-shadow: 0 10px 28px color-mix(in srgb, var(--app-text-primary) 5%, transparent);

    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    background-color: var(--tt-bg-color);
    font-family: "Inter", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", sans-serif;
    color: var(--tt-theme-text);
}

.tiptap-editor.is-full-width {
    --editor-content-inline-width: clamp(760px, 76vw, 980px);
    --editor-paper-max-width: min(100%, calc(var(--editor-content-inline-width) + var(--editor-content-padding-x) * 2));
    --editor-shell-max-width: 1420px;
}

.dark :deep(.tiptap-editor) {
    --tt-theme-text: var(--app-text-primary);
    --tt-bg-color: var(--app-surface);
    --tt-scrollbar-color: color-mix(in srgb, var(--app-text-muted) 34%, transparent);
}

/* Scrollbar Styles */
.tiptap-editor ::-webkit-scrollbar {
    width: 0.25rem;
}

.tiptap-editor * {
    scrollbar-width: thin;
    scrollbar-color: var(--tt-scrollbar-color) transparent;
}

.tiptap-editor ::-webkit-scrollbar-thumb {
    background-color: var(--tt-scrollbar-color);
    border-radius: 9999px;
}

.tiptap-editor ::-webkit-scrollbar-track {
    background: transparent;
}

.editor-main {
    flex: 1;
    min-height: 0;
    display: flex;
    overflow: hidden;
    position: relative;
    background: transparent;
}

.editor-scroll-container {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    position: relative;
    background: transparent;
}

.editor-layout-wrapper {
    max-width: var(--editor-shell-max-width);
    margin: 0 auto;
    width: 100%;
    display: flex;
    flex: 1;
    position: relative;
    justify-content: center;
    padding: 28px 32px 40px;
    gap: 28px;
}

.editor-content-column {
    flex: 0 1 var(--editor-paper-max-width);
    width: min(100%, var(--editor-paper-max-width));
    max-width: var(--editor-paper-max-width);
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 28px 0 40px;
    position: relative;
    background: var(--editor-paper-bg);
    border: 1px solid var(--editor-paper-border);
    border-radius: var(--app-radius-xl);
    box-shadow: var(--editor-paper-shadow);
    overflow: hidden;
}

.editor-header-slot {
    margin-bottom: 18px;
    padding: 0;
}

.editor-content {
    flex: 1;
    max-width: var(--editor-content-inline-width);
    width: 100%;
    min-width: 0;
    margin: 0 auto;
    padding: 0 var(--editor-content-padding-x);
}

/* Tiptap Internal Styles Override */
:deep(.tiptap.ProseMirror) {
    flex: 1;
    min-height: 100%;
    width: 100%;
    padding: 0 0 24vh;
    box-sizing: border-box;
    font-family: "Inter", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", sans-serif;
}

/* TOC Sidebar Styles */
.toc-sidebar {
    width: 216px;
    padding: 14px;
    position: sticky;
    top: 20px;
    max-height: calc(100vh - 96px);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1px;
    align-self: flex-start;
    color: var(--app-text-secondary);
    background: color-mix(in srgb, var(--editor-paper-bg) 58%, transparent);
    border: 1px solid color-mix(in srgb, var(--app-border-soft) 62%, transparent);
    border-radius: var(--app-radius-lg);
    backdrop-filter: blur(12px);
}

.toc-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    padding: 0 2px 8px;
    border-bottom: 1px solid color-mix(in srgb, var(--app-border-soft) 40%, transparent);
}

.toc-title {
    font-size: var(--app-font-xs);
    color: var(--app-text-muted);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
}

.toc-close-btn {
    background: transparent;
    border: 1px solid transparent;
    cursor: pointer;
    color: var(--app-text-muted);
    padding: 4px;
    border-radius: var(--app-radius-md);
    display: flex;
    transition: all var(--app-motion-fast);
}

.toc-close-btn:hover {
    background: color-mix(in srgb, var(--app-surface-subtle) 72%, transparent);
    border-color: color-mix(in srgb, var(--app-border-soft) 64%, transparent);
    color: var(--app-text-primary);
}

.toc-item {
    display: flex;
    align-items: center;
    text-align: left;
    background: transparent;
    border: none;
    cursor: pointer;
    padding: 7px 10px;
    font-size: var(--app-font-sm);
    line-height: 1.4;
    color: color-mix(in srgb, var(--app-text-secondary) 85%, var(--app-text-muted));
    border-radius: var(--app-radius-sm);
    transition: background-color var(--app-motion-base), color var(--app-motion-base);
    width: 100%;
    min-width: 0;
    position: relative;
}

.toc-item:hover {
    background: color-mix(in srgb, var(--app-surface-subtle) 76%, transparent);
    color: var(--app-text-primary);
}

.toc-item.is-active {
    color: var(--app-accent);
    font-weight: 600;
    background: color-mix(in srgb, var(--app-accent) 8%, transparent);
}

.toc-index {
    margin-right: 8px;
    color: var(--app-text-muted);
    opacity: 0.6;
    font-size: var(--app-font-xs);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
    min-width: 16px;
    text-align: right;
}

.toc-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    flex: 1;
}

.toc-item.is-active .toc-index {
    color: var(--app-accent);
    opacity: 1;
}

.toc-toggle-container {
    position: absolute;
    right: 24px;
    top: 18px;
    z-index: 50;
}

.toc-toggle-btn {
    background: color-mix(in srgb, var(--editor-paper-bg) 92%, var(--app-bg));
    border: 1px solid color-mix(in srgb, var(--app-border-soft) 70%, transparent);
    cursor: pointer;
    color: var(--app-text-muted);
    padding: 6px;
    border-radius: var(--app-radius-md);
    display: flex;
    box-shadow: 0 4px 12px color-mix(in srgb, var(--app-text-primary) 5%, transparent);
    transition: all var(--app-motion-fast);
}

.toc-toggle-btn:hover {
    color: var(--app-text-primary);
    background: color-mix(in srgb, var(--app-surface-subtle) 82%, var(--app-bg));
    box-shadow: 0 8px 18px color-mix(in srgb, var(--app-text-primary) 7%, transparent);
}

/* Ensure drag handle is visible */
:deep(.drag-handle-plugin) {
    z-index: 100;
}

/* Responsive adjustments */
@media screen and (max-width: 1180px) {
    .tiptap-editor {
        --editor-content-inline-width: clamp(620px, 78vw, 760px);
        --editor-content-padding-x: 24px;
    }

    .tiptap-editor.is-full-width {
        --editor-content-inline-width: clamp(700px, 88vw, 920px);
    }

    .editor-layout-wrapper {
        padding: 22px 20px 30px;
        gap: 18px;
    }

    .toc-sidebar {
        width: 200px;
    }
}

@media screen and (max-width: 768px) {
    .tiptap-editor {
        --editor-content-inline-width: 100%;
        --editor-content-padding-x: 16px;
    }

    .editor-layout-wrapper {
        padding: 16px 12px 22px;
        flex-direction: column;
    }

    .toc-sidebar {
        display: none;
    }

    :deep(.tiptap.ProseMirror) {
        padding: 0 0 20vh;
    }

    .editor-header-slot {
        margin-bottom: 12px;
    }

    .editor-content {
        padding: 0 16px;
    }
}
</style>
