<template>
  <AppDialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    :title="dialogTitle"
    :description="groupName"
    width="min(620px, calc(100vw - 32px))"
    :z-index="1320"
    :close-on-outside="false"
  >
    <!-- Phase 1: Paste -->
    <div v-if="!recognitionResult" class="phase phase-paste">
      <div class="paste-area">
        <textarea
          v-model="pasteProxy"
          class="paste-textarea"
          rows="8"
          :placeholder="t('devWorkspace.pasteDrawer.placeholder')"
          @paste="handlePaste"
        />
        <span v-if="pasteText.trim()" class="paste-char-count">{{ pasteText.length }} {{ t('devWorkspace.pasteDrawer.chars') }}</span>
      </div>

      <div class="format-hints">
        <span class="format-hints__label">{{ t('devWorkspace.pasteDrawer.supportedFormats') }}</span>
        <button
          v-for="(fmt, i) in formatExamples"
          :key="fmt.id"
          :ref="(el) => setChipRef(el as HTMLElement, i)"
          type="button"
          class="format-chip"
          :class="{ active: expandedExample === fmt.id }"
          @click="toggleExample(fmt.id, i)"
        >
          {{ fmt.label }}
        </button>
      </div>

      <Teleport to="body">
        <Transition name="popover-fade">
          <div
            v-if="expandedExample"
            ref="popoverEl"
            class="example-popover"
            :style="floatingStyles"
          >
            <div class="example-popover__head">
              <span class="example-popover__title">{{ currentExampleLabel }}</span>
              <button type="button" class="icon-btn" :title="t('common.close')" @click="closeExample">
                <X :size="13" />
              </button>
            </div>
            <pre class="example-popover__code">{{ currentExampleText }}</pre>
            <button type="button" class="example-popover__fill" @click="fillExample">
              <ClipboardPaste :size="12" />
              {{ t('devWorkspace.pasteDrawer.fillAndRecognize') }}
            </button>
          </div>
        </Transition>
      </Teleport>

      <Transition name="slide-down">
        <div v-if="recognitionState === 'empty' && pasteText.trim()" class="empty-hint">
          <p class="empty-hint__text">
            {{ t('devWorkspace.pasteDrawer.emptyHint') }}
          </p>
          <div class="empty-hint__actions">
            <button v-if="canUseAiAssist" type="button" class="empty-hint__ai-link" @click="openAiConfirm">
              <Sparkles :size="13" />
              {{ t('devWorkspace.pasteDrawer.ai.tryAiAction') }}
            </button>
            <button v-else type="button" class="empty-hint__ai-link" @click="openAiSettings">
              <Sparkles :size="13" />
              {{ t('aiAssistant.configureShortBtn') }}
            </button>
            <button type="button" class="empty-hint__import-link" @click="emit('openImport')">
              <Upload :size="13" />
              {{ t('devWorkspace.pasteDrawer.openImportWizard') }}
            </button>
          </div>
        </div>
      </Transition>

      <!-- AI 辅助识别触发栏 -->
      <div v-if="pasteText.trim()" class="ai-assist-bar">
        <div class="ai-assist-bar__copy">
          <Sparkles :size="14" class="ai-assist-icon" />
          <span v-if="canUseAiAssist">
            {{ t('devWorkspace.pasteDrawer.ai.readyHint', { name: defaultProvider?.name || '', model: defaultProvider?.model || '' }) }}
          </span>
          <span v-else class="ai-assist-muted">
            {{ t('devWorkspace.pasteDrawer.ai.notConfiguredHint') }}
          </span>
        </div>
        <AppButton
          v-if="canUseAiAssist"
          variant="secondary"
          size="sm"
          :disabled="aiLoading"
          @click="openAiConfirm"
        >
          <Loader2 v-if="aiLoading" :size="13" class="ai-spin" />
          <Sparkles v-else :size="13" />
          <span>{{ aiLoading ? t('devWorkspace.pasteDrawer.ai.parsing') : t('devWorkspace.pasteDrawer.ai.button') }}</span>
        </AppButton>
        <AppButton
          v-else
          variant="secondary"
          size="sm"
          @click="openAiSettings"
        >
          <Sparkles :size="13" />
          <span>{{ t('aiAssistant.configureShortBtn') }}</span>
        </AppButton>
      </div>
    </div>

    <!-- Phase 2: Result -->
    <div v-else class="phase phase-result">
      <div v-if="autoCaptured" class="auto-captured-strip">
        <ClipboardPaste :size="13" class="auto-captured-strip__icon" />
        <span>{{ t('devWorkspace.clipboardWatch.autoPopupBadge') }}</span>
      </div>

      <div v-if="aiResultItems.length > 1" class="ai-multi-bar">
        <span class="section-label">{{ t('devWorkspace.pasteDrawer.ai.multiItemTitle', { count: aiResultItems.length }) }}</span>
        <div class="ai-multi-pills">
          <button
            v-for="(item, idx) in aiResultItems"
            :key="`${idx}-${item.suggestedType}-${item.fields.name || ''}`"
            type="button"
            class="candidate-pill"
            :class="{ active: aiSelectedIndex === idx }"
            @click="selectAiResultItem(idx)"
          >
            <span class="candidate-pill__name">{{ idx + 1 }}. {{ item.fields.name || getConfigTypeLabel(item.suggestedType) }}</span>
            <span class="candidate-pill__score">{{ getConfigTypeLabel(item.suggestedType) }}</span>
          </button>
        </div>
      </div>

      <section class="result-sheet">
        <div class="result-sheet__header">
          <div class="result-sheet__identity">
            <div class="result-type-badge" :class="confidenceTone">
              <span class="result-type-badge__dot" />
              <span class="result-type-badge__label">{{ typeLabel }}</span>
              <span class="result-type-badge__score">{{ recognitionResult.confidence }}%</span>
            </div>
            <span v-if="isAiEnhancedResult" class="result-ai-badge">
              <Sparkles :size="11" />
              <span>AI</span>
            </span>
          </div>
          <span class="result-count">
            <CheckCircle2 :size="13" />
            <span>{{ t('devWorkspace.pasteDrawer.fieldCount', { count: recognitionResult.previewFields.length }) }}</span>
          </span>
        </div>

        <div class="confidence-track" aria-hidden="true">
          <span
            class="confidence-track__fill"
            :class="confidenceTone"
            :style="{ width: recognitionResult.confidence + '%' }"
          />
        </div>

        <div class="result-fields">
          <div
            v-for="field in recognitionResult.previewFields"
            :key="field.key"
            class="field-card"
            :class="{ 'is-sensitive': isSensitiveField(field.key) }"
          >
            <span class="field-card__label">{{ field.label }}</span>
            <div class="field-card__value-wrap">
              <span
                class="field-card__value"
                :class="{ 'is-masked': isSensitiveField(field.key) && !isFieldRevealed(field.key) }"
              >{{ formatFieldDisplayValue(field) }}</span>
              <button
                v-if="isSensitiveField(field.key)"
                type="button"
                class="reveal-button"
                :title="t(isFieldRevealed(field.key) ? 'devWorkspace.configDetail.hideField' : 'devWorkspace.configDetail.showField', { label: field.label })"
                :aria-label="t(isFieldRevealed(field.key) ? 'devWorkspace.configDetail.hideField' : 'devWorkspace.configDetail.showField', { label: field.label })"
                @click="toggleFieldReveal(field.key)"
              >
                <component :is="isFieldRevealed(field.key) ? EyeOff : Eye" :size="13" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <div v-if="recognitionResult.candidates?.length > 1 && allowTypeSelection" class="candidates-section">
        <span class="section-label">{{ t('devWorkspace.pasteDrawer.alsoCategorizeAs') }}</span>
        <div class="candidate-pills">
          <button
            v-for="candidate in recognitionResult.candidates"
            :key="candidate.type"
            type="button"
            class="candidate-pill"
            :class="{ active: candidate.type === selectedTypeProxy }"
            @click="selectedTypeProxy = candidate.type"
          >
            <span class="candidate-pill__name">{{ getConfigTypeLabel(candidate.type) }}</span>
            <span class="candidate-pill__score">{{ candidate.confidence }}%</span>
          </button>
        </div>
      </div>

      <div
        v-if="showTypeOverride || showTargetSelector"
        class="result-controls"
        :class="{ 'result-controls--single': !(showTypeOverride && showTargetSelector) }"
      >
        <div v-if="showTypeOverride" class="control-group">
          <span class="section-label">{{ t('devWorkspace.pasteDrawer.switchModule') }}</span>
          <AppSelect v-model="selectedTypeProxy" :options="typeOptions" />
        </div>

        <div v-if="showTargetSelector" class="control-group">
          <span class="section-label">{{ t('devWorkspace.clipboardWatch.saveTargetLabel') }}</span>
          <AppSelect
            :model-value="targetKey"
            :options="targetOptions!"
            @update:model-value="emit('update:targetKey', String($event ?? ''))"
          />
        </div>
      </div>

      <div v-if="recognitionResult.warnings?.length" class="warnings">
        <span v-for="w in recognitionResult.warnings" :key="`${w.type}-${w.message}`" class="warning-tag">
          {{ w.message }}
        </span>
      </div>

      <p v-if="recognitionResult.leftoverLines.length > 0" class="leftovers">
        {{ t('devWorkspace.pasteDrawer.unrecognizedPrefix') }}{{ recognitionResult.leftoverLines.join(' / ') }}
      </p>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <template v-if="!recognitionResult">
          <div class="dialog-footer__left">
            <AppButton variant="ghost" :disabled="!pasteText.trim()" @click="clearPaste">
              <RotateCcw :size="14" />
              <span>{{ t('devWorkspace.pasteDrawer.clear') }}</span>
            </AppButton>
          </div>
          <div class="dialog-footer__right">
            <AppButton variant="primary" :disabled="!pasteText.trim()" @click="recognize">
              <Sparkles :size="14" />
              <span>{{ t('devWorkspace.pasteDrawer.recognize') }}</span>
            </AppButton>
          </div>
        </template>
        <template v-else>
          <div class="dialog-footer__left">
            <AppButton variant="ghost" @click="backToPaste">
              <ArrowLeft :size="14" />
              <span>{{ t('devWorkspace.pasteDrawer.backToEdit') }}</span>
            </AppButton>
          </div>
          <div class="dialog-footer__right">
            <AppButton
              v-if="canUseAiAssist && !isAiEnhancedResult"
              variant="secondary"
              @click="switchToAiReview"
            >
              <Sparkles :size="14" />
              <span>{{ t('devWorkspace.pasteDrawer.ai.reparseWithAi') }}</span>
            </AppButton>
            <AppButton
              v-if="canBatchApply && aiResultItems.length > 1"
              variant="secondary"
              @click="emit('applyAll', aiResultItems)"
            >
              <Sparkles :size="14" />
              <span>{{ t('devWorkspace.pasteDrawer.ai.applyAllBtn', { count: aiResultItems.length }) }}</span>
            </AppButton>
            <AppButton
              v-if="canDirectSave"
              variant="secondary"
              @click="emit('apply')"
            >
              <span>{{ t('devWorkspace.pasteDrawer.applyToForm') }}</span>
            </AppButton>
            <AppButton
              v-if="canDirectSave"
              variant="primary"
              @click="emit('saveDirect')"
            >
              <CheckCircle2 :size="14" />
              <span>{{ t('devWorkspace.clipboardWatch.directSaveBtn') }}</span>
            </AppButton>
            <AppButton v-else variant="primary" @click="emit('apply')">
              <Sparkles :size="14" />
              <span>{{ t('devWorkspace.pasteDrawer.applyToForm') }}</span>
            </AppButton>
          </div>
        </template>
      </div>
    </template>

    <AiActionConfirmDialog
      v-model="aiConfirmOpen"
      :raw-payload="pasteText"
      :is-team-context="isTeamContext"
      :busy="aiLoading"
      :error="aiError"
      @confirm="executeAiParse"
    />
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowLeft, CheckCircle2, ClipboardPaste, Eye, EyeOff, Loader2, RotateCcw, Sparkles, Upload, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useFloating, autoUpdate, offset, flip, shift } from '@floating-ui/vue'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { notificationService } from '@/services/notification-service'
import type { ConfigType } from '@/stores/devWorkspace'
import type { PasteRecognitionResult } from './paste-recognition'
import { parsePasteWithAi } from './paste-recognition/ai-parser'
import { getConfigTypeLabel } from './devWorkspaceSchema'

