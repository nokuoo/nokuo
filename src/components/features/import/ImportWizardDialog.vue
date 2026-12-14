<template>
  <AppDialog
    :model-value="modelValue"
    @update:model-value="handleDialogVisibleChange"
    :title="dialogTitle"
    :description="dialogDescription"
    width="min(980px, calc(100vw - 32px))"
    :close-on-outside="!wizard.isProcessing"
    :z-index="1330"
  >
    <div class="import-wizard">
      <aside class="import-wizard__sidebar">
        <div class="import-scope">
          <span>{{ t('importWizard.scope.label') }}</span>
          <strong>{{ currentProjectName }}</strong>
          <p>{{ t(importTarget?.scope === 'personal' ? 'importWizard.scope.currentPersonal' : 'importWizard.scope.currentProject') }}</p>
        </div>

        <div class="import-wizard__steps" :aria-label="t('importWizard.steps.ariaLabel')">
          <button
            v-for="item in stepDefinitions"
            :key="item.value"
            type="button"
            class="import-wizard__step"
            :class="{ active: item.value === wizard.step, done: item.value < wizard.step, clickable: canGoToStep(item.value) }"
            :disabled="!canGoToStep(item.value)"
            @click="handleStepClick(item.value)"
          >
            <span>{{ item.value }}</span>
            <strong>{{ item.label }}</strong>
          </button>
        </div>

        <div class="import-side-note">
          <span>{{ t('importWizard.source.current') }}</span>
          <strong>{{ selectedSourceLabel }}</strong>
          <p>{{ wizard.fileName || selectedSourceHint }}</p>
        </div>
      </aside>

      <main class="import-wizard__main">
        <AppAlert v-if="!hasImportTarget" :title="t('importWizard.alerts.selectProjectFirst')" type="warning" />

        <template v-else>
          <section v-if="wizard.step === 1" class="wizard-panel source-grid">
            <button
              v-for="source in availableSources"
              :key="source.value"
              type="button"
              class="source-card"
              :class="{ active: wizard.source === source.value }"
              @click="selectSource(source.value)"
            >
              <span class="source-card__top">
                <span class="source-card__icon">
                  <component :is="source.icon" :size="18" />
                </span>
                <span class="source-card__badge">{{ source.badge }}</span>
                <CheckCircle2 v-if="wizard.source === source.value" class="source-card__check" :size="16" />
              </span>
              <span class="source-card__body">
                <strong>{{ source.label }}</strong>
                <p>{{ source.description }}</p>
              </span>
            </button>
          </section>

          <section v-else-if="wizard.step === 2" class="wizard-panel">
            <template v-if="wizard.source === 'official-template-xlsx' || wizard.source === 'official-template-csv'">
              <div class="template-import-layout">
                <div class="wizard-panel__header">
                  <div class="wizard-heading">
                    <span class="wizard-heading__icon">
                      <FileSpreadsheet :size="18" />
                    </span>
                    <div>
                      <h3>{{ t('importWizard.sources.officialTemplate.title') }}</h3>
                    </div>
                  </div>
                  <span class="template-locale-badge">{{ templateLocaleLabel }}{{ t('importWizard.template.localeSuffix') }}</span>
                </div>

                <section class="template-download-panel">
                  <div class="template-download-panel__text">
                    <strong>{{ t('importWizard.template.stepDownload') }}</strong>
                  </div>
                  <div class="template-download-panel__controls">
                    <FormField :label="t('importWizard.template.csvTemplateLabel')" orientation="vertical">
                      <AppSelect v-model="wizard.templateCsvTemplateId" :options="templateTypeOptions" />
                    </FormField>
                    <div class="template-download-buttons">
                      <AppButton variant="secondary" @click="handleDownloadTemplateXlsx">
                        <Download :size="14" />
                        {{ t('importWizard.template.downloadXlsx') }}
                      </AppButton>
                      <AppButton variant="secondary" @click="handleDownloadTemplateCsv">
                        <Download :size="14" />
                        {{ t('importWizard.template.downloadCsv') }}
                      </AppButton>
                    </div>
                  </div>
                </section>

                <section class="template-upload-panel">
                  <div class="template-upload-panel__text">
                    <strong>{{ t('importWizard.template.stepChooseFile') }}</strong>
                  </div>
                  <div class="file-picker-card">
                    <span class="file-picker-card__icon">
                      <UploadCloud :size="20" />
                    </span>
                    <div class="file-picker-card__body">
                      <strong>{{ wizard.fileName || t('importWizard.template.noTemplateFile') }}</strong>
                      <p>{{ wizard.fileName ? t('importWizard.template.fileReady') : t('importWizard.template.supportedFormats') }}</p>
                    </div>
                    <AppButton variant="primary" :disabled="wizard.isProcessing" @click="handleChooseOfficialFile">
                      <FileUp :size="14" />
                      {{ t('importWizard.template.chooseFile') }}
                    </AppButton>
                  </div>
                </section>
              </div>
            </template>

            <template v-else-if="wizard.source === 'password-csv'">
              <div class="wizard-panel__header">
                <div class="wizard-heading">
                    <span class="wizard-heading__icon">
                      <KeyRound :size="18" />
                    </span>
                    <div>
                      <h3>{{ t('importWizard.sources.password.title') }}</h3>
                    </div>
                  </div>
                </div>

              <div class="wizard-form-grid">
                <FormField :label="t('importWizard.source.label')" orientation="vertical">
                  <AppSelect v-model="wizard.passwordProvider" :options="passwordProviderOptions" />
                </FormField>
                <div class="file-picker-card">
                  <span class="file-picker-card__icon">
                    <UploadCloud :size="20" />
                  </span>
                  <div class="file-picker-card__body">
                    <strong>{{ wizard.fileName || t('importWizard.password.noFile') }}</strong>
                    <p>{{ wizard.fileName ? t('importWizard.password.fileReady') : t('importWizard.password.supportedProviders') }}</p>
                  </div>
                  <AppButton variant="primary" :disabled="wizard.isProcessing" @click="handleChoosePasswordFile">
                    <FileUp :size="14" />
                    {{ t('importWizard.password.chooseFile') }}
                  </AppButton>
                </div>
              </div>
            </template>

            <template v-else-if="wizard.source === 'structured-config-file'">
              <div class="wizard-panel__header">
                <div class="wizard-heading">
                  <span class="wizard-heading__icon"><FileJson :size="18" /></span>
                  <div><h3>{{ t('importWizard.sources.structured.title') }}</h3></div>
                </div>
              </div>
              <div class="file-picker-card">
                <span class="file-picker-card__icon"><UploadCloud :size="20" /></span>
                <div class="file-picker-card__body">
                  <strong>{{ wizard.fileName || t('importWizard.structured.noFile') }}</strong>
                  <p>{{ wizard.fileName ? t('importWizard.structured.fileReady') : t('importWizard.structured.supportedFormats') }}</p>
                </div>
                <AppButton variant="primary" :disabled="wizard.isProcessing" @click="handleChooseStructuredFile">
                  <FileUp :size="14" />{{ t('importWizard.structured.chooseFile') }}
                </AppButton>
              </div>
            </template>
          </section>

          <section v-else-if="wizard.step === 3" class="wizard-panel review-panel">
            <div class="review-summary">
              <div class="review-summary__stats">
                <div
                  v-for="stat in reviewStats"
                  :key="stat.id"
                  class="review-stat"
                  :class="`tone-${stat.tone}`"
                >
                  <span>{{ stat.label }}</span>
                  <strong>{{ stat.value }}</strong>
                </div>
              </div>
              <AppAlert
                v-if="hasUnresolvedDuplicates"
                :title="t('importWizard.alerts.unresolvedDuplicates')"
                type="warning"
              />
              <AppAlert
                v-else-if="wizard.reviewItems.length === 0"
                :title="t('importWizard.alerts.noImportableItems')"
                type="warning"
              />
              <div v-if="duplicateCount > 0" class="batch-actions">
                <span class="batch-actions__label">
                  <Zap :size="14" />
                  {{ t('importWizard.review.batchLabel', { count: duplicateCount }) }}
                </span>
                <div class="batch-actions__buttons">
                  <AppButton size="sm" variant="secondary" @click="applyBatchResolution('create')">{{ t('importWizard.review.batchCreate') }}</AppButton>
                  <AppButton v-if="strongDuplicateCount > 0" size="sm" variant="secondary" @click="applyBatchResolution('update')">{{ t('importWizard.review.batchUpdate') }}</AppButton>
                  <AppButton size="sm" variant="secondary" @click="applyBatchResolution('skip')">{{ t('importWizard.review.batchSkip') }}</AppButton>
                </div>
              </div>

              <div v-if="wizard.reviewItems.some((item) => Boolean(item.draft))" class="batch-actions ai-batch-bar">
                <span class="batch-actions__label">
                  <Sparkles :size="14" />
                  {{ t('importWizard.ai.toolbarLabel') }}
                </span>
                <div v-if="canUseAi" class="batch-actions__buttons">
                  <AppButton size="sm" variant="secondary" :disabled="aiBusy" @click="openAiClassifyConfirm">
                    <Loader2 v-if="aiBusy" :size="13" class="import-ai-spin" />
                    <Sparkles v-else :size="13" />
                    {{ aiBusy ? t('importWizard.ai.classifying') : t('importWizard.ai.classifyAction') }}
                  </AppButton>
                  <AppButton
                    v-if="aiSuggestions.size > 0"
                    size="sm"
                    variant="primary"
                    :disabled="aiBusy"
                    @click="applyAllAiSuggestions"
                  >
                    {{ t('importWizard.ai.applyAllAction', { count: aiSuggestions.size }) }}
                  </AppButton>
                </div>
                <div v-else class="batch-actions__buttons">
                  <span class="ai-batch-setup-hint">{{ t('aiAssistant.sceneHints.import') }}</span>
                  <AppButton size="sm" variant="secondary" @click="openAiSettings">
                    <Sparkles :size="13" />
                    {{ t('aiAssistant.configureShortBtn') }}
                  </AppButton>
                </div>
              </div>
            </div>

            <div class="review-groups">
              <section
                v-for="group in reviewGroups"
                :key="group.id"
                class="review-group"
                :class="`tone-${group.tone}`"
              >
                <div class="review-group__header">
                  <div class="review-group__title">
                    <span class="review-group__icon">
                      <component :is="group.icon" :size="16" />
                    </span>
                    <div>
                      <h3>{{ group.title }}</h3>
                      <p>{{ group.description }}</p>
                    </div>
                  </div>
                  <span>{{ t('importWizard.review.itemCount', { count: group.items.length }) }}</span>
                </div>

                <div class="review-list">
                  <article
                    v-for="item in group.items"
                    :key="item.id"
                    class="review-item"
                    :class="[`is-${item.status}`, item.duplicate ? `duplicate-${item.duplicate.kind}` : '']"
                  >
                    <div class="review-item__top">
                      <div>
                        <strong>{{ item.summary }}</strong>
                        <p>{{ item.sourceLabel }}</p>
                      </div>
                      <span class="review-item__status">{{ getStatusLabel(item) }}</span>
                    </div>

                    <div v-if="item.issues.length > 0" class="review-item__issues">
                      <div
                        v-for="issue in item.issues"
                        :key="`${item.id}-${issue.code}-${issue.message}`"
                        class="review-item__issue"
                        :class="`is-${issue.severity}`"
                      >
                        {{ issue.message }}
                      </div>
                    </div>

                    <div v-if="item.duplicate" class="review-item__duplicate">
                      <span>{{ item.duplicate.message }}</span>
                      <small>{{ t('importWizard.review.hitExisting', { itemName: item.duplicate.itemName }) }}</small>
                    </div>

                    <div v-if="item.previewFields.length > 0" class="review-item__fields">
                      <div
                        v-for="field in item.previewFields"
                        :key="`${item.id}-${field.key}`"
                        class="review-field"
                        :class="{ changed: field.changed, sensitive: field.sensitive }"
                      >
                        <div class="review-field__head">
                          <span class="review-field__label">{{ field.label }}</span>
                          <span v-if="field.changed" class="review-field__badge">{{ t('importWizard.review.changed') }}</span>
                          <span v-if="field.sensitive" class="review-field__badge is-sensitive">{{ t('importWizard.review.sensitive') }}</span>
                          <button
                            v-if="field.sensitive"
                            type="button"
                            class="review-field__toggle"
                            :title="isPreviewFieldRevealed(item, field) ? t('importWizard.review.hideSensitive') : t('importWizard.review.showSensitive')"
                            :aria-label="isPreviewFieldRevealed(item, field) ? t('importWizard.review.hideSensitive') : t('importWizard.review.showSensitive')"
                            @click="togglePreviewField(item, field)"
                          >
                            <EyeOff v-if="isPreviewFieldRevealed(item, field)" :size="14" />
                            <Eye v-else :size="14" />
                          </button>
                        </div>
                        <div class="review-field__values">
                          <span v-if="field.oldValue !== undefined" class="review-field__value is-old">
                            <small>{{ t('importWizard.review.old') }}</small>
                            <strong>{{ getPreviewFieldValue(item, field, 'old') }}</strong>
                          </span>
                          <span class="review-field__value is-new">
                            <small>{{ t('importWizard.review.imported') }}</small>
                            <strong>{{ getPreviewFieldValue(item, field, 'new') }}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div v-if="aiSuggestions.get(item.id)" class="ai-review-suggestion">
                      <div class="ai-review-suggestion__info">
                        <span class="ai-review-suggestion__badge">
                          <Sparkles :size="12" />
                          {{ t('importWizard.ai.suggestionBadge') }}
                        </span>
                        <span v-if="aiSuggestions.get(item.id)?.suggestedName">
                          {{ aiSuggestions.get(item.id)?.suggestedName }}
                        </span>
                        <span v-if="aiSuggestions.get(item.id)?.suggestedType" class="ai-review-chip">
                          {{ getConfigTypeLabel(aiSuggestions.get(item.id)!.suggestedType!) }}
                        </span>
                        <span v-if="aiSuggestions.get(item.id)?.environment" class="ai-review-chip">
                          {{ aiSuggestions.get(item.id)?.environment }}
                        </span>
                        <span
                          v-for="tag in aiSuggestions.get(item.id)?.tags || []"
                          :key="tag"
                          class="ai-review-chip"
                        >
                          #{{ tag }}
                        </span>
                      </div>
                      <div class="ai-review-suggestion__actions">
                        <AppButton size="sm" variant="primary" @click="applySingleAiSuggestion(item.id)">
                          {{ t('importWizard.ai.acceptOne') }}
                        </AppButton>
                        <AppButton size="sm" variant="ghost" @click="dismissAiSuggestion(item.id)">
                          {{ t('importWizard.ai.dismissOne') }}
                        </AppButton>
                      </div>
                    </div>

                    <div v-if="item.status === 'valid'" class="review-item__actions">
                      <span>{{ t('importWizard.review.resolutionLabel') }}</span>
                      <div class="resolution-buttons">
                        <AppButton
                          size="sm"
                          :variant="item.resolution === 'create' ? 'primary' : 'secondary'"
                          @click="setItemResolution(item, 'create')"
                        >
                          {{ t('importWizard.review.create') }}
                        </AppButton>
                        <AppButton
                          v-if="item.duplicate?.kind === 'strong'"
                          size="sm"
                          :variant="item.resolution === 'update' ? 'primary' : 'secondary'"
                          @click="setItemResolution(item, 'update')"
                        >
                          {{ t('importWizard.review.update') }}
                        </AppButton>
                        <AppButton
                          size="sm"
                          :variant="item.resolution === 'skip' ? 'primary' : 'secondary'"
                          @click="setItemResolution(item, 'skip')"
                        >
                          {{ t('importWizard.review.skip') }}
                        </AppButton>
                      </div>
                    </div>
                  </article>
                </div>
              </section>
            </div>
          </section>

          <section v-else-if="wizard.step === 4" class="wizard-panel result-panel">
            <div class="result-card">
              <span class="result-card__icon">
                <CheckCircle2 :size="22" />
              </span>
              <div>
                <h3>{{ t('importWizard.result.title') }}</h3>
                <p>{{ t('importWizard.result.description') }}</p>
              </div>
            </div>
            <div class="result-stats">
              <div class="review-stat tone-ready">
                <span>{{ t('importWizard.result.created') }}</span>
                <strong>{{ wizard.executionSummary?.created || 0 }}</strong>
              </div>
              <div class="review-stat tone-pending">
                <span>{{ t('importWizard.result.updated') }}</span>
                <strong>{{ wizard.executionSummary?.updated || 0 }}</strong>
              </div>
              <div class="review-stat tone-muted">
                <span>{{ t('importWizard.result.skipped') }}</span>
                <strong>{{ wizard.executionSummary?.skipped || 0 }}</strong>
              </div>
            </div>
          </section>
        </template>
      </main>

      <input
        ref="officialFileInput"
        class="import-wizard__file-input"
        type="file"
        accept=".xlsx,.csv"
        @change="handleOfficialFileChange"
      />
      <input
        ref="passwordFileInput"
        class="import-wizard__file-input"
        type="file"
        accept=".csv"
        @change="handlePasswordFileChange"
      />
      <input
        ref="structuredFileInput"
        class="import-wizard__file-input"
        type="file"
        accept=".env,.json,.yaml,.yml,.conf,.config"
        @change="handleStructuredFileChange"
      />
    </div>

    <template #footer>
      <div class="wizard-footer">
        <div v-if="wizard.step === 3" class="wizard-footer__meta">
          {{ t('importWizard.footer.plan', { createCount: plannedCreateCount, updateCount: plannedUpdateCount, skipCount: plannedSkipCount }) }}
        </div>
        <AppButton
          variant="secondary"
          :disabled="wizard.isProcessing"
          @click="handleBack"
        >
          {{ wizard.step === 1 ? t('common.cancel') : t('importWizard.footer.back') }}
        </AppButton>

        <AppButton
          v-if="wizard.step === 3"
          variant="primary"
          :disabled="!canSubmitReview || wizard.isProcessing"
          @click="handleSubmit"
        >
          {{ t('importWizard.footer.execute') }}
        </AppButton>

        <AppButton
          v-else-if="wizard.step === 4"
          variant="primary"
          @click="emit('update:modelValue', false)"
        >
          {{ t('importWizard.footer.done') }}
        </AppButton>
      </div>
    </template>
    <AiActionConfirmDialog
      v-model="aiConfirmOpen"
      :raw-payload="aiMetadataPayload"
      :title="t('importWizard.ai.confirmTitle')"
      :busy="aiBusy"
      :error="aiError"
      @confirm="runAiClassification"
    />
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleAlert,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileJson,
  FileUp,
  KeyRound,
  Loader2,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { getConfigTypeLabel } from '@/components/features/dev-workspace/devWorkspaceSchema'
