<template>
    <node-view-wrapper class="secret-block-wrapper" :style="{ width: currentWidth || blockWidth }">
        <!-- Main Block Container -->
        <div class="secret-block" :class="{
            'is-locked': !isRevealed,
            'is-revealed': isRevealed,
            'has-error': decryptionError
        }">

            <!-- Locked State (Click to Reveal) -->
            <div v-if="!isRevealed" class="locked-content" @click="handleLockedClick"
                :title="$t('editor.secret.clickToUnlock')">
                <Lock class="lock-icon" :size="14" />
                <span class="blurred-placeholder">{{ $t('editor.secret.hiddenContent') }}</span>
                <span v-if="decryptionError" class="error-badge" :title="decryptionErrorMessage">{{
                    decryptionErrorMessage || $t('editor.secret.decryptionFailed') }}</span>
            </div>

            <!-- Revealed State -->
            <div v-else class="revealed-content">
                <editor-content :editor="editor" class="secret-editor" />
                <editor-bubble-menu v-if="editor" :editor="editor" />

                <!-- Hover Actions -->
                <div class="actions">
                    <button class="action-btn" @click="copyContent" :title="$t('editor.secret.copy')">
                        <Copy :size="14" />
                    </button>
                    <button class="action-btn" @click="hideContent" :title="$t('editor.secret.hide')">
                        <EyeOff :size="14" />
                    </button>
                </div>
            </div>

        </div>

        <!-- Resize Handle -->
        <div v-if="isRevealed" class="resize-handle" @mousedown.stop="startResize"></div>

        <!-- Password Prompt -->
        <PasswordPrompt :visible="showVerifyModal" :title="$t('editor.secret.authTitle')" mode="input"
            :hint="$t('editor.secret.authHint')" :error-message="verifyError" @confirm="onVerifyPassword"
            @cancel="showVerifyModal = false" />

    </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import { cryptoService } from '@/utils/crypto'
import { useVaultStore } from '@/stores/vault'
import PasswordPrompt from '@/components/features/settings/PasswordPrompt.vue'
import { Lock, Copy, Eye, EyeOff } from 'lucide-vue-next'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { TableV3 } from '@/components/editor/extensions/table-v3/table-v3'
import { TableRow } from '@tiptap/extension-table-row'
import { TableHeaderV3 } from '@/components/editor/extensions/table-v3/extensions/table-header-v3'
import { TableCellV3 } from '@/components/editor/extensions/table-v3/extensions/table-cell-v3'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import { SlashCommand } from '@/extensions/SlashCommand'
import EditorBubbleMenu from '../ui/EditorBubbleMenu.vue'
import Underline from '@tiptap/extension-underline'
import { TextStyleKit } from '@tiptap/extension-text-style'
import '@/components/editor/extensions/table-v3/table-v3.scss'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const props = defineProps(nodeViewProps)

const vaultStore = useVaultStore()

// State
const decryptionError = ref(false)
const decryptionErrorMessage = ref('')
const isRevealed = ref(false)

// Modal State
const showVerifyModal = ref(false)
const verifyError = ref('')
const pendingAction = ref<'reveal' | null>(null)

// Nested Editor — 复用主编辑器的 TableV3 / TableHeaderV3 / TableCellV3 以保持一致性
const editor = useEditor({
    extensions: [
        StarterKit,
        TableV3.configure({
            resizable: false,
        }),
        TableRow,
        TableHeaderV3,
        TableCellV3,
        TaskList,
        TaskItem.configure({ nested: true }),
        Link.configure({ openOnClick: false, autolink: true }),
        Image.configure({ inline: true, allowBase64: true }),
        SlashCommand,
        Underline,
        TextStyleKit
    ],
    content: '',
    editable: true,
    onUpdate: () => {
        handleContentChange()
    }
})

// Computed
const hasData = computed(() => {
    return !!props.node.attrs.ciphertext && !!props.node.attrs.nonce
})

const blockWidth = computed(() => {
    return props.node.attrs.width || undefined
})

// Resize Logic
const resizing = ref(false)
const startX = ref(0)
const startWidth = ref(0)
const currentWidth = ref<string | undefined>(undefined)

function startResize(e: MouseEvent) {
    resizing.value = true
    startX.value = e.clientX
    // Get current width from element or props
    const el = (e.target as HTMLElement).closest('.secret-block-wrapper') as HTMLElement
    if (el) {
        startWidth.value = el.offsetWidth
    }

    document.addEventListener('mousemove', handleResizeMove)
    document.addEventListener('mouseup', stopResize)
    e.preventDefault() // Prevent text selection
}

function cleanupResizeListeners() {
    document.removeEventListener('mousemove', handleResizeMove)
    document.removeEventListener('mouseup', stopResize)
}