const props = withDefaults(defineProps<{
  modelValue: boolean
  groupName: string
  pasteText: string
  recognitionResult: PasteRecognitionResult | null
  recognitionState: 'idle' | 'parsed' | 'empty'
  selectedType: ConfigType | ''
  initialType?: ConfigType | null
  typeOptions: Array<{ label: string; value: ConfigType }>
  isTeamContext?: boolean
  canBatchApply?: boolean
  autoCaptured?: boolean
  canDirectSave?: boolean
  targetOptions?: Array<{ label: string; value: string }>
  targetKey?: string
}>(), {
  initialType: null,
  isTeamContext: false,
  canBatchApply: false,
  autoCaptured: false,
  canDirectSave: false,
  targetOptions: undefined,
  targetKey: '',
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'update:pasteText', value: string): void
  (e: 'update:selectedType', value: ConfigType | ''): void
  (e: 'update:recognitionResult', value: PasteRecognitionResult | null): void
  (e: 'update:recognitionState', value: 'idle' | 'parsed' | 'empty'): void
  (e: 'update:targetKey', value: string): void
  (e: 'paste', event: ClipboardEvent): void
  (e: 'recognize', text?: string): void
  (e: 'clear'): void
  (e: 'apply'): void
  (e: 'saveDirect'): void
  (e: 'applyAll', items: PasteRecognitionResult[]): void
  (e: 'back'): void
  (e: 'openImport'): void
}>()

