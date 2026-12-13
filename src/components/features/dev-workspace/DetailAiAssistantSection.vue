<template>
  <section class="detail-ai-strip-wrap">
    <!-- 紧凑动作条：平时仅占一行，不抢占首屏查看字段空间 -->
    <div class="detail-ai-strip">
      <span class="detail-ai-brand">
        <Sparkles :size="13" />
        <span>{{ t('devWorkspace.detailAi.title') }}</span>
      </span>

      <div v-if="!canUseAi" class="detail-ai-pills">
        <span class="detail-ai-unconfigured-msg">{{ t('devWorkspace.detailAi.unconfiguredShort') }}</span>
        <button type="button" class="detail-ai-pill is-accent" @click="openAiSettings">
          <Sparkles :size="11" />
          <span>{{ t('aiAssistant.configureShortBtn') }}</span>
        </button>
      </div>

      <div v-else class="detail-ai-pills">
        <button
          v-if="!readonly"
          type="button"
          class="detail-ai-pill"
          :class="{ active: activeMode === 'enrich' }"
          :disabled="busy"
          @click="toggleMode('enrich')"
        >
          <Wand2 :size="12" />
          <span>{{ t('devWorkspace.detailAi.modes.enrich') }}</span>
        </button>
        <button
          type="button"
          class="detail-ai-pill"
          :class="{ active: activeMode === 'generate' }"
          :disabled="busy"
          @click="toggleMode('generate')"
        >
          <Terminal :size="12" />
          <span>{{ t('devWorkspace.detailAi.modes.generate') }}</span>
        </button>
        <button
          v-if="!readonly"
          type="button"
          class="detail-ai-pill"
          :class="{ active: activeMode === 'derive' }"
          :disabled="busy"
          @click="toggleMode('derive')"
        >
          <GitBranchPlus :size="12" />
          <span>{{ t('devWorkspace.detailAi.modes.derive') }}</span>
        </button>
        <button
          type="button"
          class="detail-ai-pill"
          :class="{ active: activeMode === 'handoff' }"
          :disabled="busy"
          @click="toggleMode('handoff')"
        >
          <ShieldCheck :size="12" />
          <span>{{ t('devWorkspace.detailAi.modes.handoff') }}</span>
        </button>
        <button type="button" class="detail-ai-pill is-accent" :disabled="busy" @click="emit('openAssistant')">
          <MessageSquare :size="12" />
          <span>{{ t('devWorkspace.detailAi.continueInAssistant') }}</span>
        </button>
      </div>
    </div>

    <!-- 展开的交互面板 -->
    <div v-if="canUseAi && activeMode" class="detail-ai-workspace">
      <!-- 1. 补全与优化信息（就地 diff 写回） -->
      <div v-if="activeMode === 'enrich'" class="detail-ai-pane">
        <div class="detail-ai-input-row">
          <input
            v-model="enrichSupplement"
            type="text"
            class="detail-ai-input"
            :placeholder="t('devWorkspace.detailAi.enrichPlaceholder')"
            :disabled="busy"
            @keydown.enter.prevent="triggerEnrich"
          />
          <AppButton variant="primary" size="sm" :disabled="busy" @click="triggerEnrich">
            <Loader2 v-if="busy" :size="12" class="detail-ai-spin" />
            <Sparkles v-else :size="12" />
            <span>{{ t('devWorkspace.detailAi.enrichRunBtn') }}</span>
          </AppButton>
        </div>

        <div v-if="enrichDiffs.length > 0" class="detail-ai-card">
          <div class="detail-ai-card__head">
            <strong>{{ t('devWorkspace.detailAi.enrichDiffTitle', { count: selectedDiffIds.size }) }}</strong>
            <button type="button" class="detail-ai-link is-muted" @click="enrichDiffs = []">
              {{ t('devWorkspace.detailAi.collapseBtn') }}
            </button>
          </div>
          <p v-if="enrichReason" class="detail-ai-reason">{{ enrichReason }}</p>
          <div class="detail-ai-diff-list">
            <label v-for="entry in enrichDiffs" :key="entry.id" class="detail-ai-diff-row">
              <input
                type="checkbox"
                :checked="selectedDiffIds.has(entry.id)"
                @change="toggleDiffSelection(entry.id)"
              />
              <span class="detail-ai-diff-key">{{ entry.label }}</span>
              <span class="detail-ai-diff-vals">
                <span class="is-old">{{ entry.oldValue || t('devWorkspace.editorAi.emptyValue') }}</span>
                <span>→</span>
                <span class="is-new">{{ entry.newValue }}</span>
              </span>
            </label>
          </div>
          <div class="detail-ai-card__foot">
            <AppButton
              variant="primary"
              size="sm"
              :disabled="selectedDiffIds.size === 0 || applyingPatch"
              @click="commitEnrichPatch"
            >
              <Loader2 v-if="applyingPatch" :size="12" class="detail-ai-spin" />
              <Check v-else :size="12" />
              <span>{{ t('devWorkspace.detailAi.applyEnrichBtn') }}</span>
            </AppButton>
          </div>
        </div>
        <p v-else-if="enrichEvaluated && !busy" class="detail-ai-muted-note">
          {{ t('devWorkspace.detailAi.enrichNothingNew') }}
        </p>
      </div>

      <!-- 2. 按需生成工程配置 / 命令 -->
      <div v-else-if="activeMode === 'generate'" class="detail-ai-pane">
        <div class="detail-ai-presets">
          <button
            v-for="preset in GENERATE_PRESETS"
            :key="preset.id"
            type="button"
            class="detail-ai-preset"
            :disabled="busy"
            @click="runGeneratePreset(t(preset.promptKey))"
          >
            {{ t(preset.labelKey) }}
          </button>
        </div>
        <form class="detail-ai-input-row" @submit.prevent="triggerGenerate(generateInput)">
          <input
            v-model="generateInput"
            type="text"
            class="detail-ai-input"
            :placeholder="t('devWorkspace.detailAi.generatePlaceholder')"
            :disabled="busy"
          />
          <AppButton type="submit" variant="primary" size="sm" :disabled="!generateInput.trim() || busy">
            <Loader2 v-if="busy" :size="12" class="detail-ai-spin" />
            <Send v-else :size="12" />
            <span>{{ t('devWorkspace.detailAi.generateRunBtn') }}</span>
          </AppButton>
        </form>
      </div>

      <!-- 3. 衍生新建关联配置 -->
      <div v-else-if="activeMode === 'derive'" class="detail-ai-pane">
        <div class="detail-ai-presets">
          <button
            v-for="preset in DERIVE_PRESETS"
            :key="preset.id"
            type="button"
            class="detail-ai-preset"
            :disabled="busy"
            @click="runDerivePreset(t(preset.promptKey))"
          >
            {{ t(preset.labelKey) }}
          </button>
        </div>
        <form class="detail-ai-input-row" @submit.prevent="triggerDerive(deriveInput)">
          <input
            v-model="deriveInput"
            type="text"
            class="detail-ai-input"
            :placeholder="t('devWorkspace.detailAi.derivePlaceholder')"
            :disabled="busy"
          />
          <AppButton type="submit" variant="primary" size="sm" :disabled="!deriveInput.trim() || busy">
            <Loader2 v-if="busy" :size="12" class="detail-ai-spin" />
            <GitBranchPlus v-else :size="12" />
            <span>{{ t('devWorkspace.detailAi.deriveRunBtn') }}</span>
          </AppButton>
        </form>

        <div v-if="derivedDraft" class="detail-ai-card">
          <div class="detail-ai-card__head">
            <strong>{{ derivedDraft.name }}</strong>
            <span class="detail-ai-badge">{{ getConfigTypeLabel(derivedDraft.type) }}</span>
          </div>
          <p v-if="derivedDraft.reason" class="detail-ai-reason">{{ derivedDraft.reason }}</p>
          <div class="detail-ai-derived-fields">
            <span v-for="(val, key) in derivedDraft.fields" :key="String(key)" class="detail-ai-field-chip">
              {{ key }}: {{ val }}
            </span>
          </div>
          <div class="detail-ai-card__foot">
            <AppButton variant="ghost" size="sm" @click="derivedDraft = null">
              {{ t('common.cancel') }}
            </AppButton>
            <AppButton variant="primary" size="sm" @click="openDerivedInEditor">
              <GitBranchPlus :size="12" />
              <span>{{ t('devWorkspace.detailAi.openDerivedEditorBtn') }}</span>
            </AppButton>
          </div>
        </div>
      </div>

      <!-- 4. 脱敏交接分享 & 安全轮换体检 -->
      <div v-else-if="activeMode === 'handoff'" class="detail-ai-pane">
        <div class="detail-ai-presets">
          <AppButton variant="secondary" size="sm" :disabled="busy" @click="triggerHandoff('share')">
            <Loader2 v-if="busy && handoffSubAction === 'share'" :size="12" class="detail-ai-spin" />
            <Share2 v-else :size="12" />
            <span>{{ t('devWorkspace.detailAi.shareBtn') }}</span>
          </AppButton>
          <AppButton variant="secondary" size="sm" :disabled="busy" @click="triggerHandoff('audit')">
            <Loader2 v-if="busy && handoffSubAction === 'audit'" :size="12" class="detail-ai-spin" />
            <ShieldCheck v-else :size="12" />
            <span>{{ t('devWorkspace.detailAi.auditBtn') }}</span>
          </AppButton>
        </div>
      </div>

      <!-- 共享的文本生成结果卡片（适用于 按需生成 & 交接/体检） -->
      <div v-if="textResult && (activeMode === 'generate' || activeMode === 'handoff')" class="detail-ai-card">
        <div class="detail-ai-card__head">
          <span class="detail-ai-result-title">{{ textResultTitle }}</span>
          <div class="detail-ai-card__actions">
            <label
              v-if="hasLocalSecrets && (activeMode === 'generate' || handoffSubAction === 'share')"
              class="detail-ai-secret-toggle"
              :title="t('devWorkspace.detailAi.localFillHint')"
            >
              <input v-model="showFullSecretsInPreview" type="checkbox" />
              <span>{{ t('devWorkspace.detailAi.revealLocalSecrets') }}</span>
            </label>
            <button type="button" class="detail-ai-link" @click="copyRedactedResult">
              <Copy :size="12" />
              {{ hasLocalSecrets && (activeMode === 'generate' || handoffSubAction === 'share') ? t('devWorkspace.detailAi.copyRedactedBtn') : t('common.copy') }}
            </button>
            <button
              v-if="hasLocalSecrets && (activeMode === 'generate' || handoffSubAction === 'share')"
              type="button"
              class="detail-ai-link is-primary-copy"
              @click="copyFullResultWithSecrets"
            >
              <KeyRound :size="12" />
              {{ t('devWorkspace.detailAi.copyWithSecretsBtn') }}
            </button>
            <button v-if="!readonly" type="button" class="detail-ai-link" @click="saveToNotes">
              <FilePlus2 :size="12" />
              {{ t('devWorkspace.detailAi.saveToNotesBtn') }}
            </button>
            <button type="button" class="detail-ai-link is-muted" @click="textResult = ''">
              {{ t('devWorkspace.detailAi.collapseBtn') }}
            </button>
          </div>
        </div>
        <pre class="detail-ai-result-body">{{ displayedTextResult }}</pre>
      </div>
    </div>

    <AiActionConfirmDialog
      v-model="confirmOpen"
      :raw-payload="confirmPayload"
      :title="t('devWorkspace.detailAi.confirmTitle')"
      :busy="busy"
      :error="aiError"
      @confirm="executePendingConfirm"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Check,
  Copy,
  FilePlus2,
  GitBranchPlus,
  KeyRound,
  Loader2,
  MessageSquare,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import type { ConfigItem } from '@/stores/devWorkspace'
