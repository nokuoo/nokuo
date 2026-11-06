<template>
    <bubble-menu v-if="editor" :editor="editor" :tippy-options="bubbleMenuTippyOptions"
        :should-show="shouldShowGuarded" class="bubble-menu-container">
        <div class="bubble-menu-toolbar" :class="{ 'is-table-context': isSelectionInTable }">
            <!-- AI Button -->
            <div v-if="!isSelectionInTable" class="toolbar-group">
                <button class="ai-button" @click="openAiMenu">
                    <Sparkles :size="16" />
                    <span class="ai-button-text">{{ $t('editor.bubbleMenu.askAi') }}</span>
                </button>
            </div>

            <div v-if="!isSelectionInTable" class="divider"></div>

            <!-- Turn Into Dropdown (Simplified) -->
            <div v-if="!isSelectionInTable" class="toolbar-group">
                <div class="dropdown-trigger" ref="turnIntoRef" @click="toggleTurnIntoMenu">
                    <span class="current-node-label">{{ currentNodeLabel }}</span>
                    <ChevronDown :size="12" />

                    <div v-if="showTurnIntoMenu" class="dropdown-menu">
                        <div class="dropdown-label">{{ $t('editor.dragHandle.turnInto') }}</div>
                        <button class="dropdown-item" @click="setNode('paragraph')">
                            <Type :size="14" /> {{ $t('toolbar.paragraph') }}
                        </button>
                        <button class="dropdown-item" @click="setNode('heading', { level: 1 })">
                            <Heading1 :size="14" /> {{ $t('toolbar.heading1') }}
                        </button>
                        <button class="dropdown-item" @click="setNode('heading', { level: 2 })">
                            <Heading2 :size="14" /> {{ $t('toolbar.heading2') }}
                        </button>
                        <button class="dropdown-item" @click="setNode('heading', { level: 3 })">
                            <Heading3 :size="14" /> {{ $t('toolbar.heading3') }}
                        </button>
                        <button class="dropdown-item" @click="toggleList('bulletList')">
                            <List :size="14" /> {{ $t('toolbar.bulletList') }}
                        </button>
                        <button class="dropdown-item" @click="toggleList('orderedList')">
                            <ListOrdered :size="14" /> {{ $t('toolbar.orderedList') }}
                        </button>
                        <button class="dropdown-item" @click="toggleList('taskList')">
                            <ListTodo :size="14" /> {{ $t('toolbar.taskList') }}
                        </button>
                        <button class="dropdown-item" @click="setNode('blockquote')">
                            <Quote :size="14" /> {{ $t('toolbar.blockquote') }}
                        </button>
                        <button class="dropdown-item" @click="setNode('codeBlock')">
                            <Code2 :size="14" /> {{ $t('toolbar.codeBlock') }}
                        </button>
                    </div>
                </div>
            </div>

            <div v-if="!isSelectionInTable" class="divider"></div>

            <!-- Marks -->
            <div class="toolbar-group">
                <button @click="editor.chain().focus().toggleBold().run()"
                    :class="{ 'is-active': editor.isActive('bold') }" :title="$t('toolbar.bold')">
                    <Bold :size="16" />
                </button>
                <button @click="editor.chain().focus().toggleItalic().run()"
                    :class="{ 'is-active': editor.isActive('italic') }" :title="$t('toolbar.italic')">
                    <Italic :size="16" />
                </button>
                <button @click="editor.chain().focus().toggleUnderline().run()"
                    :class="{ 'is-active': editor.isActive('underline') }" :title="$t('toolbar.underline')">
                    <UnderlineIcon :size="16" />
                </button>
                <button @click="editor.chain().focus().toggleStrike().run()"
                    :class="{ 'is-active': editor.isActive('strike') }" :title="$t('toolbar.strike')">
                    <Strikethrough :size="16" />
                </button>
                <button @click="editor.chain().focus().toggleCode().run()"
                    :class="{ 'is-active': editor.isActive('code') }" :title="$t('toolbar.code')">
                    <Code :size="16" />
                </button>
            </div>

            <div class="divider"></div>

            <!-- Link -->
            <div class="toolbar-group">
                <button @click="setLink" :class="{ 'is-active': editor.isActive('link') }" :title="$t('common.url')">
                    <LinkIcon :size="16" />
                </button>
            </div>

            <div class="divider"></div>

            <!-- Colors -->
            <div class="toolbar-group">
                <ColorPicker type="text" :model-value="getEditorTextColor(editor)"
                    @update:model-value="setTextColor" :title="$t('toolbar.textColor')" />
                <ColorPicker type="background" :model-value="getEditorBackgroundColor(editor)"
                    @update:model-value="setBackgroundColor" :title="$t('toolbar.bgColor')" />
            </div>

            <div class="divider"></div>

            <!-- Table Actions -->
            <div class="toolbar-group" v-if="isFitToWidthVisible">
                <button @click="handleFitToWidth" :disabled="!canFitToWidth" :title="fitToWidthLabel">
                    <MoveHorizontal :size="16" />
                </button>
            </div>

            <div class="divider" v-if="isFitToWidthVisible"></div>

            <!-- More Options -->
            <div v-if="!isSelectionInTable" class="toolbar-group">
                <div class="dropdown-trigger" ref="moreRef" @click="toggleMoreMenu">
                    <MoreVertical :size="16" />

                    <div v-if="showMoreMenu" class="dropdown-menu right-aligned">
                        <button class="dropdown-item" @click="editor.chain().focus().toggleSuperscript().run()"
                            :class="{ 'is-active': editor.isActive('superscript') }">
                            {{ $t('toolbar.superscript') }}
                        </button>
                        <button class="dropdown-item" @click="editor.chain().focus().toggleSubscript().run()"
                            :class="{ 'is-active': editor.isActive('subscript') }">
                            {{ $t('toolbar.subscript') }}
                        </button>
                        <div class="dropdown-divider"></div>
                        <button class="dropdown-item" @click="setTextAlignment('left')"
                            :class="{ 'is-active': currentTextAlignment === 'left' }">
                            {{ $t('toolbar.alignLeft') }}
                        </button>
                        <button class="dropdown-item" @click="setTextAlignment('center')"
                            :class="{ 'is-active': currentTextAlignment === 'center' }">
                            {{ $t('toolbar.alignCenter') }}
                        </button>
                        <button class="dropdown-item" @click="setTextAlignment('right')"
                            :class="{ 'is-active': currentTextAlignment === 'right' }">
                            {{ $t('toolbar.alignRight') }}
                        </button>
                    </div>
                </div>
            </div>

        </div>
    </bubble-menu>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import { Editor } from '@tiptap/vue-3'
