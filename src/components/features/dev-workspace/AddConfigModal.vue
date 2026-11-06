<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="dialogTitle"
    width="760px"
    :close-on-outside="false"
  >
    <div class="modal-form">
      <AppAlert
        :title="t('devWorkspace.currentGroupLabel', { name: currentGroupName })"
        type="info"
        class="current-group-alert"
      />

      <div v-if="!isEditMode" class="paste-entry-row">
        <AppButton variant="secondary" @click="pasteDrawerVisible = true">
          <ClipboardPaste :size="14" />
          <span>{{ t('devWorkspace.pasteRecognition') }}</span>
        </AppButton>
      </div>

      <FormField v-if="shouldChooseType" :label="t('devWorkspace.projectModule')" required orientation="vertical">
        <AppSelect v-model="formData.type" :options="configTypeSelectOptions" :placeholder="t('devWorkspace.selectConfigType')" />
      </FormField>

      <template v-if="currentTemplate">
        <DynamicConfigForm
          :model-value="formData"
          @update:modelValue="handleFormChange"
        />

        <div class="linked-doc-form">
          <FormField :label="t('devWorkspace.relatedDocumentLabel')" orientation="vertical">
            <div class="doc-search">
              <Search :size="16" />
              <input
                v-model="relatedDocQuery"
                type="search"
                :placeholder="t('devWorkspace.searchRelatedDocPlaceholder')"
                :aria-label="t('devWorkspace.searchRelatedDocAria')"
              />
              <button
                v-if="relatedDocQuery"
                class="doc-search-clear"
                type="button"
                :aria-label="t('devWorkspace.clearRelatedDocSearchAria')"
                @click="relatedDocQuery = ''"
              >
                <X :size="14" />
              </button>
            </div>
            <div v-if="filteredDocOptions.length > 0" class="doc-selector">
              <label
                v-for="doc in filteredDocOptions"
                :key="doc.id"
                class="doc-option"
                :class="{ active: isDocSelected(doc.id) }"
              >
                <input
                  :checked="isDocSelected(doc.id)"
                  type="checkbox"
                  @change="toggleRelatedDoc(doc.id)"
                />
                <span>{{ doc.label }}</span>
              </label>
            </div>
            <p v-else-if="docOptions.length > 0" class="doc-empty-state">{{ t('devWorkspace.noMatchingDocs') }}</p>
            <p v-else class="doc-empty-state">{{ t('devWorkspace.noRelatedDocs') }}</p>
          </FormField>
        </div>
      </template>

      <AppEmptyState v-else :description="t('devWorkspace.selectModuleFirst')" />
    </div>

    <PasteRecognitionDrawer
      v-model="pasteDrawerVisible"
      v-model:pasteText="pasteTextProxy"
      v-model:selectedType="parsedTargetType"
      :group-name="currentGroupName"
      :recognition-result="recognitionResult"
      :recognition-state="recognitionState"
      :initial-type="props.initialType"
      :type-options="configTypeSelectOptions"
      @paste="handlePasteCapture"
      @recognize="recognizePaste"
      @clear="clearPasteRecognition"
      @apply="applyRecognizedPaste"
      @back="resetRecognition"
      @openImport="handleOpenImport"
    />

    <template #footer>
      <div class="modal-actions">
        <AppButton variant="secondary" @click="dialogVisible = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" @click="handleSubmit" :disabled="!formData.name || !formData.type">
        {{ submitLabel }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ConfigItem, ConfigType } from '@/stores/devWorkspace'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'
import { useFilesStore } from '@/stores/files'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { notificationService } from '@/services/notification-service'
import DynamicConfigForm from './forms/DynamicConfigForm.vue'
import { ClipboardPaste, Search, X } from 'lucide-vue-next'
import {
  buildConfigPayload,
  getConfigTypeLabel,
  getConfigTypeOptions,
  createDefaultConfig,
} from './devWorkspaceSchema'
import {
  buildConfigDraftFromParsedPaste,
} from './paste-recognition'
import PasteRecognitionDrawer from './PasteRecognitionDrawer.vue'
import type { PlatformType } from '@/stores/devWorkspace'
import { usePasteRecognition } from './usePasteRecognition'
import { getConfigTemplate, getDefaultTemplateForFormType } from './templates'
import { validateTemplateDraft } from './templates/validation'

