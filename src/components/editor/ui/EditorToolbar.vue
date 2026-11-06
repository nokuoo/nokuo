<template>
    <Toolbar class="toolbar" v-if="editor">
        <!-- 1. 历史记录 -->
        <ToolbarGroup>
            <Button @click="editor.chain().focus().undo().run()" :disabled="!editor.can().undo()"
                :tooltip="$t('toolbar.undo')" size="small">
                <Undo :size="16" />
            </Button>
            <Button @click="editor.chain().focus().redo().run()" :disabled="!editor.can().redo()"
                :tooltip="$t('toolbar.redo')" size="small">
                <Redo :size="16" />
            </Button>
        </ToolbarGroup>

        <ToolbarSeparator />

        <!-- 2. 格式与字体 -->
        <ToolbarGroup>
            <!-- 标题 -->
            <ToolbarDropdown :title="$t('toolbar.headings')" :is-active="editor.isActive('heading')" :disabled="isTableTextOnlyContext" layout="vertical">
                <template #icon>
                    <Heading1 :size="16" v-if="editor.isActive('heading', { level: 1 })" />
                    <Heading2 :size="16" v-else-if="editor.isActive('heading', { level: 2 })" />
                    <Heading3 :size="16" v-else-if="editor.isActive('heading', { level: 3 })" />
                    <Type :size="16" v-else />
                </template>

                <Button @click="editor.chain().focus().setParagraph().run()"
                    :class="{ 'is-active': !editor.isActive('heading') }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <Type :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.paragraph') }}
                </Button>
                <Button @click="editor.chain().focus().toggleHeading({ level: 1 }).run()" :disabled="isTableTextOnlyContext"
                    :class="{ 'is-active': editor.isActive('heading', { level: 1 }) }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <Heading1 :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.heading1') }}
                </Button>
                <Button @click="editor.chain().focus().toggleHeading({ level: 2 }).run()" :disabled="isTableTextOnlyContext"
                    :class="{ 'is-active': editor.isActive('heading', { level: 2 }) }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <Heading2 :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.heading2') }}
                </Button>
                <Button @click="editor.chain().focus().toggleHeading({ level: 3 }).run()" :disabled="isTableTextOnlyContext"
                    :class="{ 'is-active': editor.isActive('heading', { level: 3 }) }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <Heading3 :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.heading3') }}
                </Button>
            </ToolbarDropdown>

            <!-- 字体 -->
            <select class="toolbar-select"
                @change="editor.chain().focus().setFontFamily(($event.target as HTMLSelectElement).value).run()"
                :value="currentFontFamily" :title="$t('toolbar.font')">
                <option value="" disabled selected>{{ $t('toolbar.font') }}</option>
                <option value="Inter">Inter</option>
                <option value="Comic Sans MS, Comic Sans">Comic Sans</option>
                <option value="serif">Serif</option>
                <option value="monospace">Monospace</option>
                <option value="cursive">Cursive</option>
            </select>

            <!-- 字号 -->
            <select class="toolbar-select"
                @change="editor.chain().focus().setFontSize(($event.target as HTMLSelectElement).value).run()"
                :value="editor.getAttributes('textStyle').fontSize || ''" :title="$t('toolbar.fontSize')">
                <option value="" disabled selected>{{ $t('toolbar.fontSize') }}</option>
                <option value="12px">12px</option>
                <option value="14px">14px</option>
                <option value="16px">16px</option>
                <option value="18px">18px</option>
                <option value="20px">20px</option>
                <option value="24px">24px</option>
                <option value="30px">30px</option>
            </select>

            <!-- 行高 -->
            <select class="toolbar-select"
                @change="editor.chain().focus().setLineHeight(($event.target as HTMLSelectElement).value).run()"
                :value="currentLineHeight" :title="$t('toolbar.lineHeight')">
                <option value="" disabled selected>{{ $t('toolbar.lineHeight') }}</option>
                <option value="1">1.0</option>
                <option value="1.25">1.25</option>
                <option value="1.5">1.5</option>
                <option value="1.75">1.75</option>
                <option value="2">2.0</option>
            </select>

            <Button @click="clearFormatting" :tooltip="$t('toolbar.clearFormat')" size="small">
                <Eraser :size="16" />
            </Button>
        </ToolbarGroup>

        <ToolbarSeparator />

        <!-- 3. 文本样式 -->
        <ToolbarGroup>
            <Button @click="editor.chain().focus().toggleBold().run()" :class="{ 'is-active': editor.isActive('bold') }"
                :tooltip="$t('toolbar.bold')" size="small">
                <Bold :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleItalic().run()"
                :class="{ 'is-active': editor.isActive('italic') }" :tooltip="$t('toolbar.italic')" size="small">
                <Italic :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleUnderline().run()"
                :class="{ 'is-active': editor.isActive('underline') }" :tooltip="$t('toolbar.underline')" size="small">
                <UnderlineIcon :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleStrike().run()"
                :class="{ 'is-active': editor.isActive('strike') }" :tooltip="$t('toolbar.strike')" size="small">
                <Strikethrough :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleCode().run()" :class="{ 'is-active': editor.isActive('code') }"
                :tooltip="$t('toolbar.code')" size="small">
                <Code :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleSubscript().run()"
                :class="{ 'is-active': editor.isActive('subscript') }" :tooltip="$t('toolbar.subscript')" size="small">
                <Subscript :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleSuperscript().run()"
                :class="{ 'is-active': editor.isActive('superscript') }" :tooltip="$t('toolbar.superscript')"
                size="small">
                <Superscript :size="16" />
            </Button>
        </ToolbarGroup>

        <ToolbarSeparator />

        <!-- 4. 颜色与链接 -->
        <ToolbarGroup>
            <LinkPopover :editor="editor" />

            <ColorPicker type="text" :model-value="getEditorTextColor(editor)"
                @update:model-value="setTextColor" :title="$t('toolbar.textColor')" />
            <ColorPicker type="background" :model-value="getEditorBackgroundColor(editor)"
                @update:model-value="setBackgroundColor" :title="$t('toolbar.bgColor')" />

        </ToolbarGroup>

        <ToolbarSeparator />

        <!-- 5. 段落与列表 -->
        <ToolbarGroup>
            <ToolbarDropdown :title="$t('toolbar.align')" :is-active="Boolean(currentTextAlignment)">
                <template #icon>
                    <AlignLeft :size="16" v-if="currentTextAlignment === 'left'" />
                    <AlignCenter :size="16" v-else-if="currentTextAlignment === 'center'" />
                    <AlignRight :size="16" v-else-if="currentTextAlignment === 'right'" />
                    <AlignJustify :size="16" v-else-if="currentTextAlignment === 'justify'" />
                    <AlignLeft :size="16" v-else />
                </template>

                <Button @click="setTextAlignment('left')"
                    :class="{ 'is-active': currentTextAlignment === 'left' }" :tooltip="$t('toolbar.alignLeft')"
                    size="small">
                    <AlignLeft :size="16" />
                </Button>
                <Button @click="setTextAlignment('center')"
                    :class="{ 'is-active': currentTextAlignment === 'center' }"
                    :tooltip="$t('toolbar.alignCenter')" size="small">
                    <AlignCenter :size="16" />
                </Button>
                <Button @click="setTextAlignment('right')"
                    :class="{ 'is-active': currentTextAlignment === 'right' }"
                    :tooltip="$t('toolbar.alignRight')" size="small">
                    <AlignRight :size="16" />
                </Button>
                <Button @click="setTextAlignment('justify')"
                    :class="{ 'is-active': currentTextAlignment === 'justify' }"
                    :tooltip="$t('toolbar.alignJustify')" size="small">
                    <AlignJustify :size="16" />
                </Button>

                <div style="height: 1px; background-color: var(--app-border-soft); margin: 4px 0; width: 100%;"></div>

                <Button @click="(editor.chain().focus() as any).setNodeVAlign('top').run()"
                    :class="{ 'is-active': editor.isActive({ verticalAlign: 'top' }) }"
                    :tooltip="$t('toolbar.alignTop')" size="small">
                    <ArrowUpToLine :size="16" />
                </Button>
                <Button @click="(editor.chain().focus() as any).setNodeVAlign('middle').run()"
                    :class="{ 'is-active': editor.isActive({ verticalAlign: 'middle' }) }"
                    :tooltip="$t('toolbar.alignMiddle')" size="small">
                    <MoveVertical :size="16" />
                </Button>
                <Button @click="(editor.chain().focus() as any).setNodeVAlign('bottom').run()"
                    :class="{ 'is-active': editor.isActive({ verticalAlign: 'bottom' }) }"
                    :tooltip="$t('toolbar.alignBottom')" size="small">
                    <ArrowDownToLine :size="16" />
                </Button>
            </ToolbarDropdown>

            <ToolbarDropdown :title="$t('toolbar.list')" :disabled="isTableTextOnlyContext"
                :is-active="editor.isActive('bulletList') || editor.isActive('orderedList') || editor.isActive('taskList')"
                layout="vertical">
                <template #icon>
                    <ListOrdered :size="16" v-if="editor.isActive('orderedList')" />
                    <ListTodo :size="16" v-else-if="editor.isActive('taskList')" />
                    <List :size="16" v-else />
                </template>

                <Button @click="editor.chain().focus().toggleBulletList().run()" :disabled="isTableTextOnlyContext"
                    :class="{ 'is-active': editor.isActive('bulletList') }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <List :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.bulletList') }}
                </Button>
                <Button @click="editor.chain().focus().toggleOrderedList().run()" :disabled="isTableTextOnlyContext"
                    :class="{ 'is-active': editor.isActive('orderedList') }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <ListOrdered :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.orderedList') }}
                </Button>
                <Button @click="editor.chain().focus().toggleTaskList().run()" :disabled="isTableTextOnlyContext"
                    :class="{ 'is-active': editor.isActive('taskList') }"
                    style="width: 100%; justify-content: flex-start;" size="small">
                    <ListTodo :size="16" style="margin-right: 8px;" /> {{ $t('toolbar.taskList') }}
                </Button>
            </ToolbarDropdown>

            <Button @click="editor.chain().focus().outdent().run()" :tooltip="$t('toolbar.outdent')" size="small">
                <OutdentIcon :size="16" />
            </Button>
            <Button @click="editor.chain().focus().indent().run()" :tooltip="$t('toolbar.indent')" size="small">
                <IndentIcon :size="16" />
            </Button>
        </ToolbarGroup>

        <ToolbarSeparator />

        <!-- 6. 插入 -->
        <ToolbarGroup>
            <Button @click="editor.chain().focus().toggleBlockquote().run()" :disabled="isTableTextOnlyContext"
                :class="{ 'is-active': editor.isActive('blockquote') }" :tooltip="$t('toolbar.blockquote')"
                size="small">
                <Quote :size="16" />
            </Button>
            <Button @click="editor.chain().focus().setCallout().run()" :disabled="isTableTextOnlyContext"
                :class="{ 'is-active': editor.isActive('callout') }" :tooltip="$t('toolbar.callout')" size="small">
                <Lightbulb :size="16" />
            </Button>
            <Button @click="editor.chain().focus().toggleCodeBlock().run()" :disabled="isTableTextOnlyContext"
                :class="{ 'is-active': editor.isActive('codeBlock') }" :tooltip="$t('toolbar.codeBlock')" size="small">
                <Code2 :size="16" />
            </Button>
            <Button @click="editor.chain().focus().setHorizontalRule().run()" :disabled="isTableTextOnlyContext" :tooltip="$t('toolbar.horizontalRule')"
                size="small">
                <Minus :size="16" />
            </Button>
            <Button @click="editor.chain().focus().insertContent({ type: 'mathBlock' }).run()" :disabled="isTableTextOnlyContext"
                :tooltip="$t('toolbar.math')" size="small">
                <Sigma :size="16" />
            </Button>
            <Button @click="editor.chain().focus().setImageUploadNode().run()" :disabled="isTableTextOnlyContext" :tooltip="$t('toolbar.image')"
                size="small">
                <ImageIcon :size="16" />
            </Button>

            <Popover v-model:open="showEmojiPicker">
                <PopoverTrigger :as="Button" :tooltip="$t('toolbar.emoji')" size="small">
                    <Smile :size="16" />
                </PopoverTrigger>
                <PopoverContent class="emoji-picker-content" :portal="true">
                    <EmojiPicker :editor="editor" @close="showEmojiPicker = false" />
                </PopoverContent>
            </Popover>

            <TableTriggerButton :editor="editor" />
            <Button :disabled="!editor.can().deleteTable()" @click="editor.chain().focus().deleteTable().run()"
                :tooltip="$t('toolbar.deleteTable')" size="small">
                <Trash2 :size="16" />
            </Button>

            <Button @click="editor.chain().focus().insertContent({ type: 'paper' }).run()" :disabled="isTableTextOnlyContext"
                :tooltip="$t('toolbar.paper')" size="small">
                <PenTool :size="16" />
            </Button>
        </ToolbarGroup>

        <div class="spacer"></div>

        <!-- 7. 特殊功能 -->
        <ToolbarGroup>
            <Button @click="openAiMenu" :tooltip="$t('toolbar.ai')" class="toolbar-ai-button" size="small">
                <Sparkles :size="16" />
            </Button>
            <Button @click="editor.chain().focus().insertContent({ type: 'secretBlock' }).run()" :disabled="isTableTextOnlyContext"
                :tooltip="$t('toolbar.secretBlock')" size="small">
                <Lock :size="16" />
            </Button>
            <Button @click="editor.chain().focus().insertContent({ type: 'linkBlock' }).run()" :disabled="isTableTextOnlyContext"
                :tooltip="$t('toolbar.linkBlock')" size="small">
                <LinkIcon :size="16" />
            </Button>

            <Popover v-model:open="showPresetMenu">
                <PopoverTrigger :as="Button" :tooltip="$t('toolbar.presetTemplate')" size="small" :disabled="isTableTextOnlyContext">
                    <Blocks :size="16" />
                    <ChevronDown :size="12" />
                </PopoverTrigger>
                <PopoverContent class="preset-dropdown" :portal="true">
                    <div class="preset-group">
                        <div class="preset-group-label">{{ $t('toolbar.serviceConfig') }}</div>
                        <button class="preset-item" @click="insertPreset('service:database')">
                            <Database :size="14" />
                            <span>{{ $t('toolbar.database') }}</span>
                        </button>
                        <button class="preset-item" @click="insertPreset('service:server')">
                            <Server :size="14" />
                            <span>{{ $t('toolbar.server') }}</span>
                        </button>
                        <button class="preset-item" @click="insertPreset('service:api')">
                            <Code :size="14" />
                            <span>{{ $t('toolbar.api') }}</span>
                        </button>
                    </div>
                    <div class="preset-divider"></div>
                    <div class="preset-group">
                        <div class="preset-group-label">AI 配置</div>
                        <button class="preset-item" @click="insertPreset('ai:openai')">
                            <Sparkles :size="14" />
                            <span>OpenAI</span>
                        </button>
                        <button class="preset-item" @click="insertPreset('ai:gemini')">
                            <Sparkles :size="14" />
                            <span>Gemini</span>
                        </button>
                        <button class="preset-item" @click="insertPreset('ai:anthropic')">
                            <Sparkles :size="14" />
                            <span>Claude</span>
                        </button>
                        <button class="preset-item" @click="insertPreset('ai:custom')">
                            <Bot :size="14" />
                            <span>自定义 AI</span>
                        </button>
                    </div>
                    <div class="preset-divider"></div>
                    <div class="preset-group">
                        <div class="preset-group-label">{{ $t('toolbar.credential') }}</div>
                        <button class="preset-item" @click="insertPreset('credential:aws')">
                            <Key :size="14" />
                            <span>{{ $t('toolbar.aws') }}</span>
                        </button>
                    </div>
                </PopoverContent>
            </Popover>
        </ToolbarGroup>

        <ToolbarSeparator />

        <!-- 8. 系统与视图 -->
        <ToolbarGroup>
            <Button @click="toggleFocusMode" :class="{ 'is-active': isFocusMode }" :tooltip="$t('toolbar.focusMode')"
                size="small">
                <Eye v-if="!isFocusMode" :size="16" />
                <EyeOff v-else :size="16" />
            </Button>

            <Button @click="themeStore.toggleTheme()" :tooltip="$t('toolbar.toggleTheme')" size="small">
                <Sun v-if="themeStore.theme === 'dark'" :size="16" />
                <Moon v-else :size="16" />
            </Button>
        </ToolbarGroup>

    </Toolbar>
