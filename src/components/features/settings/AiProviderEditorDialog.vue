<template>
  <AppDialog
    :model-value="modelValue"
    :title="isEditing ? t('settings.ai.editor.editTitle') : t('settings.ai.editor.addTitle')"
    width="560px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="ai-editor-form">
      <FormField :label="t('settings.ai.editor.presetLabel')" orientation="vertical">
        <AppSelect
          :model-value="form.presetId"
          :options="presetOptions"
          @update:model-value="handlePresetChange"
        />
      </FormField>

      <div class="ai-editor-grid">
        <FormField :label="t('settings.ai.editor.nameLabel')" required orientation="vertical">
          <Input v-model="form.name" :placeholder="t('settings.ai.editor.namePlaceholder')" />
        </FormField>

        <FormField :label="t('settings.ai.editor.kindLabel')" required orientation="vertical">
          <AppSelect
            v-model="form.kind"
            :options="kindOptions"
          />
        </FormField>
      </div>

      <FormField :label="t('settings.ai.editor.baseUrlLabel')" required orientation="vertical">
        <Input
          v-model="form.baseUrl"
          placeholder="https://api.openai.com/v1"
        />
      </FormField>

      <AppAlert
        :type="isLocalEndpoint ? 'info' : 'warning'"
        :title="isLocalEndpoint ? t('settings.ai.editor.localEndpointBadge') : t('settings.ai.editor.remoteHttpsNotice')"
      />

      <div class="ai-editor-toggle-row">
        <AiCheckbox
          v-model="form.requiresApiKey"
          :label="t('settings.ai.editor.requiresApiKeyLabel')"
        />
        <AiCheckbox
          v-if="isEditing && existingHasKey && form.requiresApiKey"
          v-model="form.clearApiKey"
          danger
          :label="t('settings.ai.editor.clearKeyLabel')"
        />
      </div>

      <FormField
        v-if="form.requiresApiKey"
        :label="t('settings.ai.editor.apiKeyLabel')"
        :required="!isEditing || !existingHasKey"
        orientation="vertical"
      >
        <Input
          v-model="form.apiKey"
          type="password"
          show-password
          :disabled="form.clearApiKey"
          :placeholder="isEditing && existingHasKey ? t('settings.ai.editor.apiKeyKeepPlaceholder') : t('settings.ai.editor.apiKeyPlaceholder')"
        />
      </FormField>

      <FormField :label="t('settings.ai.editor.modelLabel')" required orientation="vertical">
        <div class="ai-model-row">
          <Input
            v-model="form.model"
            :placeholder="t('settings.ai.editor.modelPlaceholder')"
          />
          <AppButton
            variant="secondary"
            size="sm"
            :disabled="!canProbe || busy !== null"
            @click="handleFetchModels"
          >
            <RefreshCw :class="{ spin: busy === 'models' }" :size="14" />
            {{ t('settings.ai.editor.fetchModels') }}
          </AppButton>
        </div>

        <div v-if="availableModels.length > 0" class="ai-model-chips">
          <button
            v-for="modelId in availableModels"
            :key="modelId"
            type="button"
            class="ai-model-chip"
            :class="{ active: form.model.trim() === modelId }"
            @click="form.model = modelId"
          >
            {{ modelId }}
          </button>
        </div>
      </FormField>

      <AppAlert
        v-if="probeFeedback"
        :type="probeFeedback.ok ? 'success' : 'error'"
        :title="probeFeedback.message"
      />
    </div>

    <template #footer>
      <div class="ai-editor-footer">
        <AppButton
          variant="secondary"
          :disabled="!canProbe || busy !== null"
          @click="handleTestConnection"
        >
          <Loader2 v-if="busy === 'test'" :size="14" class="spin" />
          <Wifi v-else :size="14" />
          {{ busy === 'test' ? t('settings.ai.editor.testing') : t('settings.ai.editor.testConnection') }}
        </AppButton>

        <div class="ai-editor-footer-right">
          <AppButton variant="secondary" :disabled="busy === 'save'" @click="emit('update:modelValue', false)">
            {{ t('common.cancel') }}
          </AppButton>
          <AppButton variant="primary" :disabled="!canSave || busy !== null" @click="handleSave">
            <Loader2 v-if="busy === 'save'" :size="14" class="spin" />
            {{ t('common.save') }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, RefreshCw, Wifi } from 'lucide-vue-next'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import Input from '@/components/ui/input/Input.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AiCheckbox from './AiCheckbox.vue'
import { AI_PROVIDER_PRESETS, findAiProviderPreset, isLocalBaseUrl } from '@/services/ai-presets'
import { aiService } from '@/services/ai-service'
import { useSettingsStore } from '@/stores/settings'
import type { AiProviderKind, AiProviderProfile } from '@/types/ai'

const props = defineProps<{
  modelValue: boolean
  provider: AiProviderProfile | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [provider: AiProviderProfile]
}>()

const { t } = useI18n()
const settingsStore = useSettingsStore()

const form = reactive<{
  presetId: string
  name: string
  kind: AiProviderKind
  baseUrl: string
  model: string
  models: string[]
  apiKey: string
  requiresApiKey: boolean
  clearApiKey: boolean
}>({
  presetId: 'openai',
  name: '',
  kind: 'openai',
  baseUrl: '',
  model: '',
  models: [],
  apiKey: '',
  requiresApiKey: true,
  clearApiKey: false,
})

const busy = ref<'models' | 'test' | 'save' | null>(null)
const probeFeedback = ref<{ ok: boolean; message: string } | null>(null)