import { getConfigTypeLabel } from './devWorkspaceSchema'
import {
  buildConfigItemPatchFromSelection,
  buildDetailEnrichDiffItems,
  buildDetailItemSafeContext,
  buildDetailPromptPayload,
  deriveRelatedConfigWithAi,
  enrichDetailItemWithAi,
  fillLocalSecretsIntoText,
  getAvailableSecretEntries,
  runDetailTextAiAction,
  toEditorPrefillFromDerived,
  type DerivedConfigDraft,
  type DetailAiMode,
  type DetailEnrichPatchItem,
  type DetailHandoffSubAction,
} from './detail-ai-assistant'

const GENERATE_PRESETS = [
  { id: 'cli', labelKey: 'devWorkspace.detailAi.presets.cli', promptKey: 'devWorkspace.detailAi.presets.cliPrompt' },
  { id: 'nginx', labelKey: 'devWorkspace.detailAi.presets.nginx', promptKey: 'devWorkspace.detailAi.presets.nginxPrompt' },
  { id: 'docker', labelKey: 'devWorkspace.detailAi.presets.docker', promptKey: 'devWorkspace.detailAi.presets.dockerPrompt' },
  { id: 'env', labelKey: 'devWorkspace.detailAi.presets.env', promptKey: 'devWorkspace.detailAi.presets.envPrompt' },
]

