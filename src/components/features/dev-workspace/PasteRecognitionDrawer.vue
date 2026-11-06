<template>
  <AppDialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    :title="dialogTitle"
    :description="groupName"
    width="min(680px, calc(100vw - 32px))"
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
          <button type="button" class="empty-hint__import-link" @click="emit('openImport')">
            <Upload :size="13" />
            {{ t('devWorkspace.pasteDrawer.openImportWizard') }}
          </button>
        </div>
      </Transition>
    </div>

    <!-- Phase 2: Result -->
    <div v-else class="phase phase-result">
      <div class="result-header">
        <div class="result-type-badge" :class="confidenceTone">
          <span class="result-type-badge__label">{{ typeLabel }}</span>
          <span class="result-type-badge__score">{{ recognitionResult.confidence }}%</span>
        </div>
        <button type="button" class="back-link" @click="backToPaste">
          <ArrowLeft :size="13" />
          {{ t('devWorkspace.pasteDrawer.backToEdit') }}
        </button>
      </div>

      <div class="confidence-track">
        <span
          class="confidence-track__fill"
          :class="confidenceTone"
          :style="{ width: recognitionResult.confidence + '%' }"
        />
      </div>

      <div class="result-fields">
        <div v-for="field in recognitionResult.previewFields" :key="field.key" class="field-card">
          <span class="field-card__label">{{ field.label }}</span>
          <span class="field-card__value">{{ field.value }}</span>
        </div>
      </div>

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

      <div v-if="allowTypeSelection && recognitionResult.candidates?.length <= 1" class="type-override">
        <span class="section-label">{{ t('devWorkspace.pasteDrawer.switchModule') }}</span>
        <AppSelect v-model="selectedTypeProxy" :options="typeOptions" />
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
          <AppButton variant="ghost" :disabled="!pasteText.trim()" @click="clearPaste">
            <RotateCcw :size="14" />
            <span>{{ t('devWorkspace.pasteDrawer.clear') }}</span>
          </AppButton>
          <AppButton variant="primary" :disabled="!pasteText.trim()" @click="recognize">
            <Sparkles :size="14" />
            <span>{{ t('devWorkspace.pasteDrawer.recognize') }}</span>
          </AppButton>
        </template>
        <template v-else>
          <AppButton variant="secondary" @click="backToPaste">
            <ArrowLeft :size="14" />
            <span>{{ t('devWorkspace.pasteDrawer.backToEdit') }}</span>
          </AppButton>
          <AppButton variant="primary" @click="emit('apply')">
            <Sparkles :size="14" />
            <span>{{ t('devWorkspace.pasteDrawer.applyToForm') }}</span>
          </AppButton>
        </template>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowLeft, ClipboardPaste, RotateCcw, Sparkles, Upload, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useFloating, autoUpdate, offset, flip, shift } from '@floating-ui/vue'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import type { ConfigType } from '@/stores/devWorkspace'
import type { PasteRecognitionResult } from './paste-recognition'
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
}>(), {
  initialType: null,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'update:pasteText', value: string): void
  (e: 'update:selectedType', value: ConfigType | ''): void
  (e: 'paste', event: ClipboardEvent): void
  (e: 'recognize', text?: string): void
  (e: 'clear'): void
  (e: 'apply'): void
  (e: 'back'): void
  (e: 'openImport'): void
}>()

const { t, locale } = useI18n()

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
const typeLabel = computed(() => getConfigTypeLabel(props.selectedType || props.recognitionResult?.suggestedType || props.initialType || ''))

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
  if (!open) closeExample()
})

onBeforeUnmount(() => closeExample())

function backToPaste() {
  closeExample()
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
  emit('clear')
}
</script>

<style scoped>
/* ── Phase transitions ── */
.phase {
  min-height: 0;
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
  padding: 14px 16px;
  border: 1.5px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.65;
  resize: vertical;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.paste-textarea:focus {
  outline: 0;
  border-color: var(--app-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--app-accent) 18%, transparent);
}

.paste-textarea::placeholder {
  color: var(--app-text-placeholder);
}

.paste-char-count {
  position: absolute;
  right: 12px;
  bottom: 10px;
  font-size: 11px;
  color: var(--app-text-placeholder);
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
  background: var(--app-surface-subtle);
  border: 1px solid color-mix(in srgb, var(--app-border) 50%, transparent);
  color: var(--app-text-primary);
  font-family: 'SF Mono', 'Menlo', 'Consolas', monospace;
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
  gap: 14px;
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.result-type-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: var(--app-radius-pill);
  font-size: 14px;
  font-weight: 600;
}

.result-type-badge.high {
  background: color-mix(in srgb, var(--app-success-soft) 50%, var(--app-surface));
  color: var(--app-success);
}

.result-type-badge.mid {
  background: color-mix(in srgb, var(--app-info-soft, #e8f2ff) 50%, var(--app-surface));
  color: var(--app-info);
}

.result-type-badge.low {
  background: color-mix(in srgb, var(--app-warning-soft, #fff7df) 50%, var(--app-surface));
  color: var(--app-warning);
}

.result-type-badge__score {
  font-size: 12px;
  font-weight: 500;
  opacity: 0.75;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  font-size: 12px;
  cursor: pointer;
}

.back-link:hover {
  color: var(--app-accent);
}

/* ── Confidence track ── */
.confidence-track {
  height: 4px;
  border-radius: 2px;
  background: var(--app-surface-subtle);
  overflow: hidden;
}

.confidence-track__fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  transition: width 0.4s ease;
}

.confidence-track__fill.high { background: var(--app-success); }
.confidence-track__fill.mid { background: var(--app-info); }
.confidence-track__fill.low { background: var(--app-warning); }

/* ── Fields grid ── */
.result-fields {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.field-card {
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.field-card__label {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.field-card__value {
  font-size: 13px;
  color: var(--app-text-primary);
  word-break: break-all;
  line-height: 1.45;
}

/* ── Candidates ── */
.candidates-section {
  display: grid;
  gap: 6px;
}

.section-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-placeholder);
  text-transform: uppercase;
  letter-spacing: 0.04em;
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
  height: 32px;
  padding: 0 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.candidate-pill:hover {
  border-color: var(--app-accent);
  color: var(--app-accent);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
  transform: translateY(-1px);
}

.candidate-pill.active {
  border-color: var(--app-accent);
  background: color-mix(in srgb, var(--app-accent-soft) 25%, var(--app-surface));
  color: var(--app-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--app-accent) 20%, transparent);
}

.candidate-pill__name {
  font-weight: 500;
}

.candidate-pill__score {
  font-size: 10px;
  opacity: 0.6;
  font-weight: 600;
}

.type-override {
  display: grid;
  gap: 6px;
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
  border-radius: var(--app-radius-pill);
  background: rgba(245, 158, 11, 0.1);
  color: var(--app-warning, #d97706);
  font-size: 11px;
  line-height: 1.4;
}

.leftovers {
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1.5;
  word-break: break-word;
}

/* ── Footer ── */
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