import {
  applyAiSuggestionToReviewItem,
  buildSanitizedReviewMetadata,
  classifySanitizedBatchWithAi,
  type AiImportSuggestion,
} from './ai-review-classifier'
import { host } from '@/platform/host'
import { notificationService } from '@/services/notification-service'
import { useDevWorkspaceStore, type ConfigItem, type WorkspaceContext } from '@/stores/devWorkspace'
import {
  buildImportReviewItems,
  buildOfficialTemplateCsv,
  buildOfficialTemplateXlsxBase64,
  canSubmitImportReview,
  executeImportReviewItems,
  getOfficialTemplateCsvFileName,
  getOfficialTemplateXlsxFileName,
  normalizeOfficialTemplateLocale,
  getOfficialTemplateOptions,
  parseOfficialTemplateFile,
  parsePasswordCsvFile,
  parseStructuredConfigFile,
  type ImportDraft,
  type ImportExecutionSummary,
  type ImportPreviewField,
  type ImportReviewItem,
  type ImportSourceKind,
  type PasswordCsvProvider,
} from './index'

const props = withDefaults(defineProps<{
  modelValue: boolean
  presetSource?: ImportSourceKind | null
}>(), {
  presetSource: null,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'completed'): void
}>()

const store = useDevWorkspaceStore()
const { t, locale } = useI18n()

