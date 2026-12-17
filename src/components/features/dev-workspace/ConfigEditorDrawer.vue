<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="dialogTitle"
    placement="right"
    width="min(600px, 100vw)"
    :close-on-outside="false"
    :show-close-button="!saving"
  >
    <div class="modal-form">
      <div class="config-context">
        <span>{{ t('devWorkspace.currentGroupLabel', { name: currentGroupName }) }}</span>
        <div class="config-context-actions">
          <AppButton
            variant="secondary"
            size="sm"
            @click="aiPanelVisible = !aiPanelVisible"
          >
            <Sparkles :size="14" />
            <span>{{ t('devWorkspace.editorAi.toggleBtn') }}</span>
            <span v-if="!canUseAi" class="editor-ai-unconfigured-tag">{{ t('aiAssistant.unconfiguredTag') }}</span>
          </AppButton>
          <AppButton v-if="!isEditMode" variant="secondary" size="sm" @click="pasteDrawerVisible = true">
            <ClipboardPaste :size="14" />
            <span>{{ t('devWorkspace.pasteRecognition') }}</span>
          </AppButton>
        </div>
      </div>

      <EditorAiAssistantPanel
        v-if="aiPanelVisible"
        :form-data="formData"
        :is-edit-mode="isEditMode"
        :is-team-context="Boolean(props.isTeamContext)"
        @apply-patch="applyEditorAiPatch"
      />

      <FormField v-if="shouldChooseType" :label="t('devWorkspace.projectModule')" required orientation="vertical">
        <AppSelect v-model="formData.type" :options="configTypeSelectOptions" :placeholder="t('devWorkspace.selectConfigType')" />
      </FormField>

      <template v-if="currentTemplate">
        <DynamicConfigForm
          :model-value="formData"
          @update:modelValue="handleFormChange"
        />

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
      :is-team-context="Boolean(props.isTeamContext)"
      @update:recognition-result="setRecognitionResult"
      @paste="handlePasteCapture"
      @recognize="recognizePaste"
      @clear="clearPasteRecognition"
      @apply="applyRecognizedPaste"
      @back="resetRecognition"
      @openImport="handleOpenImport"
    />

    <template #footer>
      <div class="modal-actions">
        <AppButton variant="secondary" :disabled="saving || confirmingProviderChange" @click="dialogVisible = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" @click="handleSubmit" :disabled="saving || confirmingProviderChange || !formData.name || !formData.type">
        {{ saving ? t('devWorkspace.notes.saving') : submitLabel }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ConfigItem, ConfigType } from '@/stores/devWorkspace'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import DynamicConfigForm from './forms/DynamicConfigForm.vue'
import { ClipboardPaste, Sparkles } from 'lucide-vue-next'
import EditorAiAssistantPanel from './EditorAiAssistantPanel.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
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
  saving?: boolean
  groupName?: string
  isTeamContext?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'add', item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>): void
  (e: 'update', item: Partial<ConfigItem>): void
  (e: 'openImport'): void
}>()

const store = useDevWorkspaceStore()
const { t } = useI18n()
const confirmingProviderChange = ref(false)
const aiPanelVisible = ref(false)
const { canUseAi } = useAiProviders()

const isEditMode = computed(() => !!props.item)
const shouldChooseType = computed(() => !isEditMode.value && !props.initialType)
const dialogTitle = computed(() => isEditMode.value ? t('devWorkspace.editConfig') : t('devWorkspace.addConfig'))
const submitLabel = computed(() => isEditMode.value ? t('common.save') : t('devWorkspace.addConfig'))
const configTypeSelectOptions = computed(() => {
  return getConfigTypeOptions()
})

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (val) => { if (!props.saving && !confirmingProviderChange.value) emit('update:modelValue', val) },
})

