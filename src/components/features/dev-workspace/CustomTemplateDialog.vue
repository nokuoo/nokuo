<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="editingTemplate ? t('devWorkspace.customTemplate.editTitle') : t('devWorkspace.customTemplate.newTitle')"
    width="720px"
    :close-on-outside="false"
    :z-index="1230"
  >
    <div class="template-form">
      <CustomTemplateAiPanel
        v-if="dialogVisible && !editingTemplate"
        :is-team-context="Boolean(isTeamContext)"
        :has-input="Boolean(form.name || form.description || tagText || form.fields.length || form.categoryId !== 'credentials' || form.formType !== 'apikey')"
        @apply="applySuggestion"
      />
      <div class="base-grid">
        <FormField :label="t('devWorkspace.customTemplate.templateName')" required>
          <Input v-model="form.name" :placeholder="t('devWorkspace.customTemplate.templateNamePlaceholder')" />
        </FormField>
        <FormField :label="t('devWorkspace.customTemplate.category')" required>
          <AppSelect v-model="form.categoryId" :options="categoryOptions" />
        </FormField>
        <FormField :label="t('devWorkspace.customTemplate.dataType')" required>
          <AppSelect v-model="form.formType" :options="formTypeOptions" />
        </FormField>
        <FormField :label="t('devWorkspace.customTemplate.tagSearch')">
          <Input v-model="tagText" :placeholder="t('devWorkspace.customTemplate.tagSearchPlaceholder')" />
        </FormField>
      </div>

      <FormField :label="t('devWorkspace.customTemplate.description')">
        <Input v-model="form.description" :placeholder="t('devWorkspace.customTemplate.descriptionPlaceholder')" />
      </FormField>

      <div class="field-section">
        <div class="field-section__header">
          <div>
            <strong>{{ t('devWorkspace.customTemplate.fieldDefinition') }}</strong>
            <span>{{ t('devWorkspace.customTemplate.fieldDefinitionHint') }}</span>
          </div>
          <AppButton variant="secondary" size="sm" @click="addField">
            <Plus :size="14" />{{ t('devWorkspace.customTemplate.addField') }}
          </AppButton>
        </div>

        <div v-for="(field, index) in form.fields" :key="field.localId" class="field-row">
          <Input v-model="field.label" :placeholder="t('devWorkspace.customTemplate.fieldName')" />
          <Input v-model="field.key" :placeholder="t('devWorkspace.customTemplate.fieldKey')" />
          <AppSelect v-model="field.type" :options="fieldTypeOptions" />
          <label><input v-model="field.required" type="checkbox" />{{ t('devWorkspace.customTemplate.required') }}</label>
          <label><input v-model="field.secret" type="checkbox" />{{ t('devWorkspace.customTemplate.secret') }}</label>
          <button type="button" :title="t('devWorkspace.customTemplate.deleteField')" @click="removeField(index)"><Trash2 :size="15" /></button>
        </div>
        <p v-if="form.fields.length === 0" class="field-empty">{{ t('devWorkspace.customTemplate.emptyFields') }}</p>
        <p v-if="hasReservedFieldKey" class="field-error">{{ t('devWorkspace.customTemplate.reservedFieldKey') }}</p>
      </div>
    </div>

    <template #footer>
      <div class="dialog-actions">
        <AppButton v-if="editingTemplate" variant="danger" @click="emit('delete', editingTemplate)">{{ t('devWorkspace.customTemplate.deleteTemplate') }}</AppButton>
        <span class="action-spacer" />
        <AppButton variant="secondary" @click="dialogVisible = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :disabled="!canSubmit" @click="handleSubmit">{{ t('devWorkspace.customTemplate.saveTemplate') }}</AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, Trash2 } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import CustomTemplateAiPanel from './CustomTemplateAiPanel.vue'
import { customFieldTypes, customFormTypes, isReservedTemplateKey, type TemplateSuggestion } from './custom-template-ai'
import { getConfigCategories, type ConfigTemplateDefinition, type TemplateFieldType, type TemplateFormType } from './templates'

interface EditableField {
  localId: string
  key: string
  label: string
  type: TemplateFieldType
  required: boolean
  secret: boolean
}

const props = defineProps<{ modelValue: boolean; isTeamContext?: boolean; editingTemplate?: ConfigTemplateDefinition | null }>()
const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
  (event: 'save', value: Omit<ConfigTemplateDefinition, 'id' | 'source' | 'createdAt' | 'updatedAt'>): void
  (event: 'delete', value: ConfigTemplateDefinition): void
}>()