const isEditing = computed(() => Boolean(props.provider))
const existingHasKey = computed(() => (props.provider ? settingsStore.hasAiProviderApiKey(props.provider.id) : false))
const isLocalEndpoint = computed(() => isLocalBaseUrl(form.baseUrl))

const presetOptions = computed<AppSelectOption[]>(() =>
  AI_PROVIDER_PRESETS.map((preset) => ({
    label: preset.name,
    value: preset.id,
  })),
)

const kindOptions = computed<AppSelectOption[]>(() => [
  { label: 'OpenAI Compatible (/v1)', value: 'openai' },
  { label: 'Anthropic Messages API', value: 'anthropic' },
])

const availableModels = computed(() => {
  const presetModels = findAiProviderPreset(form.presetId)?.models ?? []
  return Array.from(new Set([...form.models, ...presetModels])).slice(0, 12)
})

const effectiveApiKey = computed(() => {
  if (form.clearApiKey) return ''
  const typed = form.apiKey.trim()
  if (typed) return typed
  return props.provider ? settingsStore.getAiProviderApiKey(props.provider.id) : ''
})

const canProbe = computed(() => {
  if (!form.baseUrl.trim()) return false
  if (form.requiresApiKey && !effectiveApiKey.value) return false
  return true
})

const canSave = computed(() => {
  if (!form.name.trim() || !form.baseUrl.trim() || !form.model.trim()) return false
  if (form.requiresApiKey && !effectiveApiKey.value) return false
  return true
})

function applyPreset(presetId: string) {
  const preset = findAiProviderPreset(presetId)
  if (!preset) return
  form.presetId = preset.id
  form.name = preset.id === 'custom' ? form.name : preset.name
  form.kind = preset.kind
  form.baseUrl = preset.baseUrl
  form.model = preset.defaultModel
  form.models = [...preset.models]
  form.requiresApiKey = preset.requiresApiKey
}

watch(
  () => [props.modelValue, props.provider] as const,
  ([open, provider]) => {
    if (!open) return
    probeFeedback.value = null
    form.apiKey = ''
    form.clearApiKey = false

    if (provider) {
      form.presetId = provider.presetId || 'custom'
      form.name = provider.name
      form.kind = provider.kind
      form.baseUrl = provider.baseUrl
      form.model = provider.model
      form.models = [...provider.models]
      form.requiresApiKey = provider.requiresApiKey
    } else {
      applyPreset('openai')
    }
  },
  { immediate: true },
)

function handlePresetChange(value: string | number | null | undefined) {
  const nextId = String(value || 'custom')
  probeFeedback.value = null
  applyPreset(nextId)
}

function formatError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (raw === 'AI_NATIVE_HOST_REQUIRED') {
    return t('settings.ai.errors.nativeHostRequired')
  }
  return raw
}

async function handleFetchModels() {
  probeFeedback.value = null
  busy.value = 'models'
  try {
    const fetched = await aiService.listModels({
      kind: form.kind,
      baseUrl: form.baseUrl.trim(),
      apiKey: effectiveApiKey.value || undefined,
      requiresKey: form.requiresApiKey,
    })
    form.models = Array.from(new Set([...fetched, ...form.models]))
    if (!form.model.trim() && fetched.length > 0) {
      form.model = fetched[0]
    }
    probeFeedback.value = {
      ok: true,
      message: fetched.length > 0
        ? t('settings.ai.editor.fetchModelsSuccess', { count: fetched.length })
        : t('settings.ai.editor.fetchModelsEmpty'),
    }
  } catch (err) {
    probeFeedback.value = { ok: false, message: formatError(err) }
  } finally {
    busy.value = null
  }
}

async function handleTestConnection() {
  probeFeedback.value = null
  busy.value = 'test'
  try {
    const result = await aiService.testProvider({
      kind: form.kind,
      baseUrl: form.baseUrl.trim(),
      apiKey: effectiveApiKey.value || undefined,
      model: form.model.trim() || undefined,
      requiresKey: form.requiresApiKey,
    })
    probeFeedback.value = { ok: true, message: result }
  } catch (err) {
    probeFeedback.value = { ok: false, message: formatError(err) }
  } finally {
    busy.value = null
  }
}

async function handleSave() {
  if (!canSave.value) return
  busy.value = 'save'
  try {
    const saved = await settingsStore.saveAiProvider({
      id: props.provider?.id,
      presetId: form.presetId,
      name: form.name,
      kind: form.kind,
      baseUrl: form.baseUrl,
      model: form.model,
      models: availableModels.value,
      apiKey: form.apiKey.trim() || undefined,
      clearApiKey: form.clearApiKey,
      requiresApiKey: form.requiresApiKey,
      isLocal: isLocalEndpoint.value,
    })
    emit('saved', saved)
    emit('update:modelValue', false)
  } finally {
    busy.value = null
  }
}
</script>

<style scoped>
.ai-editor-form {
  display: grid;
  gap: 12px;
}

.ai-editor-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.ai-editor-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.ai-checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--app-font-sm);
  color: var(--app-text-secondary);
  cursor: pointer;
}

.ai-model-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  align-items: center;
}

.ai-model-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.ai-model-chip {
  height: 24px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: 11px;
  font-family: var(--app-font-mono);
  cursor: pointer;
  transition: all 0.15s;
}

.ai-model-chip:hover {
  border-color: var(--app-border-strong);
  color: var(--app-text-primary);
}

.ai-model-chip.active {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.ai-editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.ai-editor-footer-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.spin {
  animation: ai-spin 1s linear infinite;
}

@keyframes ai-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 560px) {
  .ai-editor-grid,
  .ai-model-row {
    grid-template-columns: 1fr;
  }

  .ai-editor-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .ai-editor-footer-right {
    justify-content: flex-end;
  }
}
</style>