const currentGroupName = computed(() => {
  if (props.groupName) return props.groupName
  if (store.currentWorkspaceScope === 'personal') return t('devWorkspace.personalSpace')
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
  setRecognitionResult,
} = usePasteRecognition({
  isEditMode: () => isEditMode.value,
  initialType: () => props.initialType || null,
})
type ConfigPayload = Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>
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

let suppressTypeReset = false

function applyRecognizedPaste() {
  if (!recognitionResult.value) {
    return
  }

  const targetType = (props.initialType || parsedTargetType.value || recognitionResult.value.suggestedType) as ConfigType
  const nextForm = buildConfigDraftFromParsedPaste(recognitionResult.value, targetType)
  const preservedTemplateId = formData.templateId
  const preservedCategoryId = formData.categoryId

  suppressTypeReset = true
  try {
    Object.assign(formData, nextForm, {
      type: targetType,
      ...(preservedTemplateId ? { templateId: preservedTemplateId } : {}),
      ...(preservedCategoryId ? { categoryId: preservedCategoryId } : {}),
    })
  } finally {
    void nextTick(() => {
      suppressTypeReset = false
    })
  }

  notificationService.success(t('devWorkspace.fillFromPasteSuccess', { type: getConfigTypeLabel(targetType) }))
  pasteDrawerVisible.value = false
}

function applyEditorAiPatch(patch: Record<string, unknown>, suggestedType?: ConfigType) {
  const preservedTemplateId = formData.templateId
  const preservedCategoryId = formData.categoryId
  const targetType = (!isEditMode.value && !formData.type && suggestedType) ? suggestedType : (formData.type as ConfigType | '')

  suppressTypeReset = true
  try {
    if (targetType && !formData.type) {
      Object.assign(formData, createDefaultForm(targetType), patch, {
        type: targetType,
        ...(preservedTemplateId ? { templateId: preservedTemplateId } : {}),
        ...(preservedCategoryId ? { categoryId: preservedCategoryId } : {}),
      })
    } else {
      Object.assign(formData, patch)
    }
  } finally {
    void nextTick(() => {
      suppressTypeReset = false
    })
  }
  notificationService.success(t('devWorkspace.editorAi.appliedToast'))
}

function handleOpenImport() {
  pasteDrawerVisible.value = false
  dialogVisible.value = false
  emit('openImport')
}

function applyNewConfigFormState() {
  suppressTypeReset = true
  try {
    resetForm()

    // Merge pre-filled data from paste recognition when it matches the active type
    if (
      props.initialFormData
      && (!props.initialType || !props.initialFormData.type || props.initialFormData.type === props.initialType)
    ) {
      Object.assign(formData, props.initialFormData)
    }
  } finally {
    void nextTick(() => {
      suppressTypeReset = false
    })
  }
}

watch(
  dialogVisible,
  (visible) => {
    if (!visible) {
      clearPasteRecognition()
      pasteDrawerVisible.value = false
      aiPanelVisible.value = false
      return
    }

    if (props.item) {
      hydrateForm(props.item)
      clearPasteRecognition()
      pasteDrawerVisible.value = false
      return
    }

    applyNewConfigFormState()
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

    applyNewConfigFormState()
  }
)

watch(
  () => formData.type,
  (type, previousType) => {
    if (suppressTypeReset || !type || type === previousType || props.item) {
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

async function handleSubmit() {
  if (props.saving || confirmingProviderChange.value) return
  const item = buildPayload()
  if (!item) {
    return
  }

  const previousProvider = props.item?.fields?.provider
  const previousMetadata = props.item?.fields?.metadata
  if (isEditMode.value && previousProvider && previousProvider !== item.fields.provider
    && previousMetadata && typeof previousMetadata === 'object' && Object.keys(previousMetadata).length > 0) {
    confirmingProviderChange.value = true
    let confirmed = false
    try {
      confirmed = await confirmDialogService.confirm({
        title: t('devWorkspace.dynamicForm.changeProviderTitle'),
        message: t('devWorkspace.dynamicForm.changeProviderMessage'),
        tone: 'danger',
        confirmLabel: t('common.confirm'),
        cancelLabel: t('common.cancel'),
      })
    } finally {
      confirmingProviderChange.value = false
    }
    if (!confirmed) return
  }

  if (isEditMode.value) {
    emit('update', item)
  } else {
    emit('add', item)
  }
}
</script>

<style scoped lang="scss">
.modal-form {
  --app-accent: var(--workspace-accent-ink);
  --app-accent-soft: var(--workspace-accent-soft);
  --app-focus-ring: var(--workspace-accent-line);
  padding: 0 2px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-4);
}

.config-context {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  border: 1px solid var(--workspace-accent-line);
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border-radius: var(--app-radius-md);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-base);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.config-context :deep(.app-button) {
  flex: none;
}

.config-context-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.editor-ai-unconfigured-tag {
  margin-left: 4px;
  padding: 1px 5px;
  border-radius: var(--app-radius-pill);
  background: var(--app-bg-muted);
  color: var(--app-text-muted);
  font-size: 10px;
}

.modal-actions {
  --app-accent: var(--workspace-action);
  --app-accent-strong: var(--workspace-action-hover);
  --app-text-inverse: #fff;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

</style>