const props = defineProps<{
  modelValue: boolean
  item?: ConfigItem | null
  initialType?: ConfigItem['type'] | null
  initialFormData?: Record<string, any> | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'add', item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>): void
  (e: 'update', item: Partial<ConfigItem>): void
  (e: 'openImport'): void
}>()

const store = useDevWorkspaceStore()
const filesStore = useFilesStore()
const { t } = useI18n()

const isEditMode = computed(() => !!props.item)
const shouldChooseType = computed(() => !isEditMode.value && !props.initialType)
const dialogTitle = computed(() => isEditMode.value ? t('devWorkspace.editConfig') : t('devWorkspace.addConfig'))
const submitLabel = computed(() => isEditMode.value ? t('common.save') : t('devWorkspace.addConfig'))
const configTypeSelectOptions = computed(() => {
  return getConfigTypeOptions()
})

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
})

const currentGroupName = computed(() => {
  if (store.currentProjectId) {
    const project = store.meta?.projects.find((project) => project.id === store.currentProjectId)
    return project?.name || t('devWorkspace.unnamedProject')
  }

  return t('devWorkspace.selectProjectFirst')
})

const formData = reactive<Record<string, any>>(createDefaultForm())
const {
  pasteDrawerVisible,
  pasteTextProxy,
  recognitionResult,
  recognitionState,
  parsedTargetType,
  clearPasteRecognition,
  resetRecognition,
  handlePasteCapture,
  recognizePaste,
} = usePasteRecognition({
  isEditMode: () => isEditMode.value,
  initialType: () => props.initialType || null,
})
type ConfigPayload = Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>
const relatedDocQuery = ref('')
const docOptions = computed(() => filesStore.files
  .filter((file) => file.type === 'file' && !file.deletedAt)
  .map((file) => ({
    id: file.id,
    name: file.name,
    path: file.path || '',
    label: file.path || file.name,
    searchText: `${file.name} ${file.path || ''}`.toLowerCase(),
  })))

const filteredDocOptions = computed(() => {
  const query = relatedDocQuery.value.trim().toLowerCase()
  if (!query) {
    return docOptions.value
  }

  return docOptions.value.filter((doc) => doc.searchText.includes(query))
})

const currentTemplate = computed(() => {
  const type = formData.type as ConfigType | ''
  return getConfigTemplate(formData.templateId) || (type ? getDefaultTemplateForFormType(type) : undefined)
})

function replaceFormData(value: Record<string, any>) {
  for (const key of Object.keys(formData)) delete formData[key]
  Object.assign(formData, value)
}

function createDefaultForm(type: ConfigType | '' = '', platformType: PlatformType | null = null) {
  const defaults = createDefaultConfig(type)
  if (type === 'platform' && platformType) {
    defaults.platformType = platformType
  }
  return defaults
}

function resetForm() {
  const inferredType = props.initialType || ''
  replaceFormData(createDefaultForm(inferredType as ConfigType | ''))
}

function hydrateForm(item: ConfigItem) {
  const fields = item.fields || {}
  replaceFormData({
    ...createDefaultForm(item.type),
    ...item,
    ...Object.fromEntries(Object.entries(fields)),
  })
}

function handleFormChange(value: Record<string, any>) {
  Object.assign(formData, value)
}