const { t, locale } = useI18n()
const { canUseAi: canUseAiAssist, defaultProvider, openAiSettings, runAiOrConfirm } = useAiProviders()

const dialogTitle = computed(() => (
  props.recognitionResult
    ? t('devWorkspace.pasteDrawer.dialog.resultTitle')
    : t('devWorkspace.pasteDrawer.dialog.inputTitle')
))

const pasteProxy = computed({
  get: () => props.pasteText,
  set: (value: string) => emit('update:pasteText', value),
})

const selectedTypeProxy = computed({
  get: () => props.selectedType,
  set: (value: ConfigType | '') => emit('update:selectedType', value),
})

const allowTypeSelection = computed(() => !props.initialType)
const showTypeOverride = computed(() => (
  allowTypeSelection.value && (props.recognitionResult?.candidates?.length ?? 0) <= 1
))
const showTargetSelector = computed(() => Boolean(props.targetOptions?.length))
const typeLabel = computed(() => getConfigTypeLabel(props.selectedType || props.recognitionResult?.suggestedType || props.initialType || ''))

const SENSITIVE_FIELD_KEYS = new Set(['password', 'secret', 'apiKey', 'privateKey', 'key'])
const revealedFieldKeys = ref<Record<string, boolean>>({})

function isSensitiveField(key: string): boolean {
  return SENSITIVE_FIELD_KEYS.has(key)
}

