<template>
  <section class="editor-ai-panel">
    <div v-if="!canUseAi" class="editor-ai-setup">
      <div class="editor-ai-setup__copy">
        <Sparkles :size="15" class="editor-ai-setup__icon" />
        <div>
          <strong>{{ t('devWorkspace.editorAi.title') }}</strong>
          <p>{{ t('devWorkspace.editorAi.setupDesc') }}</p>
        </div>
      </div>
      <AppButton variant="primary" size="sm" @click="openAiSettings">
        <Sparkles :size="13" />
        {{ t('aiAssistant.configureShortBtn') }}
      </AppButton>
    </div>

    <template v-else>
      <div class="editor-ai-head">
        <div class="editor-ai-tabs">
          <button
            type="button"
            class="editor-ai-tab"
            :class="{ active: mode === 'patch' }"
            @click="mode = 'patch'"
          >
            <ClipboardPaste :size="12" />
            {{ isEditMode ? t('devWorkspace.editorAi.tabPatchEdit') : t('devWorkspace.editorAi.tabPatchAdd') }}
          </button>
          <button
            type="button"
            class="editor-ai-tab"
            :class="{ active: mode === 'optimize' }"
            @click="mode = 'optimize'"
          >
            <Tags :size="12" />
            {{ t('devWorkspace.editorAi.tabOptimize') }}
          </button>
        </div>
        <span class="editor-ai-safe-badge">{{ t('devWorkspace.editorAi.safeBadge') }}</span>
      </div>

      <!-- 模式 1：粘贴片段增量填表 / 更新 -->
      <div v-if="mode === 'patch'" class="editor-ai-body">
        <textarea
          v-model="patchInput"
          rows="3"
          class="editor-ai-textarea"
          :placeholder="isEditMode ? t('devWorkspace.editorAi.patchPlaceholderEdit') : t('devWorkspace.editorAi.patchPlaceholderAdd')"
        />
        <div class="editor-ai-actions">
          <AppButton
            variant="primary"
            size="sm"
            :disabled="!patchInput.trim() || busy"
            @click="openPatchConfirm"
          >
            <Loader2 v-if="busy && activeConfirmAction === 'patch'" :size="13" class="editor-ai-spin" />
            <Sparkles v-else :size="13" />
            {{ busy && activeConfirmAction === 'patch' ? t('devWorkspace.pasteDrawer.ai.parsing') : t('devWorkspace.editorAi.extractPatchBtn') }}
          </AppButton>
        </div>

        <div v-if="patchEntries.length > 0" class="editor-ai-preview">
          <div class="editor-ai-preview__head">
            <strong>{{ t('devWorkspace.editorAi.patchDiffTitle', { count: effectivePatchCount }) }}</strong>
            <label class="editor-ai-inline-check">
              <input v-model="onlyFillEmpty" type="checkbox" />
              <span>{{ t('devWorkspace.editorAi.onlyFillEmpty') }}</span>
            </label>
          </div>
          <ul class="editor-ai-diff-list">
            <li
              v-for="entry in patchEntries"
              :key="entry.key"
              class="editor-ai-diff-item"
              :class="{ 'is-skipped': onlyFillEmpty && !entry.isEmptyInCurrent }"
            >
              <span class="editor-ai-diff-key">{{ entry.label }}</span>
              <span class="editor-ai-diff-values">
                <span class="is-old">{{ formatDiffValue(entry.currentValue, entry.isSensitive) }}</span>
                <span class="is-arrow">→</span>
                <span class="is-new">{{ formatDiffValue(entry.nextValue, entry.isSensitive) }}</span>
              </span>
            </li>
          </ul>
          <div class="editor-ai-actions">
            <AppButton
              variant="primary"
              size="sm"
              :disabled="effectivePatchCount === 0"
              @click="commitPatchToForm"
            >
              <Check :size="13" />
              {{ t('devWorkspace.editorAi.applyPatchBtn') }}
            </AppButton>
          </div>
        </div>
        <p v-else-if="patchEvaluated" class="editor-ai-empty-msg">
          {{ t('devWorkspace.editorAi.patchNoDiff') }}
        </p>
      </div>

      <!-- 模式 2：规范命名、环境与标签优化（严格剥离密码/Key） -->
      <div v-else class="editor-ai-body">
        <p class="editor-ai-optimize-hint">{{ t('devWorkspace.editorAi.optimizeHint') }}</p>
        <div class="editor-ai-actions">
          <AppButton
            variant="primary"
            size="sm"
            :disabled="busy"
            @click="openOptimizeConfirm"
          >
            <Loader2 v-if="busy && activeConfirmAction === 'optimize'" :size="13" class="editor-ai-spin" />
            <Sparkles v-else :size="13" />
            {{ busy && activeConfirmAction === 'optimize' ? t('devWorkspace.editorAi.optimizing') : t('devWorkspace.editorAi.optimizeBtn') }}
          </AppButton>
        </div>

        <div v-if="optimizeResult" class="editor-ai-preview">
          <div class="editor-ai-opt-rows">
            <label v-if="optimizeResult.suggestedName" class="editor-ai-opt-row">
              <input v-model="applyOptName" type="checkbox" />
              <span class="editor-ai-opt-key">{{ t('devWorkspace.editorAi.optNameLabel') }}</span>
              <span class="editor-ai-opt-val">{{ optimizeResult.suggestedName }}</span>
            </label>
            <label v-if="optimizeResult.environment" class="editor-ai-opt-row">
              <input v-model="applyOptEnv" type="checkbox" />
              <span class="editor-ai-opt-key">{{ t('devWorkspace.editorAi.optEnvLabel') }}</span>
              <span class="editor-ai-opt-val">{{ optimizeResult.environment }}</span>
            </label>
            <label v-if="optimizeResult.tags && optimizeResult.tags.length > 0" class="editor-ai-opt-row">
              <input v-model="applyOptTags" type="checkbox" />
              <span class="editor-ai-opt-key">{{ t('devWorkspace.editorAi.optTagsLabel') }}</span>
              <span class="editor-ai-opt-val">{{ optimizeResult.tags.join(', ') }}</span>
            </label>
            <label v-if="optimizeResult.noteSuggestion" class="editor-ai-opt-row">
              <input v-model="applyOptNote" type="checkbox" />
              <span class="editor-ai-opt-key">{{ t('devWorkspace.editorAi.optNoteLabel') }}</span>
              <span class="editor-ai-opt-val">{{ optimizeResult.noteSuggestion }}</span>
            </label>
          </div>
          <div v-if="optimizeResult.missingHints && optimizeResult.missingHints.length > 0" class="editor-ai-hints">
            <span v-for="(hint, idx) in optimizeResult.missingHints" :key="idx" class="editor-ai-hint-pill">
              {{ hint }}
            </span>
          </div>
          <div class="editor-ai-actions">
            <AppButton variant="primary" size="sm" @click="commitOptimizeToForm">
              <Check :size="13" />
              {{ t('devWorkspace.editorAi.applyOptimizeBtn') }}
            </AppButton>
          </div>
        </div>
      </div>
    </template>

    <AiActionConfirmDialog
      v-model="confirmOpen"
      :raw-payload="confirmRawPayload"
      :title="activeConfirmAction === 'patch' ? t('devWorkspace.editorAi.confirmPatchTitle') : t('devWorkspace.editorAi.confirmOptimizeTitle')"
      :is-team-context="isTeamContext"
      :busy="busy"
      :error="aiError"
      @confirm="handleConfirm"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ClipboardPaste, Loader2, Sparkles, Tags } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { notificationService } from '@/services/notification-service'