function applyRecognizedPaste() {
  if (!recognitionResult.value) {
    return
  }

  const targetType = (props.initialType || parsedTargetType.value || recognitionResult.value.suggestedType) as ConfigType
  const nextForm = buildConfigDraftFromParsedPaste(recognitionResult.value, targetType)
  const preservedRelatedDocIds = Array.isArray(formData.relatedDocIds) ? [...formData.relatedDocIds] : []
  const preservedTemplateId = formData.templateId
  const preservedCategoryId = formData.categoryId

  Object.assign(formData, nextForm, {
    type: targetType,
    ...(preservedTemplateId ? { templateId: preservedTemplateId } : {}),
    ...(preservedCategoryId ? { categoryId: preservedCategoryId } : {}),
    relatedDocIds: preservedRelatedDocIds,
  })

  notificationService.success(t('devWorkspace.fillFromPasteSuccess', { type: getConfigTypeLabel(targetType) }))
  pasteDrawerVisible.value = false
}

function handleOpenImport() {
  pasteDrawerVisible.value = false
  dialogVisible.value = false
  emit('openImport')
}

watch(
  dialogVisible,
  (visible) => {
    if (!visible) {
      clearPasteRecognition()
      pasteDrawerVisible.value = false
      relatedDocQuery.value = ''
      return
    }

    if (props.item) {
      hydrateForm(props.item)
      clearPasteRecognition()
      pasteDrawerVisible.value = false
      return
    }

    resetForm()

    // Merge pre-filled data from paste recognition
    if (props.initialFormData) {
      Object.assign(formData, props.initialFormData)
    }

    clearPasteRecognition()
  },
  { immediate: true }
)

watch(
  () => props.initialType,
  (value) => {
    if (!dialogVisible.value || props.item || !value) {
      return
    }

    replaceFormData(createDefaultForm(value))
  }
)

watch(
  () => formData.type,
  (type, previousType) => {
    if (!type || type === previousType || props.item) {
      return
    }

    const selectedTemplate = getConfigTemplate(formData.templateId)
    if (selectedTemplate?.formType === type) {
      return
    }

    const nextForm = createDefaultForm(type as ConfigType)
    nextForm.name = formData.name || nextForm.name
    replaceFormData(nextForm)
  }
)

function buildPayload(): ConfigPayload | undefined {
  const validationError = validateTemplateDraft(formData)
  if (validationError) {
    notificationService.warning(validationError)
    return
  }
  return buildConfigPayload(formData) as ConfigPayload | undefined
}

function isDocSelected(docId: string) {
  return Array.isArray(formData.relatedDocIds) && formData.relatedDocIds.includes(docId)
}

function toggleRelatedDoc(docId: string) {
  const currentIds = Array.isArray(formData.relatedDocIds) ? [...formData.relatedDocIds] : []
  const nextIds = currentIds.includes(docId)
    ? currentIds.filter((id) => id !== docId)
    : [...currentIds, docId]

  formData.relatedDocIds = nextIds
}

function handleSubmit() {
  const item = buildPayload()
  if (!item) {
    return
  }

  if (isEditMode.value) {
    emit('update', item)
  } else {
    emit('add', item)
  }

  dialogVisible.value = false
}
</script>

<style scoped lang="scss">
.modal-form {
  padding: 0 8px;
  display: grid;
  gap: 18px;
}

.current-group-alert {
  margin-bottom: 4px;
}

.paste-entry-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

.paste-entry-row :deep(.app-button) {
  min-width: 0;
}

.linked-doc-form {
  margin-top: 8px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.doc-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--app-control-md);
  padding: 0 10px;
  margin-bottom: 8px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-muted);
  transition: border-color var(--app-motion-fast), box-shadow var(--app-motion-fast);
}

.doc-search:focus-within {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.doc-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
}

.doc-search input::placeholder {
  color: var(--app-text-placeholder);
}

.doc-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.doc-search-clear:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.doc-selector {
  display: grid;
  gap: 8px;
  max-height: 220px;
  padding: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-subtle);
  overflow-y: auto;
}

.doc-option {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--app-radius-md);
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.doc-option input {
  accent-color: var(--app-accent);
}

.doc-option.active,
.doc-option:hover {
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.doc-empty-state {
  margin: 0;
  padding: 12px 14px;
  border: 1px dashed var(--app-border);
  border-radius: var(--app-radius-lg);
  color: var(--app-text-muted);
}
</style>