const officialFileInput = ref<HTMLInputElement | null>(null)
const passwordFileInput = ref<HTMLInputElement | null>(null)
const structuredFileInput = ref<HTMLInputElement | null>(null)
const revealedSensitiveFieldKeys = ref(new Set<string>())
const importTarget = ref<WorkspaceContext | null>(null)
const pendingCreateIds = new Map<string, string>()
const { canUseAi, openAiSettings, runAiOrConfirm } = useAiProviders()
const aiConfirmOpen = ref(false)
const aiBusy = ref(false)
const aiError = ref('')
const aiMetadataPayload = ref('')
const aiSuggestions = ref<Map<string, AiImportSuggestion>>(new Map())
type WizardStep = 1 | 2 | 3 | 4
const wizard = reactive({
  step: 1 as WizardStep,
  source: null as ImportSourceKind | null,
  templateCsvTemplateId: getOfficialTemplateOptions()[0]?.value || '',
  passwordProvider: 'auto' as PasswordCsvProvider | 'auto',
  fileName: '',
  reviewItems: [] as ImportReviewItem[],
  executionSummary: null as ImportExecutionSummary | null,
  isProcessing: false,
})

const stepDefinitions = computed(() => {
  return [
    { value: 1, label: t('importWizard.steps.selectSource') },
    { value: 2, label: t('importWizard.steps.readFile') },
    { value: 3, label: t('importWizard.steps.review') },
    { value: 4, label: t('importWizard.steps.result') },
  ] as const
})

