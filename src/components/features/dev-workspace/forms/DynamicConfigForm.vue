<template>
  <div class="dynamic-form">
    <div class="template-summary">
      <div>
        <strong>{{ template?.name || t('devWorkspace.dynamicForm.templateLabel') }}</strong>
        <span>{{ template?.description }}</span>
      </div>
      <span v-if="categoryName" class="template-category">{{ categoryName }}</span>
    </div>

    <div class="form-fields">
      <FormField
        v-for="field in mainTemplateFields"
        :key="field.key"
        :label="resolveFieldLabel(field)"
        :required="field.required"
      >
          <AppSelect
            v-if="field.type === 'select'"
            :model-value="localForm[field.key]"
            :options="field.options || []"
            :placeholder="field.placeholder || t('devWorkspace.dynamicForm.selectFieldPlaceholder', { label: field.label })"
            @update:model-value="setFieldValue(field.key, $event)"
          />
        <Input
          v-else
          :model-value="localForm[field.key]"
          :type="resolveInputType(field.type)"
          :placeholder="field.placeholder"
          :show-password="field.secret"
          :rows="field.type === 'textarea' ? 4 : undefined"
          @update:model-value="setFieldValue(field.key, $event)"
        />
      </FormField>

      <template v-if="platformPreset">
        <div class="fields-divider">{{ t('devWorkspace.dynamicForm.providerPreset') }}</div>
        <FormField :label="t('devWorkspace.dynamicForm.provider')" required>
          <AppSelect
            :model-value="providerSelection"
            :options="providerOptions"
            :placeholder="t('devWorkspace.dynamicForm.selectProvider')"
            @update:model-value="handleProviderChange"
          />
        </FormField>

        <FormField v-if="customProviderMode" :label="t('devWorkspace.dynamicForm.providerName')" required>
          <Input v-model="localForm.provider" :placeholder="t('devWorkspace.dynamicForm.providerNamePlaceholder')" />
        </FormField>

        <FormField
          v-for="field in providerFields"
          :key="field.key"
          :label="field.label"
        >
          <Input
            :model-value="localForm.metadata?.[field.key]"
            :type="field.type === 'password' ? 'password' : 'text'"
            :placeholder="field.placeholder"
            :show-password="field.type === 'password'"
            @update:model-value="setMetadataValue(field.key, $event)"
          />
        </FormField>
      </template>

      <FormField
        v-for="field in noteTemplateField"
        :key="field.key"
        :label="resolveFieldLabel(field)"
        :required="field.required"
      >
        <Input
          :model-value="localForm[field.key]"
          :type="resolveInputType(field.type)"
          :placeholder="field.placeholder"
          :show-password="field.secret"
          :rows="field.type === 'textarea' ? 4 : undefined"
          @update:model-value="setFieldValue(field.key, $event)"
        />
      </FormField>
    </div>

    <section class="management-section">
      <button class="management-toggle" type="button" @click="managementExpanded = !managementExpanded">
        <span>{{ t('devWorkspace.dynamicForm.advancedManagement') }}</span>
        <ChevronDown :size="15" :class="{ open: managementExpanded }" />
      </button>
      <div v-if="managementExpanded" class="management-grid">
        <FormField :label="t('devWorkspace.dynamicForm.environment')">
          <AppSelect v-model="localForm.environment" :options="environmentOptions" />
        </FormField>
        <FormField :label="t('devWorkspace.dynamicForm.status')">
          <AppSelect v-model="localForm.status" :options="statusOptions" />
        </FormField>
        <FormField :label="t('devWorkspace.dynamicForm.expiry')">
          <Input :model-value="expiryDate" type="date" @update:model-value="setExpiryDate" />
        </FormField>
        <FormField :label="t('devWorkspace.dynamicForm.rotationInterval')">
          <Input v-model="localForm.rotationIntervalDays" type="number" :placeholder="t('devWorkspace.dynamicForm.rotationIntervalPlaceholder')" />
        </FormField>
        <FormField :label="t('devWorkspace.dynamicForm.lastRotated')">
          <Input :model-value="lastRotatedDate" type="date" @update:model-value="setLastRotatedDate" />
        </FormField>
        <FormField :label="t('devWorkspace.dynamicForm.tags')">
          <Input v-model="tagText" :placeholder="t('devWorkspace.dynamicForm.tagPlaceholder')" />
        </FormField>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'
import { Input } from '@/components/ui/input'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { getConfigCategory, getConfigTemplate, isTemplateFieldVisible, type TemplateFieldType } from '../templates'
import { getAppLocale } from '@/i18n'

const props = defineProps<{
  modelValue: Record<string, any>
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: Record<string, any>): void
}>()