</template>

<script setup lang="ts">
import { Editor } from '@tiptap/vue-3'
import { ref, computed, inject, nextTick } from 'vue'
import { host } from '@/platform/host'
import { SERVICE_TEMPLATES, CREDENTIAL_TEMPLATES, AI_PROVIDER_TEMPLATES } from '../../../utils/templates'
import { useI18n } from 'vue-i18n'
import LinkPopover from './link-popover/LinkPopover.vue'
import ColorPicker from './ColorPicker.vue'
import EmojiPicker from './EmojiPicker.vue'
import TableTriggerButton from '../extensions/table-v3/ui/table-trigger-button/TableTriggerButton.vue'
import ToolbarDropdown from './ToolbarDropdown.vue'
import { Toolbar, ToolbarGroup, ToolbarSeparator } from '../../ui/toolbar'
import { Button } from '../../ui/button'
import { Popover, PopoverTrigger, PopoverContent } from '../../ui/popover'
import {
    Bold, Italic, Strikethrough, Underline as UnderlineIcon, Highlighter, Code,
    Heading1, Heading2, Heading3,
    List, ListOrdered, ListTodo,
    Quote, Code2, Trash2, Image as ImageIcon,
    Link as LinkIcon,
    Undo, Redo, Palette, Type, Smile, Eraser, PenTool, Lightbulb,
    AlignLeft, AlignCenter, AlignRight, AlignJustify, Indent as IndentIcon, Outdent as OutdentIcon,
    ArrowUpToLine, ArrowDownToLine, MoveVertical,
    Eye, EyeOff, Subscript, Superscript, Minus, Sigma, Sparkles,
    Sun, Moon, Settings, Blocks, ChevronDown, Database, Server, Key,
    Lock, Bot,
} from 'lucide-vue-next'