const availableSources = computed(() => [
  {
    value: 'official-template-xlsx' as ImportSourceKind,
    label: t('importWizard.sources.officialTemplate.label'),
    description: t('importWizard.sources.officialTemplate.description'),
    badge: t('importWizard.sources.officialTemplate.badge'),
    icon: FileSpreadsheet,
  },
  {
    value: 'password-csv' as ImportSourceKind,
    label: t('importWizard.sources.password.label'),
    description: t('importWizard.sources.password.description'),
    badge: t('importWizard.sources.password.badge'),
    icon: KeyRound,
  },
  {
    value: 'structured-config-file' as ImportSourceKind,
    label: t('importWizard.sources.structured.label'),
    description: t('importWizard.sources.structured.description'),
    badge: t('importWizard.sources.structured.badge'),
    icon: FileJson,
  },
])

const templateTypeOptions = computed(() => getOfficialTemplateOptions())

const passwordProviderOptions = computed(() => [
  { label: t('importWizard.passwordProviders.auto'), value: 'auto' },
  { label: t('importWizard.passwordProviders.chrome'), value: 'chrome' },
  { label: t('importWizard.passwordProviders.bitwarden'), value: 'bitwarden' },
  { label: t('importWizard.passwordProviders.onePassword'), value: '1password' },
])

const dialogTitle = computed(() => {
  if (wizard.step === 1) return t('importWizard.dialog.title')
  if (wizard.source === 'structured-config-file') return t('importWizard.sources.structured.title')
  return wizard.source === 'password-csv' ? t('importWizard.sources.password.title') : t('importWizard.sources.officialTemplate.title')
})

const dialogDescription = computed(() => {
  if (wizard.step === 1) {
    return t('importWizard.dialog.chooseSource')
  }

  if (wizard.source === 'password-csv') {
    return t('importWizard.dialog.passwordPreview')
  }
  if (wizard.source === 'structured-config-file') return t('importWizard.dialog.structuredPreview')
  return t('importWizard.dialog.templatePreview')
})