function handleResizeMove(e: MouseEvent) {
    if (!resizing.value) return
    const diff = e.clientX - startX.value
    const newWidth = Math.max(100, startWidth.value + diff) // Min width 100px
    currentWidth.value = `${newWidth}px`
}

function stopResize() {
    if (!resizing.value) return
    resizing.value = false
    cleanupResizeListeners()

    if (currentWidth.value) {
        props.updateAttributes({ width: currentWidth.value })
        currentWidth.value = undefined
    }
}

// Lifecycle
onMounted(() => {
    // Ensure ID exists
    if (!props.node.attrs.id) {
        props.updateAttributes({ id: crypto.randomUUID() })
    }

    // Auto-reveal if empty and unlocked (newly created block)
    if (!hasData.value && vaultStore.state.isUnlocked) {
        isRevealed.value = true
    }
})

onUnmounted(() => {
    if (saveTimer) clearTimeout(saveTimer)
    cleanupResizeListeners()
    editor.value?.destroy()
})

// Watchers
watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked) {
        lockBlock()
    }
})

// Methods
function lockBlock() {
    isRevealed.value = false // Set flag first to prevent auto-save overwriting data
    editor.value?.commands.setContent('')
    decryptionError.value = false
    decryptionErrorMessage.value = ''
}

function handleLockedClick() {
    if (!vaultStore.state.isUnlocked) {
        alert(t('editor.secret.unlockFirst'))
        return
    }

    // Check if session is already verified
    if (vaultStore.isSessionActive(5)) {
        tryDecrypt()
        return
    }

    // Ask for password to verify
    requestReveal()
}

function requestReveal() {
    pendingAction.value = 'reveal'
    showVerifyModal.value = true
    verifyError.value = ''
}

async function onVerifyPassword(password: string) {
    const isValid = await vaultStore.verifyPassword(password)
    if (isValid) {
        if (pendingAction.value === 'reveal') {
            await tryDecrypt()
        }
        showVerifyModal.value = false
        verifyError.value = ''
        pendingAction.value = null
    } else {
        verifyError.value = t('editor.secret.passwordError')
    }
}

async function tryDecrypt() {
    if (!vaultStore.state.isUnlocked) return

    // Check for ID integrity
    if (hasData.value && !props.node.attrs.id) {
        decryptionError.value = true
        decryptionErrorMessage.value = t('editor.secret.integrityError')
        return
    }

    // If no ID (empty new block), generate one now
    if (!props.node.attrs.id) {
        props.updateAttributes({ id: crypto.randomUUID() })
        if (!hasData.value) {
            editor.value?.commands.setContent('')
            isRevealed.value = true
            decryptionError.value = false
            decryptionErrorMessage.value = ''
            return
        }
    }

    const blockId = props.node.attrs.id
    // Resolve docId: prefer attribute, fallback to current context
    const docId = props.node.attrs.docId || vaultStore.state.currentDocId

    try {
        const key = await vaultStore.getBlockKey(blockId, docId)

        if (hasData.value) {
            const decrypted = await cryptoService.decrypt({
                ciphertext: props.node.attrs.ciphertext,
                nonce: props.node.attrs.nonce
            }, key)

            // Try parsing JSON for rich text
            try {
                const json = JSON.parse(decrypted)
                editor.value?.commands.setContent(json)
            } catch {
                // Fallback for legacy plain text
                editor.value?.commands.setContent(decrypted)
            }
        } else {
            editor.value?.commands.setContent('')
        }

        isRevealed.value = true
        decryptionError.value = false
        decryptionErrorMessage.value = ''
    } catch (e: any) {
        console.error('Decryption failed', e)
        decryptionError.value = true
        decryptionErrorMessage.value = e.message || t('secret.decryptionFailed')
        isRevealed.value = false
    }
}

function hideContent() {
    lockBlock()
}