import { useSettingsStore } from '../../../stores/settings'
import { useThemeStore } from '../../../stores/theme'
import { uploadToS3 } from '../../../utils/storage'
import { notificationService } from '../../../services/notification-service'
import { isSelectionInsideTable } from '../extensions/table-v3/lib/table-cell-guards'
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
}>()

const { t } = useI18n()
const themeStore = useThemeStore()

const currentFontFamily = computed(() => {
    if (!props.editor) return ''
    return props.editor.getAttributes('textStyle').fontFamily || ''
})

const currentLineHeight = computed(() => {
    if (!props.editor) return ''
    return props.editor.getAttributes('paragraph').lineHeight ||
        props.editor.getAttributes('heading').lineHeight ||
        props.editor.getAttributes('listItem').lineHeight ||
        props.editor.getAttributes('taskItem').lineHeight ||
        ''
})

const isTableTextOnlyContext = computed(() => isSelectionInsideTable(props.editor))

const currentTextAlignment = computed(() => {
    if (!props.editor) return null
    return getEditorTextAlignment(props.editor)
})

const setTextColor = (value: string | null) => {
    applyEditorTextColor(props.editor, value)
}

const setBackgroundColor = (value: string | null) => {
    applyEditorBackgroundColor(props.editor, value)
}

const setTextAlignment = (value: TableTextAlignment) => {
    applyEditorTextAlignment(props.editor, value)
}