function isFieldRevealed(key: string): boolean {
  return Boolean(revealedFieldKeys.value[key])
}

function toggleFieldReveal(key: string) {
  revealedFieldKeys.value = {
    ...revealedFieldKeys.value,
    [key]: !revealedFieldKeys.value[key],
  }
}

function formatFieldDisplayValue(field: { key: string; value: string }): string {
  if (!isSensitiveField(field.key) || isFieldRevealed(field.key)) {
    return field.value
  }
  const maskLength = Math.min(Math.max(field.value.length, 8), 14)
  return '•'.repeat(maskLength)
}

watch(() => props.recognitionResult, () => {
  revealedFieldKeys.value = {}
})

const confidenceTone = computed(() => {
  const c = props.recognitionResult?.confidence ?? 0
  if (c >= 80) return 'high'
  if (c >= 65) return 'mid'
  return 'low'
})

/* ── Format examples (popover) ── */
const formatExamples = computed(() => {
  const example = (zh: string, en: string) => (locale.value === 'zh-CN' ? zh : en)
  return [
    { id: 'databaseConnectionString', label: t('devWorkspace.pasteDrawer.examples.databaseConnectionString'), text: 'mysql://admin:Pass1234@10.0.1.50:3306/my_project_db' },
    { id: 'sshConfig', label: t('devWorkspace.pasteDrawer.examples.sshConfig'), text: 'Host prod-server\n  HostName 10.0.1.50\n  User deploy\n  Port 22\n  IdentityFile ~/.ssh/id_rsa' },
    { id: 'pemPrivateKey', label: t('devWorkspace.pasteDrawer.examples.pemPrivateKey'), text: '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA0Z3VS5JJcds3xfn...(sample)\n-----END RSA PRIVATE KEY-----' },
    { id: 'jsonObject', label: t('devWorkspace.pasteDrawer.examples.jsonObject'), text: `{\n  "name": ${JSON.stringify(example('生产数据库', 'Production database'))},\n  "host": "10.0.1.50",\n  "port": 3306,\n  "database": "my_project",\n  "username": "admin",\n  "password": "Pass1234"\n}` },
    { id: 'envPairs', label: t('devWorkspace.pasteDrawer.examples.envPairs'), text: 'DB_HOST=10.0.1.50\nDB_PORT=3306\nDB_NAME=my_project\nDB_USER=admin\nDB_PASSWORD=Pass1234' },
    { id: 'tableWithHeader', label: t('devWorkspace.pasteDrawer.examples.tableWithHeader'), text: `${example('名称', 'Name')}\t${example('主机', 'Host')}\t${example('端口', 'Port')}\t${example('用户名', 'Username')}\t${example('密码', 'Password')}\n${example('生产服务器', 'Production server')}\t10.0.1.50\t22\troot\tPass1234\n${example('测试服务器', 'Test server')}\t10.0.1.51\t22\tdeploy\tTest5678` },
  ] as const
})

