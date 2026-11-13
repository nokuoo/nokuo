<template>
  <div class="notes-editor">
    <div class="notes-editor-head">
      <span class="notes-editor-title">{{ title }}</span>
      <span v-if="statusText" class="notes-editor-status" :class="`is-${status}`">{{ statusText }}</span>
    </div>
    <TiptapEditor
      :model-value="modelValue"
      :editable="editable"
      :vault-adapter="vaultAdapter"
      :placeholder="placeholder"
      class="notes-editor-content"
      @update:model-value="handleUpdate"
      @error="handleError"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { TiptapEditor } from '@nokuo/editor'
import '@nokuo/editor/style.css'
import { createEditorVaultAdapter } from '@/services/editor-vault-adapter'

const props = withDefaults(defineProps<{
  modelValue: string
  /** 用于派生 Vault Block 的文档密钥，需在当前 vault manifest 中稳定存在 */
  docId: string
  editable?: boolean
  title?: string
  placeholder?: string
  /** 落库回调，接收最新的 Tiptap JSON */
  onPersist: (value: string) => Promise<void> | void
  debounceMs?: number
}>(), {
  editable: true,
  title: '',
  placeholder: '',
  debounceMs: 700,
})

const { t } = useI18n()
const vaultAdapter = createEditorVaultAdapter(() => props.docId, { ensureDocument: true })

const status = ref<'idle' | 'saving' | 'saved' | 'error'>('idle')
let pendingValue: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null

const titleText = computed(() => props.title || t('devWorkspace.notes.title'))
const placeholderText = computed(() => props.placeholder || t('devWorkspace.notes.placeholder'))
const statusText = computed(() => {
  if (status.value === 'saving') return t('devWorkspace.notes.saving')
  if (status.value === 'saved') return t('devWorkspace.notes.saved')
  if (status.value === 'error') return t('devWorkspace.notes.saveFailed')
  return ''
})

function handlerUpdateStatus(next: 'saving' | 'saved' | 'error') {
  status.value = next
}

function scheduleFlush() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { void flush() }, props.debounceMs)
}

async function flush() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (pendingValue === null) return
  const value = pendingValue
  pendingValue = null
  handlerUpdateStatus('saving')
  try {
    await props.onPersist(value)
    handlerUpdateStatus('saved')
  } catch {
    handlerUpdateStatus('error')
  }
}

function handleUpdate(value: string) {
  pendingValue = value
  scheduleFlush()
}

function handleError() {
  status.value = 'error'
}

watch(() => props.modelValue, (next) => {
  // 外部切换条目时丢弃未落库的残留内容
  if (pendingValue !== null && next !== pendingValue) {
    pendingValue = null
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }
})

onBeforeUnmount(() => { void flush() })
</script>

<style scoped>
.notes-editor {
  display: grid;
  gap: var(--app-space-2);
}

.notes-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}

.notes-editor-title {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 650;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.notes-editor-status {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 500;
}

.notes-editor-status.is-error {
  color: var(--app-danger);
}

.notes-editor-content {
  min-height: 140px;
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface-subtle) 32%, var(--app-surface));
}
</style>