const setNodeBackgroundColor = (value: string | null) => {
    if (value) {
        (props.editor.chain().focus() as any).setNodeBackgroundColor(value).run()
    } else {
        (props.editor.chain().focus() as any).unsetNodeBackgroundColor().run()
    }
}

const openAiMenu = () => {
    if (props.editor && props.editor.view && props.editor.view.dom) {
        const event = new CustomEvent('open-ai-menu', { bubbles: true })
        props.editor.view.dom.dispatchEvent(event)
    }
}

const isFocusMode = ref(false)

function toggleFocusMode() {
    isFocusMode.value = !isFocusMode.value
    const editorEl = props.editor.view.dom.parentElement
    if (editorEl) {
        if (isFocusMode.value) {
            editorEl.classList.add('is-focus-mode')
        } else {
            editorEl.classList.remove('is-focus-mode')
        }
    }
}

const emit = defineEmits<{
    (e: 'open-settings'): void
}>()

const settingsStore = useSettingsStore()
const showImageModal = ref(false)
const imageUrl = ref('')
const imageInputRef = ref<HTMLInputElement | null>(null)
const isUploading = ref(false)

const showEmojiPicker = ref(false)
const showPresetMenu = ref(false)
const emojiTriggerRef = ref<HTMLElement | null>(null)