const DERIVE_PRESETS = [
  { id: 'mysql', labelKey: 'devWorkspace.detailAi.derivePresets.mysql', promptKey: 'devWorkspace.detailAi.derivePresets.mysqlPrompt' },
  { id: 'redis', labelKey: 'devWorkspace.detailAi.derivePresets.redis', promptKey: 'devWorkspace.detailAi.derivePresets.redisPrompt' },
  { id: 'panel', labelKey: 'devWorkspace.detailAi.derivePresets.panel', promptKey: 'devWorkspace.detailAi.derivePresets.panelPrompt' },
  { id: 'website', labelKey: 'devWorkspace.detailAi.derivePresets.website', promptKey: 'devWorkspace.detailAi.derivePresets.websitePrompt' },
]

const props = defineProps<{
  item: ConfigItem
  readonly?: boolean
}>()

const emit = defineEmits<{
  (e: 'saveToNotes', content: string): void
  (e: 'applyPatch', patch: Partial<ConfigItem>): void
  (e: 'createDerived', prefill: Record<string, unknown>): void
  (e: 'openAssistant'): void
}>()

const { t } = useI18n()
const { canUseAi, openAiSettings, runAiOrConfirm } = useAiProviders()

const activeMode = ref<DetailAiMode | null>(null)
const busy = ref(false)
const applyingPatch = ref(false)
const aiError = ref('')
const confirmOpen = ref(false)
const confirmPayload = ref('')