const hasImportTarget = computed(() => Boolean(importTarget.value?.workspaceId))
const targetProjectItems = computed(() => {
  if (importTarget.value?.scope === 'personal') return store.workspaceData?.personalItems || []
  if (!importTarget.value?.projectId) return [] as ConfigItem[]
  return store.workspaceData?.projectItems[importTarget.value.projectId] || []
})
const pendingDuplicateCount = computed(() => wizard.reviewItems.filter(isPendingStrongDuplicate).length)
const readyCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'valid' && !isPendingStrongDuplicate(item)).length)
const invalidCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'invalid').length)
const unsupportedCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'unsupported').length)
const hasUnresolvedDuplicates = computed(() => wizard.reviewItems.some(isPendingStrongDuplicate))
const canSubmitReview = computed(() => canSubmitImportReview(wizard.reviewItems))
const currentProjectName = computed(() => {
  if (importTarget.value?.scope === 'personal') return t('importWizard.scope.personalName')
  if (!importTarget.value?.projectId) return t('importWizard.project.notSelected')
  return store.projectSpace?.projects.find((project) => project.id === importTarget.value?.projectId)?.name || t('importWizard.project.unnamed')
})
const selectedSourceLabel = computed(() => {
  return availableSources.value.find((source) => source.value === wizard.source)?.label || t('importWizard.selection.notSelected')
})
const selectedSourceHint = computed(() => {
  if (!wizard.source) return t('importWizard.selection.notSelected')
  if (wizard.source === 'password-csv') return t('importWizard.selection.waitPasswordCsv')
  if (wizard.source === 'structured-config-file') return t('importWizard.selection.waitStructuredFile')
  return t('importWizard.selection.waitTemplateFile')
})
const templateLocale = computed(() => normalizeOfficialTemplateLocale(String(locale.value)))
const templateLocaleLabel = computed(() => templateLocale.value === 'zh-CN' ? t('importWizard.locales.zhCn') : t('importWizard.locales.enUs'))
const plannedCreateCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'valid' && item.resolution === 'create').length)
const plannedUpdateCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'valid' && item.resolution === 'update').length)
const plannedSkipCount = computed(() => wizard.reviewItems.filter((item) => item.status !== 'valid' || item.resolution === 'skip').length)
const duplicateCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'valid' && item.duplicate).length)
const strongDuplicateCount = computed(() => wizard.reviewItems.filter((item) => item.status === 'valid' && item.duplicate?.kind === 'strong').length)
const reviewStats = computed(() => [
  { id: 'total', label: t('importWizard.review.total'), value: wizard.reviewItems.length, tone: 'muted' },
  { id: 'ready', label: t('importWizard.review.ready'), value: readyCount.value, tone: 'ready' },
  { id: 'pending', label: t('importWizard.review.pending'), value: pendingDuplicateCount.value, tone: 'pending' },
  { id: 'invalid', label: t('importWizard.review.invalid'), value: invalidCount.value, tone: 'invalid' },
  { id: 'unsupported', label: t('importWizard.review.unsupported'), value: unsupportedCount.value, tone: 'unsupported' },
])
const reviewGroups = computed(() => {
  const groups = [
    {
      id: 'pending-duplicates',
      title: t('importWizard.review.groups.pending.title'),
      description: t('importWizard.review.groups.pending.description'),
      items: wizard.reviewItems.filter(isPendingStrongDuplicate),
      tone: 'pending',
      icon: AlertTriangle,
    },
    {
      id: 'ready',
      title: t('importWizard.review.groups.ready.title'),
      description: t('importWizard.review.groups.ready.description'),
      items: wizard.reviewItems.filter((item) => item.status === 'valid' && !isPendingStrongDuplicate(item)),
      tone: 'ready',
      icon: CheckCircle2,
    },
    {
      id: 'invalid',
      title: t('importWizard.review.groups.invalid.title'),
      description: t('importWizard.review.groups.invalid.description'),
      items: wizard.reviewItems.filter((item) => item.status === 'invalid'),
      tone: 'invalid',
      icon: CircleAlert,
    },
    {
      id: 'unsupported',
      title: t('importWizard.review.groups.unsupported.title'),
      description: t('importWizard.review.groups.unsupported.description'),
      items: wizard.reviewItems.filter((item) => item.status === 'unsupported'),
      tone: 'unsupported',
      icon: Ban,
    },
  ]

  return groups.filter((group) => group.items.length > 0)
})

watch(() => props.modelValue, (visible) => {
  if (visible) {
    importTarget.value = { ...store.getCurrentWorkspaceContext() }
    resetWizard()
  }
})

function handleDialogVisibleChange(value: boolean) {
  if (!wizard.isProcessing) {
    emit('update:modelValue', value)
  }
}

function resetWizard() {
  wizard.step = props.presetSource ? 2 : 1
  wizard.source = props.presetSource || null
  wizard.templateCsvTemplateId = getOfficialTemplateOptions()[0]?.value || ''
  wizard.passwordProvider = 'auto'
  resetImportState()
}

function selectSource(source: ImportSourceKind) {
  if (source === 'workspace-package') return
  wizard.source = source
  wizard.step = 2
  resetImportState()
}

function handleBack() {
  if (wizard.step === 1) {
    emit('update:modelValue', false)
    return
  }

  if (wizard.step === 4) {
    wizard.step = 3
    return
  }

  if (wizard.step === 3) {
    wizard.step = 2
    return
  }

  wizard.step = 1
  resetImportState()
}

function canGoToStep(step: WizardStep) {
  return !wizard.isProcessing && step < wizard.step
}

function handleStepClick(step: WizardStep) {
  if (!canGoToStep(step)) return
  wizard.step = step
  if (step === 1) {
    resetImportState()
  }
}

async function handleDownloadTemplateXlsx() {
  try {
    const contentBase64 = await buildOfficialTemplateXlsxBase64(templateLocale.value)
    await host.dialog.exportBinaryFileBase64(contentBase64, getOfficialTemplateXlsxFileName(templateLocale.value))
    notificationService.success(t('importWizard.notifications.xlsxExported'))
  } catch (error) {
    const message = error instanceof Error ? error.message : t('importWizard.notifications.templateExportFailed')
    if (!message.includes('canceled')) {
      notificationService.error(message)
    }
  }
}

async function handleDownloadTemplateCsv() {
  try {
    const content = buildOfficialTemplateCsv(wizard.templateCsvTemplateId, templateLocale.value)
    await host.dialog.exportFile(content, getOfficialTemplateCsvFileName(wizard.templateCsvTemplateId, templateLocale.value))
    notificationService.success(t('importWizard.notifications.csvExported'))
  } catch (error) {
    const message = error instanceof Error ? error.message : t('importWizard.notifications.templateExportFailed')
    if (!message.includes('canceled')) {
      notificationService.error(message)
    }
  }
}

function handleChooseOfficialFile() {
  officialFileInput.value?.click()
}

function handleChoosePasswordFile() {
  passwordFileInput.value?.click()
}

function handleChooseStructuredFile() {
  structuredFileInput.value?.click()
}

async function handleOfficialFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !hasImportTarget.value) return

  wizard.fileName = file.name
  await parseIntoReview(async () => parseOfficialTemplateFile(file, wizard.templateCsvTemplateId))
}

async function handlePasswordFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !hasImportTarget.value) return

  wizard.fileName = file.name
  await parseIntoReview(async () => parsePasswordCsvFile(file, wizard.passwordProvider === 'auto' ? null : wizard.passwordProvider))
}

async function handleStructuredFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !hasImportTarget.value) return

  wizard.fileName = file.name
  await parseIntoReview(() => parseStructuredConfigFile(file))
}