const expandedExample = ref('')
const activeChipEl = ref<HTMLElement | null>(null)
const popoverEl = ref<HTMLElement | null>(null)
const chipRefs = ref<(HTMLElement | null)[]>([])

const { floatingStyles } = useFloating(activeChipEl, popoverEl, {
  placement: 'bottom-start',
  whileElementsMounted: autoUpdate,
  middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
})

useOnClickOutside([activeChipEl, popoverEl], () => {
  if (expandedExample.value) closeExample()
})

const currentExampleText = computed(() => formatExamples.value.find((f) => f.id === expandedExample.value)?.text || '')
const currentExampleLabel = computed(() => formatExamples.value.find((f) => f.id === expandedExample.value)?.label || '')

function setChipRef(el: HTMLElement | null, index: number) {
  chipRefs.value[index] = el
}

function toggleExample(id: string, index: number) {
  if (expandedExample.value === id) {
    closeExample()
    return
  }
  expandedExample.value = id
  activeChipEl.value = chipRefs.value[index] ?? null
}

function closeExample() {
  expandedExample.value = ''
  activeChipEl.value = null
}

async function fillExample() {
  const text = currentExampleText.value
  if (!text) return
  emit('update:pasteText', text)
  closeExample()
  await nextTick()
  emit('recognize', text)
}

watch(() => props.modelValue, (open) => {
  if (!open) {
    closeExample()
    resetAiState()
    revealedFieldKeys.value = {}
  }
})

// ---- AI Paste Assist state & safety confirmation ----
const aiConfirmOpen = ref(false)
const aiLoading = ref(false)
const aiError = ref('')
const aiResultItems = ref<PasteRecognitionResult[]>([])
const aiSelectedIndex = ref(0)

const isAiEnhancedResult = computed(() =>
  Boolean((props.recognitionResult as (PasteRecognitionResult & { isAiParsed?: boolean }) | null)?.isAiParsed),
)

function resetAiState() {
  aiConfirmOpen.value = false
  aiLoading.value = false
  aiError.value = ''
  aiResultItems.value = []
  aiSelectedIndex.value = 0
}