// Enrich state
const enrichSupplement = ref('')
const enrichDiffs = ref<DetailEnrichPatchItem[]>([])
const selectedDiffIds = ref(new Set<string>())
const enrichReason = ref('')
const enrichEvaluated = ref(false)

// Generate / Handoff state
const generateInput = ref('')
const handoffSubAction = ref<DetailHandoffSubAction>('share')
const textResult = ref('')
const textResultTitle = ref('')
const showFullSecretsInPreview = ref(false)

const hasLocalSecrets = computed(() => getAvailableSecretEntries(props.item).length > 0)
const displayedTextResult = computed(() => {
  if (!textResult.value) return ''
  if (!showFullSecretsInPreview.value || (activeMode.value !== 'generate' && handoffSubAction.value !== 'share')) {
    return textResult.value
  }
  return fillLocalSecretsIntoText(textResult.value, props.item, {
    appendMissingSection: activeMode.value === 'handoff' && handoffSubAction.value === 'share',
  })
})

// Derive state
const deriveInput = ref('')
const derivedDraft = ref<DerivedConfigDraft | null>(null)

let pendingRunner: ((payload: AiConfirmPayload) => Promise<void>) | null = null

watch(
  () => props.item.id,
  () => {
    activeMode.value = null
    enrichSupplement.value = ''
    enrichDiffs.value = []
    selectedDiffIds.value = new Set()
    enrichReason.value = ''
    enrichEvaluated.value = false
    generateInput.value = ''
    textResult.value = ''
    showFullSecretsInPreview.value = false
    deriveInput.value = ''
    derivedDraft.value = null
    aiError.value = ''
  },
)

function toggleMode(mode: DetailAiMode) {
  aiError.value = ''
  activeMode.value = activeMode.value === mode ? null : mode
}