const toggleEmojiPicker = () => {
    showEmojiPicker.value = !showEmojiPicker.value
}

const showTableSelector = ref(false)
const tableTriggerRef = ref<HTMLElement | null>(null)

const clearFormatting = () => {
    props.editor.chain()
        .focus()
        .unsetAllMarks()
        .clearNodes()
        .unsetTextAlign()
        .unsetIndent()
        .run()
}

const addImage = () => {
    imageUrl.value = ''
    showImageModal.value = true
    nextTick(() => {
        imageInputRef.value?.focus()
    })
}

const handleImageSelect = async () => {
    if (host.runtime.hasNativeHost) {
        const result = await host.dialog.showOpenDialog()
        if (!result.canceled && result.filePaths.length > 0) {
            isUploading.value = true
            try {
                const filePath = result.filePaths[0]
                // Create a dummy File object for upload logic; uploadToS3 handles native-host paths.
                // But we need to construct something that resembles a file with path
                const ext = filePath.split('.').pop()?.toLowerCase() || 'png'
                let mimeType = 'image/png'
                if (['jpg', 'jpeg'].includes(ext)) mimeType = 'image/jpeg'
                else if (ext === 'gif') mimeType = 'image/gif'
                else if (ext === 'webp') mimeType = 'image/webp'

                const file = {
                    name: filePath.split('/').pop() || 'image.png',
                    type: mimeType,
                    path: filePath,
                    // Mock arrayBuffer for type safety if needed, but electronAPI path handles it
                    arrayBuffer: async () => new ArrayBuffer(0)
                } as unknown as File

                const url = await uploadToS3(file, settingsStore.s3Config)
                if (url) {
                    props.editor.chain().focus().setImage({ src: url }).run()
                    showImageModal.value = false
                }
            } catch (e: any) {
                notificationService.error(`${t('editor.uploadFailed')}${e instanceof Error ? e.message : String(e)}`)
            } finally {
                isUploading.value = false
            }
        }
    } else {
        // Browser fallback
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'image/*'
        input.onchange = async (e) => {
            const file = (e.target as HTMLInputElement).files?.[0]
            if (file) {
                isUploading.value = true
                try {
                    const url = await uploadToS3(file, settingsStore.s3Config)
                    if (url) {
                        props.editor.chain().focus().setImage({ src: url }).run()
                        showImageModal.value = false
                    }
                } catch (e: any) {
                    notificationService.error(`${t('editor.uploadFailed')}${e instanceof Error ? e.message : String(e)}`)
                } finally {
                    isUploading.value = false
                }
            }
        }
        input.click()
    }
}