const { t } = useI18n()
const dialogVisible = computed({ get: () => props.modelValue, set: (value) => emit('update:modelValue', value) })
const tagText = ref('')
const form = reactive({
  name: '', description: '', categoryId: 'credentials', formType: 'apikey' as TemplateFormType,
  fields: [] as EditableField[],
})
const categoryOptions = computed(() => {
  return getConfigCategories().map((item) => ({ label: item.name, value: item.id }))
})
const formTypeOptions = computed(() => {
  return customFormTypes.map((value) => ({ label: t(`devWorkspace.customTemplate.formTypes.${value}`), value }))
})
const fieldTypeOptions = computed(() => {
  return customFieldTypes.map((value) => ({ label: t(`devWorkspace.customTemplate.fieldTypes.${value}`), value }))
})
const normalizedFields = computed(() => form.fields.map((field) => ({ ...field, key: field.key.trim(), label: field.label.trim() })))
const hasReservedFieldKey = computed(() => normalizedFields.value.some(field => isReservedTemplateKey(field.key)))
const canSubmit = computed(() => Boolean(
  form.name.trim()
  && !hasReservedFieldKey.value
  && normalizedFields.value.every((field) => field.key && field.label)
  && new Set(normalizedFields.value.map((field) => field.key)).size === normalizedFields.value.length,
))

function applySuggestion(draft: TemplateSuggestion) {
  form.name = draft.name
  form.description = draft.description
  form.formType = draft.formType
  form.categoryId = draft.categoryId
  tagText.value = draft.tags.join(', ')
  form.fields = draft.fields.map(field => ({ ...field, localId: crypto.randomUUID() }))
}

function addField() {
  form.fields.push({ localId: crypto.randomUUID(), key: '', label: '', type: 'text', required: false, secret: false })
}

function removeField(index: number) {
  form.fields.splice(index, 1)
}

function handleSubmit() {
  if (!canSubmit.value) return
  const fields = [
    { key: 'name', label: t('devWorkspace.customTemplate.configNameLabel'), type: 'text' as const, required: true },
    ...normalizedFields.value.map(({ localId: _localId, ...field }) => field),
  ]
  const exportProfiles: Partial<Record<TemplateFormType, ConfigTemplateDefinition['exportProfile']>> = {
    website: 'website', panel: 'panel', account: 'account', database: 'database', server: 'server',
    apikey: 'access-credential', aiprovider: 'ai-provider', platform: 'platform', devaccess: 'devaccess',
  }
  emit('save', {
    categoryId: form.categoryId as ConfigTemplateDefinition['categoryId'],
    formType: form.formType,
    name: form.name.trim(),
    description: form.description.trim(),
    keywords: tagText.value.split(/[,，]/).map((value) => value.trim()).filter(Boolean),
    tags: tagText.value.split(/[,，]/).map((value) => value.trim()).filter(Boolean).slice(0, 3),
    icon: 'settings-2', order: 1000, fields,
    exportProfile: exportProfiles[form.formType],
  })
}

watch(dialogVisible, (visible) => {
  if (!visible) return
  const template = props.editingTemplate
  form.name = template?.name || ''
  form.description = template?.description || ''
  form.categoryId = template?.categoryId || 'credentials'
  form.formType = template?.formType || 'apikey'
  tagText.value = template?.tags.join(', ') || ''
  form.fields = (template?.fields || []).filter((field) => field.key !== 'name').map((field) => ({
    localId: crypto.randomUUID(), key: field.key, label: field.label, type: field.type,
    required: Boolean(field.required), secret: Boolean(field.secret),
  }))
}, { immediate: true })
</script>

<style scoped lang="scss">
.template-form { display: grid; gap: 16px; }
.base-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.field-section { display: grid; gap: 10px; padding-top: 4px; }
.field-section__header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.field-section__header div { display: grid; gap: 3px; }
.field-section__header span, .field-empty { color: var(--app-text-muted); font-size: 12px; }
.field-error { color: var(--app-danger); font-size: 12px; }
.field-row { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) 110px auto auto 32px; align-items: center; gap: 8px; }
.field-row label { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; color: var(--app-text-secondary); font-size: 12px; }
.field-row > button { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 0; border-radius: var(--app-radius-md); background: transparent; color: var(--app-text-muted); cursor: pointer; }
.field-row > button:hover { background: var(--app-surface-hover); color: var(--app-danger); }
.dialog-actions { display: flex; align-items: center; gap: 8px; width: 100%; }
.action-spacer { flex: 1; }
@media (max-width: 720px) { .base-grid { grid-template-columns: 1fr; } .field-row { grid-template-columns: 1fr 1fr; } }
</style>