const { t } = useI18n()
const localForm = reactive<Record<string, any>>({})
const tagText = ref('')
const syncing = ref(false)
const customProviderMode = ref(false)
const managementExpanded = ref(false)
const previousDefaultPort = ref<number | undefined>(undefined)
const template = computed(() => getConfigTemplate(localForm.templateId))
const categoryName = computed(() => template.value ? getConfigCategory(template.value.categoryId)?.name : '')
const platformPreset = computed(() => {
  if (template.value?.formType !== 'platform') return undefined
  const providers = template.value?.providers
  if (!providers?.length) return undefined
  return { providers }
})
const mainTemplateFields = computed(() => (template.value?.fields || []).filter((field) => {
  if (field.key === 'note') return false
  if (platformPreset.value && field.key === 'provider') return false
  // 选了已知服务商时，主表单的通用 username/credential 由预设字段替代
  if (platformPreset.value && !customProviderMode.value && (field.key === 'username' || field.key === 'credential')) return false
  return isTemplateFieldVisible(field, localForm)
}))
const noteTemplateField = computed(() => (template.value?.fields || []).filter((field) => (
  field.key === 'note' && isTemplateFieldVisible(field, localForm)
)))
const providerOptions = computed(() => (platformPreset.value?.providers || []).map((provider) => ({
  label: provider.label,
  value: provider.value,
})).concat({ label: t('devWorkspace.dynamicForm.otherProvider'), value: '__other__' }))
const providerSelection = computed(() => customProviderMode.value ? '__other__' : localForm.provider)
const selectedProvider = computed(() => platformPreset.value?.providers.find((provider) => provider.value === localForm.provider))
const providerFields = computed(() => selectedProvider.value?.fields || [])
const expiryDate = computed(() => {
  if (!localForm.expiresAt) return ''
  const date = new Date(Number(localForm.expiresAt))
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
})
const lastRotatedDate = computed(() => {
  if (!localForm.lastRotatedAt) return ''
  const date = new Date(Number(localForm.lastRotatedAt))
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
})

const environmentOptions = computed(() => {
  return [
    { label: t('devWorkspace.dynamicForm.environmentOptions.production'), value: 'production' },
    { label: t('devWorkspace.dynamicForm.environmentOptions.staging'), value: 'staging' },
    { label: t('devWorkspace.dynamicForm.environmentOptions.testing'), value: 'testing' },
    { label: t('devWorkspace.dynamicForm.environmentOptions.development'), value: 'development' },
    { label: t('devWorkspace.dynamicForm.environmentOptions.other'), value: 'other' },
  ]
})

const statusOptions = computed(() => {
  return [
    { label: t('devWorkspace.dynamicForm.statusOptions.active'), value: 'active' },
    { label: t('devWorkspace.dynamicForm.statusOptions.expiring'), value: 'expiring' },
    { label: t('devWorkspace.dynamicForm.statusOptions.expired'), value: 'expired' },
    { label: t('devWorkspace.dynamicForm.statusOptions.rotation-due'), value: 'rotation-due' },
    { label: t('devWorkspace.dynamicForm.statusOptions.disabled'), value: 'disabled' },
  ]
})

function resolveInputType(type: TemplateFieldType) {
  if (type === 'textarea') return 'textarea'
  if (type === 'password') return 'password'
  if (type === 'number') return 'number'
  if (type === 'date') return 'date'
  if (type === 'url') return 'url'
  return 'text'
}

// 访问凭证根据凭证模式动态调整 key/secret 字段标签
const CREDENTIAL_KEY_LABELS: Record<string, string> = {
  'api-key': tr('API Key', 'API Key'),
  'access-key': tr('AccessKey ID', 'AccessKey ID'),
  'token': tr('Token', 'Token'),
  'custom': tr('凭证值', 'Credential value'),
}
const CREDENTIAL_SECRET_LABEL = tr('Secret / 密钥', 'Secret / Key')

function resolveFieldLabel(field: { key: string; label: string }) {
  if (localForm.templateId === 'access-credential') {
    if (field.key === 'key') {
      const mode = String(localForm.credentialMode || 'api-key')
      return CREDENTIAL_KEY_LABELS[mode] || field.label
    }
    if (field.key === 'secret') return CREDENTIAL_SECRET_LABEL
  }
  return field.label
}

function tr(zh: string, en: string) {
  return getAppLocale() === 'zh-CN' ? zh : en
}

function setFieldValue(key: string, value: string | number) {
  localForm[key] = value
}

function handleProviderChange(value: string | number) {
  customProviderMode.value = value === '__other__'
  localForm.provider = customProviderMode.value ? '' : String(value)
  localForm.metadata = {}
}