const confirmAddImage = () => {
    if (isTableTextOnlyContext.value) {
        showImageModal.value = false
        return
    }

    if (imageUrl.value) {
        props.editor.chain().focus().setImage({ src: imageUrl.value }).run()
    }
    showImageModal.value = false
}

function insertPreset(value: string) {
    if (!props.editor) return
    if (isTableTextOnlyContext.value) {
        showPresetMenu.value = false
        return
    }

    if (value.startsWith('service:')) {
        const key = value.split(':')[1]
        const template = SERVICE_TEMPLATES[key]
        if (template) {
            props.editor.chain().focus().insertContent({
                type: 'serviceBlock',
                attrs: { data: template() }
            }).run()
        }
    } else if (value.startsWith('credential:')) {
        const key = value.split(':')[1]
        const template = CREDENTIAL_TEMPLATES[key]
        if (template) {
            props.editor.chain().focus().insertContent({
                type: 'credentialBlock',
                attrs: { data: template() }
            }).run()
        }
    } else if (value.startsWith('ai:')) {
        const key = value.split(':')[1]
        const template = AI_PROVIDER_TEMPLATES[key]
        if (template) {
            props.editor.chain().focus().insertContent({
                type: 'aiProviderBlock',
                attrs: { data: template() }
            }).run()
        }
    }

    showPresetMenu.value = false
}

const setFontFamily = (e: Event) => {
    const value = (e.target as HTMLSelectElement).value
    if (value) {
        props.editor.chain().focus().setFontFamily(value).run()
    }
}

