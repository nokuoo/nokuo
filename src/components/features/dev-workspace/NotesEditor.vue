<template>
  <div class="notes-editor">
    <div class="notes-editor-head">
      <span class="notes-editor-title">{{ titleText }}</span>
      <div class="notes-editor-head-right">
        <span v-if="statusText" class="notes-editor-status" :class="`is-${status}`">{{ statusText }}</span>
      </div>
    </div>

    <div v-if="editable" class="notes-ai-bar">
      <span class="notes-ai-bar__label">
        <Sparkles :size="13" />
        {{ t('devWorkspace.notes.ai.label') }}
      </span>
      <div v-if="canUseAi" class="notes-ai-bar__actions">
        <button
          v-for="act in AI_ACTIONS"
          :key="act.id"
          type="button"
          class="notes-ai-chip"
          :class="{ 'is-active': aiBusy && aiPendingAction === act.id }"
          :disabled="aiBusy"
          @click="startAiTransform(act.id)"
        >
          <Loader2 v-if="aiBusy && aiPendingAction === act.id" :size="11" class="notes-ai-spin" />
          {{ t(act.labelKey) }}
        </button>
      </div>
      <div v-else class="notes-ai-bar__actions">
        <span class="notes-ai-setup-hint">{{ t('aiAssistant.sceneHints.notes') }}</span>
        <button type="button" class="notes-ai-chip is-setup" @click="openAiSettings">
          <Sparkles :size="11" />
          {{ t('aiAssistant.configureShortBtn') }}
        </button>
      </div>
    </div>

    <div v-if="aiDraftPreview" class="notes-ai-preview">
      <div class="notes-ai-preview__head">
        <div class="notes-ai-preview__title-wrap">
          <strong>{{ t('devWorkspace.notes.ai.previewTitle') }}</strong>
          <button type="button" class="notes-ai-compare-toggle" @click="showOriginalCompare = !showOriginalCompare">
            {{ showOriginalCompare ? t('devWorkspace.notes.ai.hideOriginal') : t('devWorkspace.notes.ai.showOriginal') }}
          </button>
        </div>
        <div class="notes-ai-preview__actions">
          <AppButton variant="ghost" size="sm" @click="aiDraftPreview = ''">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="secondary" size="sm" @click="applyAiDraft('append')">{{ t('devWorkspace.notes.ai.appendBtn') }}</AppButton>
          <AppButton variant="primary" size="sm" @click="applyAiDraft('replace')">{{ t('devWorkspace.notes.ai.replaceBtn') }}</AppButton>
        </div>
      </div>
      <div class="notes-ai-preview__panes" :class="{ 'is-compare': showOriginalCompare }">
        <div v-if="showOriginalCompare" class="notes-ai-preview__pane">
          <span class="notes-ai-preview__pane-label">{{ t('devWorkspace.notes.ai.originalLabel') }}</span>
          <pre class="notes-ai-preview__body is-muted">{{ aiMarkdownSource }}</pre>
        </div>
        <div class="notes-ai-preview__pane">
          <span v-if="showOriginalCompare" class="notes-ai-preview__pane-label">{{ t('devWorkspace.notes.ai.generatedLabel') }}</span>
          <pre class="notes-ai-preview__body">{{ aiDraftPreview }}</pre>
        </div>
      </div>
    </div>

    <TiptapEditor
      :key="`${docId}-${editorRevision}`"
      :model-value="renderedModelValue"
      :editable="editable"
      :vault-adapter="vaultAdapter"
      :placeholder="placeholderText"
      full-width
      class="notes-editor-content"
      @update:model-value="handleUpdate"
      @error="handleError"
    />

    <AiActionConfirmDialog
      v-model="aiConfirmOpen"
      :raw-payload="aiMarkdownSource"
      :title="t('devWorkspace.notes.ai.confirmTitle')"
      :is-team-context="effectiveTeamContext"
      :busy="aiBusy"
      :error="aiError"
      @confirm="executeAiTransform"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Loader2, Sparkles } from 'lucide-vue-next'
import { TiptapEditor } from '@nokuo/editor'
import '@nokuo/editor/style.css'
import AppButton from '@/components/ui/button/AppButton.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { createEditorVaultAdapter } from '@/services/editor-vault-adapter'
import { notificationService } from '@/services/notification-service'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import {
  extractMarkdownFromNotes,
  transformNotesWithAi,
  type NotesAiAction,
} from './notes-ai-assistant'

const props = withDefaults(defineProps<{
  modelValue: string
  /** 用于派生 Vault Block 的文档密钥，需在当前 vault manifest 中稳定存在 */
  docId: string
  editable?: boolean
  /** 条目标题，仅作为 AI 整理的上下文信息，不用作界面标题（界面标题固定为「说明」） */
  title?: string
  placeholder?: string
  /** 落库回调，接收最新的 Tiptap JSON */
  persist: (value: string) => Promise<void> | void
  debounceMs?: number
  isTeamContext?: boolean
}>(), {
  editable: true,
  title: '',
  placeholder: '',
  debounceMs: 700,
  isTeamContext: false,
})

const { t } = useI18n()
const vaultAdapter = createEditorVaultAdapter(() => props.docId, { ensureDocument: true })
const teamWorkspace = getActivePinia() ? useTeamWorkspaceStore() : null
const { canUseAi, openAiSettings, runAiOrConfirm } = useAiProviders()

const effectiveTeamContext = computed(() => props.isTeamContext || Boolean(teamWorkspace?.isTeamScopeActive))