function toggleDiffSelection(id: string) {
  const next = new Set(selectedDiffIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedDiffIds.value = next
}

async function executePendingConfirm(payload: AiConfirmPayload) {
  if (!pendingRunner) return
  await pendingRunner(payload)
}

function dispatchWithPolicy(rawPayload: string, runner: (payload: AiConfirmPayload) => Promise<void>) {
  aiError.value = ''
  confirmPayload.value = rawPayload
  pendingRunner = runner
  runAiOrConfirm(rawPayload, () => { confirmOpen.value = true }, runner)
}

function triggerEnrich() {
  if (busy.value) return
  const safeJson = buildDetailItemSafeContext(props.item)
  const raw = buildDetailPromptPayload('enrich', safeJson, { requestText: enrichSupplement.value })
  dispatchWithPolicy(raw, async (payload) => {
    busy.value = true
    aiError.value = ''
    try {
      const suggestion = await enrichDetailItemWithAi({
        item: props.item,
        supplement: enrichSupplement.value,
        provider: payload.provider,
        apiKey: payload.apiKey,
        preparedRedaction: payload.redaction,
      })
      const diffs = buildDetailEnrichDiffItems(props.item, suggestion)
      enrichDiffs.value = diffs
      selectedDiffIds.value = new Set(diffs.map((d) => d.id))
      enrichReason.value = suggestion.reason || ''
      enrichEvaluated.value = true
      confirmOpen.value = false
    } catch (err) {
      aiError.value = err instanceof Error ? err.message : String(err)
      if (!confirmOpen.value) notificationService.error(aiError.value)
    } finally {
      busy.value = false
    }
  })
}

function commitEnrichPatch() {
  if (selectedDiffIds.value.size === 0 || applyingPatch.value) return
  const patch = buildConfigItemPatchFromSelection(props.item, enrichDiffs.value, selectedDiffIds.value)
  if (Object.keys(patch).length === 0) return
  applyingPatch.value = true
  try {
    emit('applyPatch', patch)
    enrichDiffs.value = []
    enrichEvaluated.value = false
    enrichSupplement.value = ''
  } finally {
    applyingPatch.value = false
  }
}

function runGeneratePreset(presetPrompt: string) {
  generateInput.value = presetPrompt
  triggerGenerate(presetPrompt)
}

function triggerGenerate(requestText: string) {
  const goal = requestText.trim()
  if (!goal || busy.value) return
  const safeJson = buildDetailItemSafeContext(props.item)
  const raw = buildDetailPromptPayload('generate', safeJson, { requestText: goal })
  dispatchWithPolicy(raw, async (payload) => {
    busy.value = true
    aiError.value = ''
    try {
      textResult.value = await runDetailTextAiAction({
        mode: 'generate',
        item: props.item,
        requestText: goal,
        provider: payload.provider,
        apiKey: payload.apiKey,
        preparedRedaction: payload.redaction,
      })
      textResultTitle.value = t('devWorkspace.detailAi.modes.generate')
      confirmOpen.value = false
    } catch (err) {
      aiError.value = err instanceof Error ? err.message : String(err)
      if (!confirmOpen.value) notificationService.error(aiError.value)
    } finally {
      busy.value = false
    }
  })
}

function runDerivePreset(presetPrompt: string) {
  deriveInput.value = presetPrompt
  triggerDerive(presetPrompt)
}

function triggerDerive(requestText: string) {
  const goal = requestText.trim()
  if (!goal || busy.value) return
  const safeJson = buildDetailItemSafeContext(props.item)
  const raw = buildDetailPromptPayload('derive', safeJson, { requestText: goal })
  dispatchWithPolicy(raw, async (payload) => {
    busy.value = true
    aiError.value = ''
    try {
      derivedDraft.value = await deriveRelatedConfigWithAi({
        item: props.item,
        requestText: goal,
        provider: payload.provider,
        apiKey: payload.apiKey,
        preparedRedaction: payload.redaction,
      })
      confirmOpen.value = false
    } catch (err) {
      aiError.value = err instanceof Error ? err.message : String(err)
      if (!confirmOpen.value) notificationService.error(aiError.value)
    } finally {
      busy.value = false
    }
  })
}

function openDerivedInEditor() {
  if (!derivedDraft.value) return
  emit('createDerived', toEditorPrefillFromDerived(derivedDraft.value))
}

function triggerHandoff(subAction: DetailHandoffSubAction) {
  if (busy.value) return
  handoffSubAction.value = subAction
  const safeJson = buildDetailItemSafeContext(props.item)
  const raw = buildDetailPromptPayload('handoff', safeJson, { subAction })
  dispatchWithPolicy(raw, async (payload) => {
    busy.value = true
    aiError.value = ''
    try {
      textResult.value = await runDetailTextAiAction({
        mode: 'handoff',
        subAction,
        item: props.item,
        provider: payload.provider,
        apiKey: payload.apiKey,
        preparedRedaction: payload.redaction,
      })
      textResultTitle.value =
        subAction === 'share'
          ? t('devWorkspace.detailAi.shareBtn')
          : t('devWorkspace.detailAi.auditBtn')
      confirmOpen.value = false
    } catch (err) {
      aiError.value = err instanceof Error ? err.message : String(err)
      if (!confirmOpen.value) notificationService.error(aiError.value)
    } finally {
      busy.value = false
    }
  })
}

async function copyRedactedResult() {
  if (!textResult.value) return
  await clipboardService.writeText(textResult.value)
  notificationService.success(t('common.copied'))
}

async function copyFullResultWithSecrets() {
  if (!textResult.value) return
  const fullText = fillLocalSecretsIntoText(textResult.value, props.item, {
    appendMissingSection: activeMode.value === 'handoff' && handoffSubAction.value === 'share',
  })
  await clipboardService.writeText(fullText)
  notificationService.success(t('devWorkspace.detailAi.copiedFullHandoffToast'))
}

function saveToNotes() {
  if (!textResult.value) return
  emit('saveToNotes', textResult.value)
}
</script>

<style scoped>
.detail-ai-strip-wrap {
  display: grid;
  gap: 8px;
}

.detail-ai-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--app-radius-md);
  border: 1px solid color-mix(in srgb, var(--app-accent) 22%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-accent-soft) 24%, var(--app-surface));
}