const setFontSize = (e: Event) => {
    const value = (e.target as HTMLSelectElement).value
    if (value) {
        props.editor.chain().focus().setFontSize(value).run()
    }
}

const setLineHeight = (e: Event) => {
    const value = (e.target as HTMLSelectElement).value
    if (value) {
        props.editor.chain().focus().setLineHeight(value).run()
    }
}
</script>

<style scoped>
.toolbar {
    /* Define variables for table grid */
    --tt-gray-light-200: var(--app-surface-subtle);
    --tt-cell-border-color: var(--tt-gray-light-200);
    --tt-radius-xs: 2px;
    --tt-cell-bg-color: transparent;

    flex-wrap: wrap;
}

.spacer {
    flex: 1;
}

.toolbar-select {
    height: 28px;
    padding: 0 24px 0 8px;
    border: 1px solid transparent;
    background: transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 6px center;
    border-radius: 6px;
    color: var(--app-text-secondary);
    font-size: 13px;
    outline: none;
    cursor: pointer;
    transition: all 0.15s ease;
    appearance: none;
    -webkit-appearance: none;
}

.toolbar-select:hover {
    background-color: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.toolbar-select:focus {
    background-color: var(--app-surface);
    border-color: var(--app-border-strong);
}

.btn-vault {
    width: auto;
    padding: 0 8px;
    font-size: 13px;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 4px;
}

.vault-label {
    margin-left: 2px;
}

.btn-vault.is-active {
    color: var(--app-success);
    background-color: var(--app-success-soft);
}

.btn-vault-locked {
    color: var(--app-danger);
    background-color: var(--app-danger-soft);
}

/* Vault Modal Styles */
.vault-modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--app-overlay);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
}

.vault-modal {
    background: var(--app-surface);
    padding: 24px;
    border-radius: 8px;
    width: 420px;
    max-width: 90vw;
    box-shadow: var(--app-shadow-modal);
}

.btn-secondary {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--app-border);
    background: var(--app-surface);
    border-radius: 4px;
    color: var(--app-text-primary);
    cursor: pointer;
    font-size: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
}

.btn-secondary:hover {
    background: var(--app-surface-hover);
    border-color: var(--app-border-strong);
}

.btn-secondary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
}

.vault-modal h3 {
    margin: 0 0 12px 0;
    font-size: 18px;
}

.vault-desc {
    font-size: 14px;
    color: var(--app-text-secondary);
    margin-bottom: 16px;
}

.vault-input {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--app-border);
    border-radius: 4px;
    margin-bottom: 16px;
    box-sizing: border-box;
}

/* Preset Dropdown */
.preset-dropdown {
    padding: 6px;
    min-width: 180px;
}

.preset-group {
    padding: 2px 0;
}

.preset-group-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--app-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    padding: 6px 10px 4px;
}

.preset-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    background: transparent;
    border-radius: 6px;
    cursor: pointer;
    color: var(--app-text-secondary);
    font-size: 13px;
    text-align: left;
    transition: all 0.15s ease;
}

.preset-item:hover {
    background: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.preset-item span {
    flex: 1;
}

.preset-divider {
    height: 1px;
    background: var(--app-border-soft);
    margin: 4px 8px;
}

/* Color Picker */
.color-picker-wrapper {
    position: relative;
}

.emoji-picker-wrapper {
    position: relative;
}

.table-selector-wrapper {
    position: relative;
}

.table-selector-popup {
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 100;
    margin-top: 4px;
}

.color-picker-popup {
    position: absolute;
    top: 100%;
    left: 0;
    background: var(--app-surface-elevated);
    border: 1px solid var(--app-border);
    border-radius: 6px;
    box-shadow: var(--app-shadow-popover);
    padding: 6px;
    display: flex;
    flex-wrap: wrap;
    width: 120px;
    gap: 4px;
    z-index: 100;
    margin-top: 4px;
}

.color-item {
    width: 20px;
    height: 20px;
    border-radius: 3px;
    border: 1px solid var(--app-border-soft);
    cursor: pointer;
    padding: 0;
}

.color-reset {
    width: 20px;
    height: 20px;
    border-radius: 3px;
    border: 1px solid var(--app-border);
    background: var(--app-surface);
    display: flex;
    align-items: center;
    justify-content: center;
}
</style>