import { BubbleMenu } from '@tiptap/vue-3/menus'
import { CellSelection } from '@tiptap/pm/tables'
import {
    Bold, Italic, Strikethrough, Underline as UnderlineIcon,
    Code, Heading1, Heading2, Heading3, Type, List, ListOrdered, ListTodo, Quote, Code2,
    ChevronDown, Link as LinkIcon, MoreVertical, Sparkles, MoveHorizontal
} from 'lucide-vue-next'
import ColorPicker from './ColorPicker.vue'
import { useTableFitToWidth } from '@/components/editor/extensions/table-v3/ui/table-fit-to-width-button/use-table-fit-to-width'
import {
    applyEditorBackgroundColor,
    applyEditorTextAlignment,
    applyEditorTextColor,
    getEditorBackgroundColor,
    getEditorTextAlignment,
    getEditorTextColor,
} from '../commands/editor-format-commands'
import type { TableTextAlignment } from '../extensions/table-v3/lib/table-actions'

const props = defineProps<{
    editor: Editor
    shouldShow?: any
}>()

const { t } = useI18n()

const isSelectionInTable = computed(() => {
    if (!props.editor) return false
    const { $from } = props.editor.state.selection

    for (let depth = $from.depth; depth > 0; depth--) {
        if ($from.node(depth).type.name === 'table') {
            return true
        }
    }

    return false
})

const currentTextAlignment = computed(() => {
    if (!props.editor) return null
    return getEditorTextAlignment(props.editor)
})

// BubbleMenu不应在CellSelection时抢占表格交互
const shouldShowGuarded = computed(() => {
    if (!props.editor) return false
    const { selection } = props.editor.state
    if (selection instanceof CellSelection) return false
    return props.shouldShow ? props.shouldShow : undefined
})

const bubbleMenuTippyOptions = computed(() => ({
    duration: 100,
    maxWidth: 'none' as const,
    placement: 'top' as const,
    appendTo: () => document.body,
    popperOptions: {
        modifiers: [
            {
                name: 'preventOverflow',
                options: {
                    boundary: 'viewport',
                    padding: 12,
                },
            },
            {
                name: 'flip',
                options: {
                    padding: 12,
                },
            },
        ],
    },
}))

const openAiMenu = () => {
    if (props.editor && props.editor.view && props.editor.view.dom) {
        const event = new CustomEvent('open-ai-menu', { bubbles: true })
        props.editor.view.dom.dispatchEvent(event)
    }
}

// Table Fit To Width
const {
    isVisible: isFitToWidthVisible,
    canFitToWidth,
    handleFitToWidth,
    label: fitToWidthLabel
} = useTableFitToWidth({
    editor: computed(() => props.editor),
    hideWhenUnavailable: true
})

const showTurnIntoMenu = ref(false)
const showMoreMenu = ref(false)
const turnIntoRef = ref<HTMLElement | null>(null)
const moreRef = ref<HTMLElement | null>(null)

useOnClickOutside(turnIntoRef, () => {
    if (showTurnIntoMenu.value) {
        closeTurnIntoMenu()
    }
})

useOnClickOutside(moreRef, () => {
    if (showMoreMenu.value) {
        closeMoreMenu()
    }
})