function openAiConfirm() {
  aiError.value = ''
  runAiOrConfirm(props.pasteText, () => { aiConfirmOpen.value = true }, executeAiParse)
}

function switchToAiReview() {
  emit('back')
  nextTick(() => {
    openAiConfirm()
  })
}

function selectAiResultItem(index: number) {
  const target = aiResultItems.value[index]
  if (!target) return
  aiSelectedIndex.value = index
  emit('update:recognitionResult', target)
  emit('update:recognitionState', 'parsed')
  emit('update:selectedType', props.initialType || target.suggestedType)
}

async function executeAiParse(payload: AiConfirmPayload) {
  aiError.value = ''
  aiLoading.value = true
  try {
    const output = await parsePasteWithAi({
      rawText: props.pasteText,
      provider: payload.provider,
      apiKey: payload.apiKey,
      hintType: props.initialType || undefined,
      preparedRedaction: payload.redaction,
    })
    aiResultItems.value = output.items
    aiSelectedIndex.value = 0
    aiConfirmOpen.value = false
    emit('update:recognitionResult', output.primary)
    emit('update:recognitionState', 'parsed')
    emit('update:selectedType', props.initialType || output.primary.suggestedType)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    aiError.value =
      msg === 'AI_INVALID_JSON_RESPONSE' || msg === 'AI_EMPTY_RESPONSE'
        ? t('devWorkspace.pasteDrawer.ai.invalidResponseError')
        : msg
    if (!aiConfirmOpen.value) {
      notificationService.error(aiError.value)
    }
  } finally {
    aiLoading.value = false
  }
}

onBeforeUnmount(() => closeExample())

function backToPaste() {
  closeExample()
  aiConfirmOpen.value = false
  emit('back')
}

function handlePaste(event: ClipboardEvent) {
  emit('paste', event)
}

function recognize() {
  emit('recognize')
}

function clearPaste() {
  closeExample()
  resetAiState()
  emit('clear')
}
</script>

<style scoped>
/* ── Phase transitions ── */
.phase {
  min-height: 0;
  min-width: 0;
  --app-accent: var(--workspace-accent-ink);
  --app-accent-soft: var(--workspace-accent-soft);
  --app-text-primary: var(--workspace-ink);
  --app-text-muted: var(--workspace-muted);
}

.slide-down-enter-active,
.slide-down-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* ── Phase 1: Paste ── */
.phase-paste {
  display: grid;
  gap: 12px;
}

.paste-area {
  position: relative;
}

.paste-textarea {
  display: block;
  width: 100%;
  min-height: 180px;
  padding: 16px 16px 32px;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-lg);
  background: var(--workspace-code-bg);
  color: var(--workspace-code-text);
  caret-color: var(--workspace-code-text);
  color-scheme: dark;
  font-family: var(--app-font-mono);
  font-size: 13px;
  line-height: 1.65;
  resize: vertical;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.paste-textarea:focus {
  outline: 0;
  border-color: var(--workspace-accent-ink);
  box-shadow: inset 0 0 0 2px var(--workspace-accent-line);
}

.paste-textarea::placeholder {
  color: var(--workspace-code-muted);
}

.paste-char-count {
  position: absolute;
  right: 12px;
  bottom: 10px;
  font-size: 11px;
  color: var(--workspace-code-muted);
  background: var(--workspace-code-bg);
  pointer-events: none;
}

/* ── Format hints ── */
.format-hints {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.format-hints__label {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-placeholder);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-right: 2px;
}

.format-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s;
}

.format-chip:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.format-chip.active {
  border-color: var(--app-accent);
  background: color-mix(in srgb, var(--app-accent-soft) 28%, var(--app-surface));
  color: var(--app-accent);
}

/* ── Example popover (floating) ── */
.example-popover {
  z-index: 9999;
  position: absolute;
  width: max-content;
  max-width: 420px;
  padding: 12px 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-elevated, var(--app-surface));
  box-shadow: var(--app-shadow-popover, 0 8px 30px rgba(0, 0, 0, 0.12));
  display: grid;
  gap: 8px;
  pointer-events: auto;
}