async function parseIntoReview(loader: () => Promise<ImportDraft[]>) {
  wizard.isProcessing = true
  wizard.reviewItems = []
  wizard.executionSummary = null
  revealedSensitiveFieldKeys.value = new Set()
  try {
    const drafts = await loader()
    wizard.reviewItems = buildImportReviewItems(drafts, targetProjectItems.value)
    pendingCreateIds.clear()
    for (const item of wizard.reviewItems) pendingCreateIds.set(item.id, crypto.randomUUID())
    wizard.step = 3
  } catch (error) {
    notificationService.error(error instanceof Error ? error.message : t('importWizard.notifications.parseFailed'))
  } finally {
    wizard.isProcessing = false
  }
}

function resetImportState() {
  wizard.fileName = ''
  wizard.reviewItems = []
  wizard.executionSummary = null
  revealedSensitiveFieldKeys.value = new Set()
  pendingCreateIds.clear()
  aiSuggestions.value = new Map()
  aiError.value = ''
}

function openAiClassifyConfirm() {
  aiError.value = ''
  aiMetadataPayload.value = buildSanitizedReviewMetadata(wizard.reviewItems)
  runAiOrConfirm(aiMetadataPayload.value, () => { aiConfirmOpen.value = true }, runAiClassification)
}

async function runAiClassification(payload: AiConfirmPayload) {
  aiError.value = ''
  aiBusy.value = true
  try {
    const resultByIndex = await classifySanitizedBatchWithAi({
      rawMetadataJson: aiMetadataPayload.value,
      provider: payload.provider,
      apiKey: payload.apiKey,
      preparedRedaction: payload.redaction,
    })
    const nextMap = new Map<string, AiImportSuggestion>()
    for (const [idx, suggestion] of resultByIndex.entries()) {
      const targetItem = wizard.reviewItems[idx]
      if (targetItem) {
        nextMap.set(targetItem.id, suggestion)
      }
    }
    aiSuggestions.value = nextMap
    aiConfirmOpen.value = false
    if (nextMap.size === 0) {
      notificationService.info(t('importWizard.ai.noSuggestions'))
    }
  } catch (err) {
    aiError.value = err instanceof Error ? err.message : String(err)
    if (!aiConfirmOpen.value) {
      notificationService.error(aiError.value)
    }
  } finally {
    aiBusy.value = false
  }
}

function applySingleAiSuggestion(itemId: string) {
  const suggestion = aiSuggestions.value.get(itemId)
  if (!suggestion) return
  const index = wizard.reviewItems.findIndex((entry) => entry.id === itemId)
  if (index === -1) return
  const updated = applyAiSuggestionToReviewItem(
    wizard.reviewItems[index],
    suggestion,
    targetProjectItems.value,
  )
  wizard.reviewItems.splice(index, 1, updated)
  const next = new Map(aiSuggestions.value)
  next.delete(itemId)
  aiSuggestions.value = next
}

function dismissAiSuggestion(itemId: string) {
  const next = new Map(aiSuggestions.value)
  next.delete(itemId)
  aiSuggestions.value = next
}

function applyAllAiSuggestions() {
  const currentMap = new Map(aiSuggestions.value)
  wizard.reviewItems = wizard.reviewItems.map((entry) => {
    const suggestion = currentMap.get(entry.id)
    if (!suggestion) return entry
    return applyAiSuggestionToReviewItem(entry, suggestion, targetProjectItems.value)
  })
  aiSuggestions.value = new Map()
  notificationService.success(t('importWizard.ai.appliedAllToast'))
}

function setItemResolution(item: ImportReviewItem, resolution: 'create' | 'update' | 'skip') {
  item.resolution = resolution
  item.targetItemId = resolution === 'update'
    ? item.duplicate?.existingItem.id || item.targetItemId
    : null
}

function applyBatchResolution(resolution: 'create' | 'update' | 'skip') {
  for (const item of wizard.reviewItems) {
    if (item.status !== 'valid' || !item.duplicate) continue
    if (resolution === 'update' && item.duplicate.kind !== 'strong') continue
    setItemResolution(item, resolution)
  }
}

function getStatusLabel(item: ImportReviewItem) {
  if (item.status === 'unsupported') return t('importWizard.review.status.unsupported')
  if (item.status === 'invalid') return t('importWizard.review.status.invalid')
  if (item.duplicate?.kind === 'strong' && item.resolution === null) return t('importWizard.review.status.pendingDecision')
  if (item.resolution === 'skip') return t('importWizard.review.status.willSkip')
  if (item.resolution === 'update') return t('importWizard.review.status.willUpdate')
  return t('importWizard.review.status.ready')
}

async function handleSubmit() {
  const target = importTarget.value
  if (!target || !hasImportTarget.value || !canSubmitReview.value) return

  wizard.isProcessing = true
  try {
    wizard.executionSummary = await executeImportReviewItems(target.projectId || '', wizard.reviewItems, {
      addProjectItems: (_projectId, items) => {
        const ids = wizard.reviewItems
          .filter((item) => item.status === 'valid' && item.resolution === 'create' && item.draft)
          .map((item) => pendingCreateIds.get(item.id)!)
        return store.addItemsToWorkspace(target, items, ids)
      },
      updateProjectItem: (_projectId, itemId, updates) => store.updateItemInWorkspace(target, itemId, updates),
    })
    emit('completed')
    wizard.step = 4
  } catch (error) {
    notificationService.error(t('importWizard.notifications.importPartiallyFailed', {
      error: error instanceof Error ? error.message : t('importWizard.notifications.importFailed'),
    }))
  } finally {
    wizard.isProcessing = false
  }
}

function isPendingStrongDuplicate(item: ImportReviewItem) {
  return item.status === 'valid' && item.duplicate?.kind === 'strong' && item.resolution === null
}

function previewFieldKey(item: ImportReviewItem, field: ImportPreviewField) {
  return `${item.id}:${field.key}`
}

function isPreviewFieldRevealed(item: ImportReviewItem, field: ImportPreviewField) {
  return revealedSensitiveFieldKeys.value.has(previewFieldKey(item, field))
}

function togglePreviewField(item: ImportReviewItem, field: ImportPreviewField) {
  const key = previewFieldKey(item, field)
  const next = new Set(revealedSensitiveFieldKeys.value)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  revealedSensitiveFieldKeys.value = next
}