const AI_ACTIONS: Array<{ id: NotesAiAction; labelKey: string }> = [
  { id: 'sop', labelKey: 'devWorkspace.notes.ai.actions.sop' },
  { id: 'handover', labelKey: 'devWorkspace.notes.ai.actions.handover' },
  { id: 'postmortem', labelKey: 'devWorkspace.notes.ai.actions.postmortem' },
  { id: 'translate', labelKey: 'devWorkspace.notes.ai.actions.translate' },
  { id: 'polish', labelKey: 'devWorkspace.notes.ai.actions.polish' },
]

const status = ref<'idle' | 'saving' | 'saved' | 'error'>('idle')
let pendingValue: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null
const localOverrideValue = ref<string | null>(null)
const editorRevision = ref(0)
const renderedModelValue = computed(() => localOverrideValue.value ?? props.modelValue)

const aiConfirmOpen = ref(false)
const aiPendingAction = ref<NotesAiAction>('sop')
const aiMarkdownSource = ref('')
const aiDraftPreview = ref('')
const showOriginalCompare = ref(false)
const aiBusy = ref(false)
const aiError = ref('')

function startAiTransform(action: NotesAiAction) {
  const source = extractMarkdownFromNotes(pendingValue ?? renderedModelValue.value)
  if (!source) {
    notificationService.info(t('devWorkspace.notes.ai.emptyNotesHint'))
    return
  }
  aiError.value = ''
  aiPendingAction.value = action
  aiMarkdownSource.value = source
  runAiOrConfirm(source, () => { aiConfirmOpen.value = true }, executeAiTransform)
}

async function executeAiTransform(payload: AiConfirmPayload) {
  aiError.value = ''
  aiBusy.value = true
  try {
    aiDraftPreview.value = await transformNotesWithAi({
      action: aiPendingAction.value,
      markdownSource: aiMarkdownSource.value,
      title: props.title,
      provider: payload.provider,
      apiKey: payload.apiKey,
      preparedRedaction: payload.redaction,
    })
    aiConfirmOpen.value = false
  } catch (err) {
    aiError.value = err instanceof Error ? err.message : String(err)
    if (!aiConfirmOpen.value) {
      notificationService.error(aiError.value)
    }
  } finally {
    aiBusy.value = false
  }
}

async function applyAiDraft(mode: 'replace' | 'append') {
  const generated = aiDraftPreview.value.trim()
  if (!generated) return
  const existing = extractMarkdownFromNotes(pendingValue ?? renderedModelValue.value)
  const nextText = mode === 'append' && existing ? `${existing}\n\n---\n\n${generated}` : generated
  aiDraftPreview.value = ''
  localOverrideValue.value = nextText
  editorRevision.value += 1
  pendingValue = nextText
  await flush()
}

const titleText = computed(() => t('devWorkspace.notes.title'))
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
    await props.persist(value)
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
  localOverrideValue.value = null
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
  /* 用 flex 列布局：只有编辑器 flex:1 撑满剩余高度。
     之前在抽屉里用 grid-template-rows: auto 1fr，AI 工具条插入为第 2 个子项后
     抢占了 1fr 行，导致工具条被拉成整块空白高框。 */
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  min-height: 0;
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
  flex: 1 1 auto;
  min-height: 140px;
  overflow: hidden;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface-subtle) 32%, var(--app-surface));
}

/* TiptapEditor 默认是整页文档布局：内容居中限宽、两侧大 padding、底部 100px 空白，
   放在说明抽屉里会让正文异常右移并留大片空白。这里改为铺满宽度、左对齐，
   内边距收敛到内容区本身；工具栏保持贴合容器上沿（其自身已有 padding）。 */
.notes-editor-content :deep(.editor-content) {
  box-sizing: border-box;
  width: auto;
  max-width: none;
  margin: 0;
  padding: var(--app-space-3) var(--app-space-3) var(--app-space-5);
  min-height: 0;
}

.notes-editor-content :deep(.ProseMirror) {
  min-height: 0;
}

.notes-ai-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
}

.notes-ai-bar__label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--app-accent);
}

.notes-ai-bar__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.notes-ai-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: 11px;
  cursor: pointer;
}

.notes-ai-chip:hover:not(:disabled),
.notes-ai-chip.is-active {
  border-color: var(--app-accent);
  color: var(--app-accent);
}

.notes-ai-chip.is-setup {
  border-color: color-mix(in srgb, var(--app-accent) 40%, var(--app-border));
  color: var(--app-accent);
  font-weight: 600;
}

.notes-ai-setup-hint {
  font-size: 11px;
  color: var(--app-text-muted);
}

.notes-ai-spin {
  animation: notes-ai-spin 1s linear infinite;
}

@keyframes notes-ai-spin {
  to {
    transform: rotate(360deg);
  }
}

.notes-ai-preview {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--app-accent) 45%, var(--app-border));
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.notes-ai-preview__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
}

.notes-ai-preview__title-wrap {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.notes-ai-compare-toggle {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--app-accent);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.notes-ai-preview__actions {
  display: inline-flex;
  gap: 6px;
}

.notes-ai-preview__panes {
  display: grid;
  gap: 8px;
}

.notes-ai-preview__panes.is-compare {
  grid-template-columns: 1fr 1fr;
}

.notes-ai-preview__pane {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.notes-ai-preview__pane-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
}

.notes-ai-preview__body {
  margin: 0;
  max-height: 220px;
  overflow: auto;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  font-family: var(--app-font-mono);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.notes-ai-preview__body.is-muted {
  opacity: 0.8;
}

@media (max-width: 680px) {
  .notes-ai-preview__panes.is-compare {
    grid-template-columns: 1fr;
  }
}
</style>