import type { ConfigType } from '@/stores/devWorkspace'
import { buildConfigDraftFromParsedPaste } from './paste-recognition'
import { parsePasteWithAi } from './paste-recognition/ai-parser'
import {
  applyFormPatchEntries,
  buildSanitizedEditorMetadata,
  computeFormPatchEntries,
  inferCurrentEditorType,
  normalizeEnvironmentSuggestion,
  optimizeEditorMetadataWithAi,
  type EditorMetadataSuggestion,
  type FormPatchEntry,
} from './editor-ai-assistant'

const props = defineProps<{
  formData: Record<string, any>
  isEditMode: boolean
  isTeamContext?: boolean
}>()

const emit = defineEmits<{
  (e: 'applyPatch', patch: Record<string, unknown>, suggestedType?: ConfigType): void
}>()

const { t } = useI18n()
const { canUseAi, openAiSettings, runAiOrConfirm } = useAiProviders()

const mode = ref<'patch' | 'optimize'>('patch')
const patchInput = ref('')
const patchEntries = ref<FormPatchEntry[]>([])
const patchSuggestedType = ref<ConfigType | undefined>(undefined)
const patchEvaluated = ref(false)
const onlyFillEmpty = ref(false)

const optimizeResult = ref<EditorMetadataSuggestion | null>(null)
const applyOptName = ref(true)
const applyOptEnv = ref(true)
const applyOptTags = ref(true)
const applyOptNote = ref(true)