.example-popover__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.example-popover__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-secondary);
}

.example-popover__code {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  background: var(--workspace-code-bg);
  border: 1px solid var(--workspace-line);
  color: var(--workspace-code-text);
  font-family: var(--app-font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 160px;
  overflow-y: auto;
}

.example-popover__fill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  justify-self: start;
  padding: 5px 12px;
  border: 1px solid var(--app-accent);
  border-radius: var(--app-radius-sm);
  background: color-mix(in srgb, var(--app-accent-soft) 18%, transparent);
  color: var(--app-accent);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s;
}

.example-popover__fill:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 36%, transparent);
}

.popover-fade-enter-active,
.popover-fade-leave-active {
  transition: opacity 0.15s ease;
}
.popover-fade-enter-from,
.popover-fade-leave-to {
  opacity: 0;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.icon-btn:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

/* ── Empty hint ── */
.empty-hint {
  display: grid;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--app-radius-md);
  background: rgba(245, 158, 11, 0.06);
}

.empty-hint__text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--app-text-secondary);
}

.empty-hint__import-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  justify-self: start;
  padding: 5px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font-size: 12px;
  cursor: pointer;
}

.empty-hint__import-link:hover {
  background: var(--app-surface-hover);
}

/* ── Phase 2: Result ── */
.phase-result {
  display: grid;
  gap: 12px;
}

.auto-captured-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  border-radius: var(--app-radius-md);
  border: 1px solid color-mix(in srgb, var(--workspace-accent-line) 78%, transparent);
  background: color-mix(in srgb, var(--workspace-accent-soft) 72%, var(--app-surface));
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-sm);
  font-weight: 500;
  line-height: 1.4;
}

.auto-captured-strip__icon {
  flex-shrink: 0;
  opacity: 0.9;
}

/* ── Unified Result Card ── */
.result-sheet {
  min-width: 0;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  overflow: hidden;
}

.result-sheet__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--workspace-bg);
}

.result-sheet__identity {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.result-type-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--app-radius-pill);
  font-size: var(--app-font-base);
  font-weight: 600;
  line-height: 1.2;
}

.result-type-badge__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.result-type-badge.high {
  background: color-mix(in srgb, var(--app-success-soft) 85%, var(--app-surface));
  color: var(--app-success);
}