function getPreviewFieldValue(
  item: ImportReviewItem,
  field: ImportPreviewField,
  side: 'old' | 'new',
) {
  const value = side === 'old' ? field.oldValue : field.newValue
  if (value === undefined) return '-'
  if (!value) return t('importWizard.review.empty')
  if (field.sensitive && !isPreviewFieldRevealed(item, field)) return '••••••••'
  return value
}

watch(
  () => wizard.templateCsvTemplateId,
  () => {
    if (wizard.source !== 'official-template-xlsx' && wizard.source !== 'official-template-csv') return
    if (!wizard.fileName && wizard.reviewItems.length === 0) return
    resetImportState()
  },
)

watch(
  () => wizard.passwordProvider,
  () => {
    if (wizard.source !== 'password-csv') return
    if (!wizard.fileName && wizard.reviewItems.length === 0) return
    resetImportState()
  },
)
</script>

<style scoped lang="scss">
.import-wizard {
  display: grid;
  grid-template-columns: 188px minmax(0, 1fr);
  gap: 14px;
  min-height: min(520px, calc(100vh - 190px));
}

.import-wizard__sidebar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: var(--app-space-3);
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-lg);
  background: var(--workspace-sidebar);
}

.import-wizard__main {
  display: grid;
  align-content: flex-start;
  gap: 14px;
  min-width: 0;
}

.import-scope,
.import-side-note {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding: 4px 6px;
}

.import-scope span,
.import-side-note span {
  color: var(--app-text-muted);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.import-scope strong,
.import-side-note strong {
  min-width: 0;
  color: var(--app-text-primary);
  font-size: 13px;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-scope p,
.import-side-note p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.import-wizard__steps {
  display: grid;
  gap: 2px;
}

.import-wizard__step {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  align-items: center;
  gap: 7px;
  min-height: 34px;
  padding: 5px 6px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-muted);
  text-align: left;
  cursor: default;
}

.import-wizard__step.clickable {
  cursor: pointer;
}

.import-wizard__step.clickable:hover {
  background: var(--app-surface-subtle);
}

.import-wizard__step:disabled {
  opacity: 1;
}

.import-wizard__step span {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--app-surface-subtle);
  color: inherit;
  font-size: 12px;
  font-weight: 700;
}

.import-wizard__step strong {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-wizard__step.active {
  background: var(--app-surface);
  box-shadow: inset 0 0 0 1px var(--workspace-accent-line);
}

.import-wizard__step.active,
.import-wizard__step.done {
  color: var(--app-text-primary);
}

.import-wizard__step.active span,
.import-wizard__step.done span {
  background: var(--app-accent);
  color: var(--app-text-inverse);
}

.wizard-panel {
  display: grid;
  gap: 12px;
  min-width: 0;
}

.source-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.source-card {
  display: grid;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  text-align: left;
  cursor: pointer;
}

.source-card.active {
  border-color: var(--app-accent);
  background: color-mix(in srgb, var(--app-accent-soft) 75%, var(--app-surface));
}

.source-card__top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.source-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-accent-soft) 58%, var(--app-surface));
  color: var(--app-accent);
}

.source-card__badge {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0 8px;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-muted);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.source-card__check {
  margin-left: auto;
  color: var(--app-accent);
}

.source-card__body {
  display: grid;
  gap: 6px;
}

.source-card strong {
  color: var(--app-text-primary);
}

.source-card p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.wizard-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.wizard-heading {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.wizard-heading__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-accent-soft) 62%, var(--app-surface));
  color: var(--app-accent);
}

.wizard-panel__header h3 {
  margin: 0;
  font-size: 15px;
  color: var(--app-text-primary);
}

.wizard-panel__header p,
.wizard-hint {
  margin: 6px 0 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.wizard-panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.template-import-layout {
  display: grid;
  gap: 12px;
}

.template-locale-badge {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.template-download-panel,
.template-upload-panel {
  display: grid;
  grid-template-columns: 128px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
}

.template-download-panel__text,
.template-upload-panel__text {
  display: grid;
  gap: 2px;
}

.template-download-panel__text strong,
.template-upload-panel__text strong {
  color: var(--app-text-primary);
  font-size: 14px;
}

.template-download-panel__text p,
.template-upload-panel__text p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.template-download-panel__controls {
  display: grid;
  grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
  align-items: end;
  gap: 12px;
}

.template-download-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-start;
}

.wizard-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: stretch;
}

.file-picker-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  min-height: 72px;
  padding: 12px;
  border: 1px dashed color-mix(in srgb, var(--app-border-strong) 64%, var(--app-border));
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface-subtle) 62%, var(--app-surface));
}

.file-picker-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
}

.file-picker-card__body {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.file-picker-card__body strong {
  color: var(--app-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-picker-card__body p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.review-panel {
  gap: 12px;
}

.review-summary {
  display: grid;
  gap: 10px;
}

.review-summary__stats,
.result-stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.review-stat {
  display: grid;
  gap: 4px;
  min-height: 62px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
}

.review-stat span {
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1;
}

.review-stat strong {
  color: var(--app-text-primary);
  font-size: 20px;
  line-height: 1.1;
}

.batch-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-alt, var(--app-surface));
}

.batch-actions__label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--app-text-secondary, var(--app-text-muted));
  white-space: nowrap;
}

.batch-actions__buttons {
  display: flex;
  gap: 6px;
}

.review-stat.tone-ready {
  border-color: color-mix(in srgb, var(--app-success) 28%, var(--app-border));
}

.review-stat.tone-ready strong {
  color: var(--app-success);
}

.review-stat.tone-pending {
  border-color: color-mix(in srgb, var(--app-accent) 30%, var(--app-border));
}

.review-stat.tone-pending strong {
  color: var(--app-accent);
}

.review-stat.tone-invalid {
  border-color: color-mix(in srgb, var(--app-danger) 30%, var(--app-border));
}

.review-stat.tone-invalid strong {
  color: var(--app-danger);
}

.review-stat.tone-unsupported strong,
.review-stat.tone-muted strong {
  color: var(--app-text-secondary);
}

.review-groups {
  display: grid;
  gap: 12px;
  max-height: min(430px, calc(100vh - 390px));
  overflow-y: auto;
  padding-right: 4px;
}

.review-group {
  display: grid;
  gap: 10px;
}