const confirmOpen = ref(false)
const confirmRawPayload = ref('')
const activeConfirmAction = ref<'patch' | 'optimize'>('patch')
const busy = ref(false)
const aiError = ref('')

const effectivePatchCount = computed(() =>
  patchEntries.value.filter((entry) => !(onlyFillEmpty.value && !entry.isEmptyInCurrent)).length,
)

function formatDiffValue(val: unknown, isSensitive: boolean): string {
  if (val === undefined || val === null || String(val).trim() === '') {
    return t('devWorkspace.editorAi.emptyValue')
  }
  if (isSensitive) {
    const raw = String(val)
    return raw.length > 6 ? `${raw.slice(0, 2)}••••${raw.slice(-2)}` : '••••••'
  }
  if (Array.isArray(val)) return val.join(', ')
  return String(val)
}

function openPatchConfirm() {
  if (!patchInput.value.trim()) return
  aiError.value = ''
  activeConfirmAction.value = 'patch'
  confirmRawPayload.value = patchInput.value
  runAiOrConfirm(confirmRawPayload.value, () => { confirmOpen.value = true }, handleConfirm)
}

function openOptimizeConfirm() {
  aiError.value = ''
  activeConfirmAction.value = 'optimize'
  confirmRawPayload.value = buildSanitizedEditorMetadata(props.formData)
  runAiOrConfirm(confirmRawPayload.value, () => { confirmOpen.value = true }, handleConfirm)
}

async function handleConfirm(payload: AiConfirmPayload) {
  busy.value = true
  aiError.value = ''
  try {
    if (activeConfirmAction.value === 'patch') {
      const currentType = inferCurrentEditorType(props.formData)
      const parsed = await parsePasteWithAi({
        rawText: patchInput.value,
        provider: payload.provider,
        apiKey: payload.apiKey,
        hintType: currentType,
        redact: payload.redaction.applied,
        redactInfrastructure: payload.redaction.summary.infrastructure > 0,
        preparedRedaction: payload.redaction,
      })

      const primary = parsed.items[0]
      const targetType = currentType || primary.suggestedType
      const draft = buildConfigDraftFromParsedPaste(primary, targetType)
      patchSuggestedType.value = currentType ? undefined : targetType
      patchEntries.value = computeFormPatchEntries(props.formData, draft, {
        preserveType: props.isEditMode || Boolean(currentType),
      })
      patchEvaluated.value = true
      confirmOpen.value = false
    } else {
      const suggestion = await optimizeEditorMetadataWithAi({
        formData: props.formData,
        provider: payload.provider,
        apiKey: payload.apiKey,
        redactSecrets: payload.redaction.applied,
        redactInfrastructure: payload.redaction.summary.infrastructure > 0,
        rawJsonPayload: confirmRawPayload.value,
      })
      optimizeResult.value = suggestion
      applyOptName.value = Boolean(suggestion.suggestedName)
      applyOptEnv.value = Boolean(suggestion.environment)
      applyOptTags.value = Boolean(suggestion.tags && suggestion.tags.length > 0)
      applyOptNote.value = Boolean(suggestion.noteSuggestion && !String(props.formData.note || '').trim())
      confirmOpen.value = false
    }
  } catch (err) {
    aiError.value = err instanceof Error ? err.message : String(err)
    if (!confirmOpen.value) {
      notificationService.error(aiError.value)
    }
  } finally {
    busy.value = false
  }
}