.detail-ai-brand {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--app-accent);
  flex-shrink: 0;
}

.detail-ai-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.detail-ai-unconfigured-msg {
  font-size: 11px;
  color: var(--app-text-muted);
}

.detail-ai-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 25px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.detail-ai-pill:hover:not(:disabled),
.detail-ai-pill.active,
.detail-ai-pill.is-accent {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.detail-ai-pill:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.detail-ai-workspace {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
}

.detail-ai-pane {
  display: grid;
  gap: 8px;
}

.detail-ai-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.detail-ai-preset {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.detail-ai-preset:hover:not(:disabled) {
  border-color: var(--app-accent);
  color: var(--app-accent);
}

.detail-ai-input-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.detail-ai-input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-xs);
}

.detail-ai-input:focus {
  outline: none;
  border-color: var(--app-accent);
}

.detail-ai-card {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
}

.detail-ai-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: var(--app-font-xs);
}

.detail-ai-card__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.detail-ai-card__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.detail-ai-reason,
.detail-ai-muted-note {
  margin: 0;
  font-size: 11px;
  color: var(--app-text-muted);
}

.detail-ai-diff-list {
  display: grid;
  gap: 5px;
}

.detail-ai-diff-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: var(--app-font-xs);
  padding: 4px 6px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  cursor: pointer;
}

.detail-ai-diff-key {
  font-weight: 600;
  color: var(--app-text-primary);
  min-width: 68px;
}

.detail-ai-diff-vals {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  word-break: break-all;
}

.detail-ai-diff-vals .is-old {
  color: var(--app-text-muted);
}

.detail-ai-diff-vals .is-new {
  color: var(--app-accent);
  font-weight: 600;
}

.detail-ai-derived-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.detail-ai-field-chip,
.detail-ai-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface);
  border: 1px solid var(--app-border-soft);
  color: var(--app-text-secondary);
}

.detail-ai-badge {
  color: var(--app-accent);
  font-weight: 600;
}

.detail-ai-result-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-accent);
}

.detail-ai-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--app-accent);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 4px;
}

.detail-ai-link.is-muted {
  color: var(--app-text-muted);
}

.detail-ai-link.is-primary-copy {
  padding: 2px 7px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-soft);
}

.detail-ai-secret-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--app-text-secondary);
  cursor: pointer;
}

.detail-ai-result-body {
  margin: 0;
  font-family: inherit;
  font-size: var(--app-font-xs);
  line-height: 1.6;
  color: var(--app-text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 260px;
  overflow-y: auto;
  padding: 8px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
}

.detail-ai-spin {
  animation: detail-ai-rotate 0.85s linear infinite;
}

@keyframes detail-ai-rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>