.review-group__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface-subtle) 76%, var(--app-surface));
}

.review-group.tone-pending .review-group__header {
  border-color: color-mix(in srgb, var(--app-accent) 26%, var(--app-border));
}

.review-group.tone-invalid .review-group__header {
  border-color: color-mix(in srgb, var(--app-danger) 28%, var(--app-border));
}

.review-group.tone-unsupported .review-group__header {
  border-color: color-mix(in srgb, var(--app-warning) 28%, var(--app-border));
}

.review-group__title {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.review-group__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
}

.review-group.tone-ready .review-group__icon {
  color: var(--app-success);
}

.review-group.tone-pending .review-group__icon {
  color: var(--app-accent);
}

.review-group.tone-invalid .review-group__icon {
  color: var(--app-danger);
}

.review-group.tone-unsupported .review-group__icon {
  color: var(--app-warning);
}

.review-group__header h3 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: 13px;
}

.review-group__header p {
  margin: 4px 0 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.review-group__header span {
  color: var(--app-text-muted);
  font-size: 12px;
  white-space: nowrap;
}

.review-list {
  display: grid;
  gap: 12px;
}

.review-item {
  display: grid;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
}

.review-item.is-invalid {
  border-color: color-mix(in srgb, var(--app-danger) 55%, var(--app-border));
}

.review-item.is-unsupported {
  border-color: color-mix(in srgb, var(--app-warning) 55%, var(--app-border));
}

.review-item.duplicate-strong {
  border-color: color-mix(in srgb, var(--app-accent) 45%, var(--app-border));
}

.review-item__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.review-item__top strong {
  color: var(--app-text-primary);
}

.review-item__top p {
  margin: 4px 0 0;
  color: var(--app-text-secondary);
  font-size: 12px;
}

.review-item__status {
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.review-item__issues {
  display: grid;
  gap: 6px;
}

.review-item__issue {
  padding: 8px 10px;
  border-radius: var(--app-radius-md);
  font-size: 12px;
  line-height: 1.5;
}

.review-item__issue.is-error {
  background: color-mix(in srgb, var(--app-danger-soft, #fdeaea) 78%, var(--app-surface));
  color: var(--app-danger);
}

.review-item__issue.is-warning,
.review-item__duplicate {
  background: color-mix(in srgb, var(--app-warning-soft, #fff7df) 78%, var(--app-surface));
  color: var(--app-warning);
}

.review-item__duplicate {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border-radius: var(--app-radius-md);
  font-size: 12px;
}

.review-item__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.review-field {
  display: grid;
  gap: 8px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 70%, transparent);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface-subtle) 74%, var(--app-surface));
  font-size: 12px;
}

.review-field.changed {
  border-color: color-mix(in srgb, var(--app-accent) 24%, var(--app-border-soft));
}

.review-field__head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.review-field__label {
  color: var(--app-text-muted);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.review-field__badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-accent-soft) 72%, var(--app-surface));
  color: var(--app-accent);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.review-field__badge.is-sensitive {
  background: color-mix(in srgb, var(--app-warning-soft, #fff7df) 74%, var(--app-surface));
  color: var(--app-warning);
}

.review-field__values {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.review-field__value {
  display: grid;
  gap: 3px;
  min-width: 0;
  color: var(--app-text-secondary);
}

.review-field__value small {
  color: var(--app-text-muted);
  font-size: 11px;
  line-height: 1;
}

.review-field__value strong {
  color: var(--app-text-secondary);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.review-field__value.is-new strong {
  color: var(--app-text-primary);
}

.review-field__toggle {
  margin-left: auto;
  flex: 0 0 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  cursor: pointer;
}

.review-field__toggle:hover {
  color: var(--app-text-primary);
  border-color: var(--app-border-strong);
}

.review-item__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.review-item__actions span {
  color: var(--app-text-secondary);
  font-size: 12px;
}

.resolution-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.result-panel {
  min-height: 180px;
  align-content: flex-start;
}

.result-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid color-mix(in srgb, var(--app-success) 28%, var(--app-border));
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-success-soft) 60%, var(--app-surface));
}

.result-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-success);
}

.result-card h3 {
  margin: 0 0 4px;
  color: var(--app-text-primary);
  font-size: 16px;
}

.result-card p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.result-stats {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.wizard-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wizard-footer__meta {
  margin-right: auto;
  color: var(--app-text-secondary);
  font-size: 12px;
}

.import-wizard__file-input {
  display: none;
}

@media (max-width: 900px) {
  .import-wizard {
    grid-template-columns: 1fr;
    min-height: auto;
  }

  .import-wizard__sidebar {
    padding: 10px;
  }

  .import-wizard__steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .import-wizard__step {
    grid-template-columns: 1fr;
    justify-items: center;
    text-align: center;
  }

  .import-side-note {
    display: none;
  }

  .source-grid,
  .wizard-form-grid,
  .template-download-panel,
  .template-upload-panel,
  .template-download-panel__controls,
  .file-picker-card,
  .review-summary__stats,
  .result-stats,
  .import-wizard__steps,
  .review-item__fields {
    grid-template-columns: 1fr;
  }

  .wizard-panel__header,
  .review-group__header,
  .review-item__top,
  .review-item__actions {
    flex-direction: column;
    align-items: stretch;
  }

  .file-picker-card {
    align-items: stretch;
  }

  .review-field__values {
    grid-template-columns: 1fr;
  }

  .wizard-footer {
    align-items: stretch;
    flex-direction: column;
  }

  .wizard-footer__meta {
    margin-right: 0;
  }
}

.ai-batch-bar {
  border-color: color-mix(in srgb, var(--app-accent) 30%, var(--app-border-soft));
}

.ai-batch-setup-hint {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.ai-review-suggestion {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--app-radius-md);
  border: 1px dashed color-mix(in srgb, var(--app-accent) 45%, var(--app-border));
  background: color-mix(in srgb, var(--app-accent-soft) 18%, var(--app-surface));
}

.ai-review-suggestion__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
}

.ai-review-suggestion__badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  color: var(--app-accent);
}

.ai-review-chip {
  padding: 1px 7px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  font-size: 11px;
  color: var(--app-text-secondary);
}

.ai-review-suggestion__actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.import-ai-spin {
  animation: import-ai-spin 1s linear infinite;
}

@keyframes import-ai-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