function commitPatchToForm() {
  const merged = applyFormPatchEntries(props.formData, patchEntries.value, onlyFillEmpty.value)
  const diffPatch: Record<string, unknown> = {}
  for (const entry of patchEntries.value) {
    if (onlyFillEmpty.value && !entry.isEmptyInCurrent) continue
    diffPatch[entry.key] = merged[entry.key]
  }
  emit('applyPatch', diffPatch, patchSuggestedType.value)
  patchEntries.value = []
  patchEvaluated.value = false
  patchInput.value = ''
}

function commitOptimizeToForm() {
  if (!optimizeResult.value) return
  const patch: Record<string, unknown> = {}
  if (applyOptName.value && optimizeResult.value.suggestedName) {
    patch.name = optimizeResult.value.suggestedName
  }
  if (applyOptEnv.value) {
    const env = normalizeEnvironmentSuggestion(optimizeResult.value.environment)
    if (env) patch.environment = env
  }
  if (applyOptTags.value && optimizeResult.value.tags?.length) {
    patch.tags = [...optimizeResult.value.tags]
  }
  if (applyOptNote.value && optimizeResult.value.noteSuggestion) {
    patch.note = optimizeResult.value.noteSuggestion
  }
  emit('applyPatch', patch)
}
</script>

<style scoped>
.editor-ai-panel {
  display: grid;
  gap: 10px;
  padding: 12px;
  border-radius: var(--app-radius-md);
  border: 1px solid color-mix(in srgb, var(--app-accent) 28%, var(--app-border));
  background: color-mix(in srgb, var(--app-accent-soft) 28%, var(--app-surface));
}

.editor-ai-setup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.editor-ai-setup__copy {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.editor-ai-setup__icon {
  color: var(--app-accent);
  flex-shrink: 0;
  margin-top: 2px;
}

.editor-ai-setup__copy strong {
  font-size: var(--app-font-sm);
  color: var(--app-text-primary);
}

.editor-ai-setup__copy p {
  margin: 2px 0 0;
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
}

.editor-ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.editor-ai-tabs {
  display: inline-flex;
  gap: 6px;
}

.editor-ai-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.editor-ai-tab.active {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.editor-ai-safe-badge {
  font-size: 11px;
  color: var(--app-text-muted);
}

.editor-ai-body {
  display: grid;
  gap: 8px;
}

.editor-ai-textarea {
  width: 100%;
  min-height: 66px;
  resize: vertical;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-xs);
  line-height: 1.5;
  box-sizing: border-box;
}

.editor-ai-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.editor-ai-preview {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
}

.editor-ai-preview__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: var(--app-font-xs);
}

.editor-ai-inline-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--app-text-secondary);
  cursor: pointer;
}

.editor-ai-diff-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 4px;
}

.editor-ai-diff-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--app-font-xs);
  padding: 4px 6px;
  border-radius: var(--app-radius-sm);
  background: var(--app-bg-muted);
}

.editor-ai-diff-item.is-skipped {
  opacity: 0.45;
  text-decoration: line-through;
}

.editor-ai-diff-key {
  font-weight: 600;
  color: var(--app-text-primary);
  flex-shrink: 0;
}

.editor-ai-diff-values {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  word-break: break-all;
}

.editor-ai-diff-values .is-old {
  color: var(--app-text-muted);
}

.editor-ai-diff-values .is-new {
  color: var(--app-accent);
  font-weight: 600;
}

.editor-ai-empty-msg,
.editor-ai-optimize-hint {
  margin: 0;
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
}

.editor-ai-opt-rows {
  display: grid;
  gap: 6px;
}

.editor-ai-opt-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: var(--app-font-xs);
  cursor: pointer;
}

.editor-ai-opt-key {
  font-weight: 600;
  color: var(--app-text-secondary);
  min-width: 58px;
}

.editor-ai-opt-val {
  color: var(--app-text-primary);
}

.editor-ai-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.editor-ai-hint-pill {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: var(--app-radius-pill);
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.editor-ai-spin {
  animation: editor-ai-rotate 0.85s linear infinite;
}

@keyframes editor-ai-rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>