function setMetadataValue(key: string, value: string | number) {
  localForm.metadata = {
    ...(localForm.metadata || {}),
    [key]: value,
  }
}

function setExpiryDate(value: string | number) {
  const normalized = String(value || '')
  localForm.expiresAt = normalized ? new Date(`${normalized}T23:59:59`).getTime() : undefined
}

function setLastRotatedDate(value: string | number) {
  const normalized = String(value || '')
  localForm.lastRotatedAt = normalized ? new Date(`${normalized}T00:00:00`).getTime() : undefined
  updateNextRotationAt()
}

function updateNextRotationAt() {
  const intervalDays = Number(localForm.rotationIntervalDays || 0)
  localForm.nextRotationAt = localForm.lastRotatedAt && intervalDays > 0
    ? localForm.lastRotatedAt + intervalDays * 24 * 60 * 60 * 1000
    : undefined
}

function getDefaultPort(values: Record<string, any>) {
  if (values.templateId === 'database') {
    const defaults: Record<string, number> = {
      mysql: 3306,
      postgresql: 5432,
      mongodb: 27017,
      oracle: 1521,
      sqlserver: 1433,
    }
    return defaults[String(values.dbType || 'mysql')]
  }
  if (values.templateId === 'server') {
    const defaults: Record<string, number> = { ssh: 22, docker: 2376, kubernetes: 6443 }
    return defaults[String(values.serverType || 'ssh')]
  }
  if (values.templateId === 'cache-service') {
    const defaults: Record<string, number> = {
      redis: 6379,
      memcached: 11211,
    }
    return defaults[String(values.cacheType || 'redis')]
  }
  if (values.templateId === 'message-broker') {
    const defaults: Record<string, number> = {
      mqtt: 1883,
      rabbitmq: 5672,
      kafka: 9092,
      rocketmq: 9876,
    }
    return defaults[String(values.brokerType || 'mqtt')]
  }
  return undefined
}

function applyDefaultPort() {
  const nextDefault = getDefaultPort(localForm)
  const currentPort = Number(localForm.port)
  const canOverwrite = localForm.port === undefined
    || localForm.port === ''
    || (previousDefaultPort.value !== undefined && Number.isFinite(currentPort) && currentPort === previousDefaultPort.value)

  if (nextDefault !== undefined && canOverwrite) {
    localForm.port = nextDefault
  }
  previousDefaultPort.value = nextDefault
}

function hasManagementValues(value: Record<string, any> | undefined) {
  return Boolean(
    value?.status && value.status !== 'active'
    || value?.expiresAt
    || value?.rotationIntervalDays
    || value?.lastRotatedAt
    || (Array.isArray(value?.tags) && value.tags.length > 0),
  )
}

watch(
  () => props.modelValue,
  async (value) => {
    syncing.value = true
    for (const key of Object.keys(localForm)) {
      if (!Object.prototype.hasOwnProperty.call(value || {}, key)) delete localForm[key]
    }
    Object.assign(localForm, value || {})
    tagText.value = Array.isArray(value?.tags) ? value.tags.join(', ') : ''
    managementExpanded.value = hasManagementValues(value)
    customProviderMode.value = Boolean(
      value?.provider
      && platformPreset.value
      && !platformPreset.value.providers.some((provider) => provider.value === value.provider),
    )
    previousDefaultPort.value = getDefaultPort(localForm)
    await nextTick()
    syncing.value = false
  },
  { immediate: true, deep: true },
)

watch([localForm, tagText], () => {
  if (syncing.value) return
  emit('update:modelValue', {
    ...props.modelValue,
    ...localForm,
    tags: tagText.value.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
  })
}, { deep: true })

watch(
  () => [localForm.templateId, localForm.dbType, localForm.serverType, localForm.brokerType, localForm.cacheType],
  () => {
    if (syncing.value) return
    applyDefaultPort()
  },
)

watch(
  () => [localForm.rotationIntervalDays, localForm.lastRotatedAt],
  () => {
    if (syncing.value) return
    updateNextRotationAt()
  },
)
</script>

<style scoped lang="scss">
.dynamic-form {
  display: grid;
  gap: 14px;
  padding: 0 8px;
}

.template-summary {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-subtle);
}

.template-summary div {
  display: grid;
  gap: 4px;
}

.template-summary strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
}

.template-summary span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.template-category {
  flex: 0 0 auto;
}

.form-fields {
  display: grid;
  gap: 14px;
}

.fields-divider {
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.management-section {
  display: grid;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
}

.management-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.management-toggle svg {
  color: var(--app-text-muted);
  transition: transform var(--app-motion-fast);
}

.management-toggle svg.open {
  transform: rotate(180deg);
}

.management-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 640px) {
  .management-grid {
    grid-template-columns: 1fr;
  }
}
</style>