const currentNodeLabel = computed(() => {
    if (props.editor.isActive('heading', { level: 1 })) return t('toolbar.heading1')
    if (props.editor.isActive('heading', { level: 2 })) return t('toolbar.heading2')
    if (props.editor.isActive('heading', { level: 3 })) return t('toolbar.heading3')
    if (props.editor.isActive('bulletList')) return t('toolbar.bulletList')
    if (props.editor.isActive('orderedList')) return t('toolbar.orderedList')
    if (props.editor.isActive('taskList')) return t('toolbar.taskList')
    if (props.editor.isActive('blockquote')) return t('toolbar.blockquote')
    if (props.editor.isActive('codeBlock')) return t('toolbar.codeBlock')
    return t('toolbar.paragraph')
})

const toggleTurnIntoMenu = () => {
    showTurnIntoMenu.value = !showTurnIntoMenu.value
    showMoreMenu.value = false
}

const closeTurnIntoMenu = () => {
    showTurnIntoMenu.value = false
}

const toggleMoreMenu = () => {
    showMoreMenu.value = !showMoreMenu.value
    showTurnIntoMenu.value = false
}

const closeMoreMenu = () => {
    showMoreMenu.value = false
}

const setNode = (type: string, attrs = {}) => {
    props.editor.chain().focus().setNode(type, attrs).run()
    closeTurnIntoMenu()
}

const toggleList = (type: string) => {
    const chain = props.editor.chain().focus()
    if (type === 'bulletList') chain.toggleBulletList().run()
    else if (type === 'orderedList') chain.toggleOrderedList().run()
    else if (type === 'taskList') chain.toggleTaskList().run()
    closeTurnIntoMenu()
}

const setLink = () => {
    const previousUrl = props.editor.getAttributes('link').href
    const url = window.prompt(t('common.url'), previousUrl)

    if (url === null) {
        return
    }

    if (url === '') {
        props.editor.chain().focus().extendMarkRange('link').unsetLink().run()
        return
    }

    props.editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
}

const setTextColor = (value: string | null) => {
    applyEditorTextColor(props.editor, value)
}

const setBackgroundColor = (value: string | null) => {
    applyEditorBackgroundColor(props.editor, value)
}

const setTextAlignment = (value: TableTextAlignment) => {
    applyEditorTextAlignment(props.editor, value)
}
</script>

<style scoped>
.bubble-menu-container {
    background: transparent;
}

.bubble-menu-toolbar {
    display: flex;
    align-items: center;
    background-color: var(--app-surface-elevated);
    padding: 4px;
    border-radius: 8px;
    box-shadow: var(--app-shadow-popover);
    border: 1px solid var(--app-border);
    gap: 2px;
}

.bubble-menu-toolbar.is-table-context {
    max-width: min(calc(100vw - 32px), 560px);
    overflow-x: auto;
    scrollbar-width: thin;
}

.toolbar-group {
    display: flex;
    align-items: center;
    gap: 1px;
}

.bubble-menu-toolbar button,
.dropdown-trigger {
    border: none;
    background: transparent;
    color: var(--app-text-primary);
    border-radius: 4px;
    padding: 4px 6px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    height: 28px;
    transition: background-color 0.2s;
    font-size: 14px;
}

.bubble-menu-toolbar button:hover,
.dropdown-trigger:hover {
    background-color: var(--app-surface-hover);
}

.bubble-menu-toolbar button.is-active {
    background-color: var(--app-surface-selected);
    color: var(--app-text-primary);
}

.divider {
    width: 1px;
    height: 16px;
    background-color: var(--app-border-soft);
    margin: 0 4px;
}

/* Dropdown Styles */
.dropdown-trigger {
    position: relative;
    gap: 4px;
    padding: 4px 8px;
    width: auto;
}

.current-node-label {
    font-size: 13px;
    font-weight: 500;
    max-width: 100px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.dropdown-menu {
    position: absolute;
    top: 100%;
    left: 0;
    margin-top: 8px;
    background: var(--app-surface-elevated);
    border: 1px solid var(--app-border);
    border-radius: 6px;
    box-shadow: var(--app-shadow-popover);
    padding: 4px;
    min-width: 180px;
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.dropdown-menu.right-aligned {
    left: auto;
    right: 0;
}

.dropdown-label {
    font-size: 11px;
    color: var(--app-text-muted);
    padding: 4px 8px;
    font-weight: 600;
    text-transform: uppercase;
}

.dropdown-item {
    width: 100%;
    justify-content: flex-start !important;
    gap: 8px;
    padding: 6px 8px !important;
    font-size: 14px !important;
}

.dropdown-divider {
    height: 1px;
    background: var(--app-border-soft);
    margin: 4px 0;
}

.ai-button {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--app-text-secondary) !important;
    font-weight: 500;
    padding: 4px 8px !important;
    width: auto !important;
}

.ai-button:hover {
    background-color: var(--app-surface-hover) !important;
    color: var(--app-text-primary) !important;
}

.ai-button-text {
    font-size: 13px;
}
</style>