function copyContent() {
    // Copy plain text representation
    const text = editor.value?.getText()
    if (text) {
        navigator.clipboard.writeText(text)
    }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined

function handleContentChange() {
    if (!vaultStore.state.isUnlocked) return
    if (!isRevealed.value) return // Don't save if block is locked/locking

    if (saveTimer) clearTimeout(saveTimer)

    // Debounce save
    saveTimer = setTimeout(async () => {
        try {
            // Critical: Ensure we have a stable ID before encrypting
            let blockId = props.node.attrs.id
            let idGenerated = false

            if (!blockId) {
                blockId = crypto.randomUUID()
                idGenerated = true
            }

            const docId = props.node.attrs.docId || vaultStore.state.currentDocId
            if (!docId) return

            const key = await vaultStore.getBlockKey(blockId, docId)

            // Serialize to JSON for rich text support
            const content = JSON.stringify(editor.value?.getJSON())
            const encrypted = await cryptoService.encrypt(content, key)

            const attrsToUpdate: any = {
                ciphertext: encrypted.ciphertext,
                nonce: encrypted.nonce,
                docId: docId
            }

            if (idGenerated) {
                attrsToUpdate.id = blockId
            }

            props.updateAttributes(attrsToUpdate)
        } catch (e) {
            console.error('Encryption failed', e)
        }
    }, 500)
}
</script>

<style scoped>
.secret-block-wrapper {
    margin: 0 4px;
    /* Inline margins */
    display: inline-flex;
    vertical-align: middle;
    max-width: 100%;
    position: relative;
}

.secret-block-wrapper:hover .resize-handle {
    opacity: 1;
}

.resize-handle {
    position: absolute;
    right: 0;
    top: 0;
    bottom: 0;
    width: 12px;
    cursor: col-resize;
    z-index: 20;
    opacity: 0;
    transition: all 0.2s;
    display: flex;
    align-items: center;
    justify-content: center;
}

.resize-handle::after {
    content: "";
    width: 4px;
    height: 24px;
    background-color: var(--app-border-strong);
    border-radius: 2px;
    display: block;
}

.secret-block-wrapper:hover .resize-handle,
.resize-handle:hover {
    opacity: 1;
}

.resize-handle:hover::after {
    background-color: var(--app-accent);
}

.secret-block {
    border-radius: 4px;
    transition: all 0.2s ease;
    width: 100%;
    /* Changed from fit-content to allow wrapper to control width */
    max-width: 100%;
    display: inline-flex;
    /* Ensure inner content is inline-friendly */
    vertical-align: middle;
    position: relative;
}

/* Locked State Style */
.locked-content {
    display: inline-flex;
    /* Inline flex for icon + text */
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    /* Compact padding for inline */
    cursor: pointer;
    user-select: none;
    background: var(--app-surface-subtle);
    border-radius: 4px;
    color: var(--app-text-primary);
    font-size: 14px;
    transition: background 0.2s;
    border: 1px solid transparent;
    line-height: 1.2;
}

.locked-content:hover {
    background: var(--app-surface-hover);
}

.lock-icon {
    color: var(--app-text-muted);
}

.blurred-placeholder {
    filter: blur(5px);
    user-select: none;
    opacity: 0.6;
    white-space: nowrap;
    display: inline-block;
    color: var(--app-text-primary);
    transform: translateY(1px);
    pointer-events: none;
}

/* Revealed State Style */
.secret-block.is-revealed {
    width: auto;
    min-width: 200px;
    /* Min width for editing */
    background: var(--app-surface);
    border: 1px solid var(--app-border-soft);
}

.revealed-content {
    position: relative;
    padding: 6px 36px 6px 12px;
    /* Right padding for icons */
    display: flex;
    align-items: center;
}

.secret-editor {
    width: 100%;
    min-width: 150px;
    border: none;
    background: transparent;
    outline: none;
    font-family: inherit;
    font-size: 14px;
    line-height: 1.5;
    color: var(--app-text-primary);
    padding: 0;
    margin: 0;
    display: block;
}

.secret-editor :deep(.ProseMirror) {
    outline: none;
    min-height: 1.5em;
}

.secret-editor :deep(.ProseMirror p) {
    margin: 0;
}

/* Table Styles inside Secret Block — 使用 table-v3.scss 的同一套 token */
.secret-editor :deep(table) {
    border-collapse: collapse;
    margin: 0;
    overflow: hidden;
    table-layout: fixed;
    width: 100%;
    border: 1px solid var(--tt-table-border-color, var(--app-border-soft));
    box-shadow: 0 0 0 1px var(--tt-table-border-color, var(--app-border-soft)) inset;
    background: var(--app-surface);
}

.secret-editor :deep(td),
.secret-editor :deep(th) {
    border: 1px solid var(--tt-table-border-color, var(--app-border-soft));
    box-sizing: border-box;
    min-width: 1em;
    padding: var(--tt-table-cell-padding-y, 3px) var(--tt-table-cell-padding-x, 5px);
    position: relative;
    vertical-align: top;
    font-size: 14px;
    line-height: 20px;
    color: var(--app-text-primary);
}

.secret-editor :deep(th) {
    background-color: var(--tt-table-header-bg-color, var(--app-surface-muted));
    font-weight: 600;
    color: var(--app-text-secondary);
}

/* Actions (Copy/Hide) */
.actions {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    right: 4px;
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.2s;
    background: transparent;
    /* Transparent for inline look */
    border-radius: 4px;
    padding: 0;
    box-shadow: none;
    /* No shadow for inline */
}

.revealed-content:hover .actions {
    opacity: 1;
}

.action-btn {
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 4px;
    border-radius: 3px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--app-text-muted);
    transition: all 0.2s;
}

.action-btn:hover {
    background: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.error-badge {
    background: var(--app-danger-soft);
    color: var(--app-danger);
    font-size: 12px;
    padding: 1px 4px;
    border-radius: 3px;
    margin-left: 4px;
}
</style>