.result-type-badge.mid {
  background: color-mix(in srgb, var(--app-info-soft, #e8f2ff) 85%, var(--app-surface));
  color: var(--app-info);
}

.result-type-badge.low {
  background: color-mix(in srgb, var(--app-warning-soft, #fff7df) 85%, var(--app-surface));
  color: var(--app-warning);
}

.result-type-badge__score {
  font-size: var(--app-font-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.result-ai-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 7px;
  border-radius: var(--app-radius-pill);
  border: 1px solid color-mix(in srgb, var(--workspace-accent-ink) 26%, transparent);
  background: color-mix(in srgb, var(--workspace-accent-soft) 85%, var(--app-surface));
  color: var(--workspace-accent-ink);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.result-count {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--workspace-muted);
  font-size: var(--app-font-sm);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ── Confidence track (integrated hairline) ── */
.confidence-track {
  height: 2px;
  background: color-mix(in srgb, var(--workspace-line) 75%, transparent);
  overflow: hidden;
}

.confidence-track__fill {
  display: block;
  height: 100%;
  transition: width 0.35s ease;
}

.confidence-track__fill.high { background: var(--app-success); }
.confidence-track__fill.mid { background: var(--app-info); }
.confidence-track__fill.low { background: var(--app-warning); }

/* ── Fields list ── */
.result-fields {
  min-width: 0;
}

.field-card {
  display: grid;
  grid-template-columns: 108px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  min-height: 38px;
  padding: 7px 14px;
  transition: background-color var(--app-motion-fast);
}

.field-card + .field-card {
  border-top: 1px solid color-mix(in srgb, var(--workspace-line) 72%, transparent);
}

.field-card:hover,
.field-card:focus-within {
  background: color-mix(in srgb, var(--workspace-accent-soft) 52%, transparent);
}

.field-card__label {
  font-size: var(--app-font-sm);
  font-weight: 500;
  color: var(--workspace-muted);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.field-card__value-wrap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.field-card__value {
  flex: 1 1 auto;
  min-width: 0;
  font: var(--app-font-base)/1.5 var(--app-font-mono);
  max-height: 120px;
  overflow-y: auto;
  text-align: left;
  overflow-wrap: anywhere;
  color: var(--workspace-ink);
}

.field-card__value.is-masked {
  color: var(--workspace-muted);
  letter-spacing: 0.14em;
  user-select: none;
}

.reveal-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: 0;
  background: transparent;
  color: var(--workspace-muted);
  border-radius: var(--app-radius-sm);
  cursor: pointer;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.reveal-button:hover {
  background: var(--workspace-accent-line);
  color: var(--workspace-accent-ink);
}

.reveal-button:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--workspace-accent-line);
}

/* ── Candidates ── */
.candidates-section {
  display: grid;
  gap: 6px;
}

.section-label {
  font-size: var(--app-font-xs);
  font-weight: 600;
  color: var(--workspace-muted);
  letter-spacing: 0.02em;
}

.candidate-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.candidate-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  cursor: pointer;
  transition: all var(--app-motion-fast);
}

.candidate-pill:hover {
  border-color: var(--workspace-accent-line);
  background: var(--workspace-bg);
  color: var(--workspace-accent-ink);
}

.candidate-pill.active {
  border-color: var(--workspace-accent-ink);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--workspace-accent-ink) 20%, transparent);
}

.candidate-pill__name {
  font-weight: 500;
}

.candidate-pill__score {
  font-size: 10.5px;
  opacity: 0.68;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* ── Config selectors (compact 2-column group) ── */
.result-controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-lg);
  background: var(--workspace-bg);
}

.result-controls--single {
  grid-template-columns: minmax(0, 1fr);
}

.control-group {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.control-group :deep(.app-select-trigger) {
  border-color: var(--workspace-line);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.control-group :deep(.app-select-trigger:hover) {
  border-color: var(--workspace-accent-line);
}

.control-group :deep(.app-select-trigger:focus-visible) {
  border-color: var(--workspace-accent-ink);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--workspace-accent-ink) 16%, transparent);
}

/* ── Warnings / leftovers ── */
.warnings {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.warning-tag {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--app-warning) 26%, transparent);
  border-radius: var(--app-radius-pill);
  background: var(--app-warning-soft);
  color: var(--app-warning);
  font-size: var(--app-font-xs);
  line-height: 1.4;
}

.leftovers {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-md);
  background: var(--workspace-bg);
  color: var(--workspace-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
  word-break: break-word;
}

/* ── Footer ── */
.dialog-footer {
  --app-accent: var(--workspace-action);
  --app-accent-strong: var(--workspace-action-hover);
  --app-text-inverse: #fff;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--workspace-line);
}

.dialog-footer__left,
.dialog-footer__right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dialog-footer__right {
  justify-content: flex-end;
}

/* ── AI Paste Assist ── */
.empty-hint__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.empty-hint__ai-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-accent);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ai-assist-panel {
  display: grid;
  gap: 8px;
}

.ai-assist-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 84%, var(--app-surface-muted));
}

.ai-assist-bar__copy {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--app-text-secondary);
}

.ai-assist-icon {
  color: var(--app-accent);
  flex-shrink: 0;
}

.ai-assist-muted {
  color: var(--app-text-muted);
}

.ai-spin {
  animation: paste-ai-spin 1s linear infinite;
}

@keyframes paste-ai-spin {
  to {
    transform: rotate(360deg);
  }
}

.ai-multi-bar {
  display: grid;
  gap: 6px;
}

.ai-multi-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

@media (max-width: 520px) {
  .field-card {
    grid-template-columns: 88px minmax(0, 1fr);
    padding: 7px 12px;
  }

  .result-controls {
    grid-template-columns: minmax(0, 1fr);
  }

  .dialog-footer {
    flex-wrap: wrap;
  }
}
</style>
