<template>
  <AppDialog
    :model-value="modelValue"
    :title="title || t('devWorkspace.pasteDrawer.ai.confirmTitle')"
    width="580px"
    :z-index="2100"
    :close-on-outside="!busy"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="selectedProvider" class="ai-confirm-body">
      <AppAlert
        v-if="isTeamContext && !selectedProvider.isLocal"
        type="error"
        :title="t('devWorkspace.pasteDrawer.ai.teamWarningTitle')"
      >
        <p class="ai-confirm-copy">{{ t('devWorkspace.pasteDrawer.ai.teamWarningDesc') }}</p>
      </AppAlert>

      <AppAlert
        :type="redactEnabled ? 'warning' : 'error'"
        :title="selectedProvider.isLocal
          ? t('devWorkspace.pasteDrawer.ai.localTargetTitle', { name: selectedProvider.name, endpoint: endpointHost })
          : t('devWorkspace.pasteDrawer.ai.remoteTargetTitle', { name: selectedProvider.name, endpoint: endpointHost })"
      >
        <p class="ai-confirm-copy">
          {{ redactEnabled
            ? t('devWorkspace.pasteDrawer.ai.redactedRiskDesc')
            : t('devWorkspace.pasteDrawer.ai.rawRiskDesc', { endpoint: endpointHost }) }}
        </p>
      </AppAlert>

      <div v-if="providerOptions.length > 1" class="ai-confirm-field">
        <span class="ai-confirm-label">{{ t('devWorkspace.pasteDrawer.ai.providerLabel') }}</span>
        <AppSelect v-model="selectedProviderId" :options="providerOptions" />
      </div>

      <div class="ai-confirm-controls">
        <AiCheckbox
          v-if="allowDisableRedaction"
          v-model="redactEnabled"
          :disabled="busy"
          :label="t('devWorkspace.pasteDrawer.ai.enableRedaction')"
        />

        <AiCheckbox
          v-if="redactEnabled"
          v-model="redactInfra"
          :disabled="busy"
          indented
          :label="t('devWorkspace.pasteDrawer.ai.redactInfra')"
        />

        <div class="ai-confirm-meta">
          <span v-if="redactEnabled && redactionPreview.applied" class="ai-pill is-safe">
            {{ t('devWorkspace.pasteDrawer.ai.redactionCount', { count: redactionPreview.summary.total }) }}
          </span>
          <span v-else-if="redactEnabled" class="ai-pill">
            {{ t('devWorkspace.pasteDrawer.ai.redactionNoneDetected') }}
          </span>
          <span v-else class="ai-pill is-danger">
            {{ t('devWorkspace.pasteDrawer.ai.redactionDisabledBadge') }}
          </span>

          <button type="button" class="ai-preview-btn" @click="showPreview = !showPreview">
            {{ showPreview ? t('devWorkspace.pasteDrawer.ai.hidePayload') : t('devWorkspace.pasteDrawer.ai.showPayload') }}
          </button>
        </div>
      </div>

      <pre v-if="showPreview" class="ai-confirm-preview">{{ redactionPreview.redactedText }}</pre>

      <AiCheckbox
        v-if="!redactEnabled && !selectedProvider.isLocal"
        v-model="rawConfirmed"
        :disabled="busy"
        danger
        :label="t('devWorkspace.pasteDrawer.ai.confirmRawRemote', { endpoint: endpointHost })"
      />

      <AppAlert v-if="error" type="error" :title="error" />
    </div>

    <AppAlert v-else type="warning" :title="t('devWorkspace.pasteDrawer.ai.notConfiguredHint')" />

    <template #footer>
      <div class="ai-confirm-footer">
        <AppButton variant="secondary" :disabled="busy" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton
          variant="primary"
          :disabled="!canConfirm"
          @click="handleConfirm"
        >
          <Loader2 v-if="busy" :size="14" class="ai-spin" />
          <Sparkles v-else :size="14" />
          <span>
            {{ busy
              ? t('devWorkspace.pasteDrawer.ai.parsing')
              : (confirmLabel || (redactEnabled
                ? t('devWorkspace.pasteDrawer.ai.confirmSendRedacted')
                : t('devWorkspace.pasteDrawer.ai.confirmSendRaw'))) }}
          </span>
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Sparkles } from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import AiCheckbox from './AiCheckbox.vue'
import { redactPastedText, type RedactionResult } from '@/components/features/dev-workspace/paste-recognition/paste-redactor'
import type { AiProviderProfile } from '@/types/ai'
import { useAiProviders } from './useAiProviders'

export interface AiConfirmPayload {
  provider: AiProviderProfile
  apiKey: string
  redaction: RedactionResult
}

const props = withDefaults(defineProps<{
  modelValue: boolean
  rawPayload: string
  title?: string
  confirmLabel?: string
  isTeamContext?: boolean
  busy?: boolean
  error?: string
  allowDisableRedaction?: boolean
}>(), {
  title: '',
  confirmLabel: '',
  isTeamContext: false,
  busy: false,
  error: '',
  allowDisableRedaction: true,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'confirm', payload: AiConfirmPayload): void
}>()

const { t } = useI18n()
const { settingsStore, readyProviders, defaultProvider, getEndpointHost } = useAiProviders()

const selectedProviderId = ref('')
const redactEnabled = ref(true)
const redactInfra = ref(false)
const showPreview = ref(false)
const rawConfirmed = ref(false)

const providerOptions = computed(() =>
  readyProviders.value.map((provider) => ({
    label: `${provider.name} (${provider.model})`,
    value: provider.id,
  })),
)

const selectedProvider = computed(() => {
  const byId = readyProviders.value.find((provider) => provider.id === selectedProviderId.value)
  return byId ?? defaultProvider.value
})

const endpointHost = computed(() =>
  selectedProvider.value ? getEndpointHost(selectedProvider.value.baseUrl) : '',
)

const redactionPreview = computed(() =>
  redactPastedText(props.rawPayload, {
    enabled: redactEnabled.value,
    redactInfrastructure: redactInfra.value,
  }),
)

const canConfirm = computed(() => {
  if (props.busy || !selectedProvider.value || !props.rawPayload.trim()) return false
  if (!redactEnabled.value && !selectedProvider.value.isLocal && !rawConfirmed.value) return false
  return true
})

watch(() => props.modelValue, (open) => {
  if (!open) return
  selectedProviderId.value = defaultProvider.value?.id ?? ''
  redactEnabled.value = settingsStore?.aiConfig.defaultRedaction ?? true
  redactInfra.value = settingsStore?.aiConfig.redactInfrastructure ?? false
  showPreview.value = false
  rawConfirmed.value = false
})

watch([redactEnabled, selectedProviderId], () => {
  rawConfirmed.value = false
})

function handleConfirm() {
  if (!selectedProvider.value || !canConfirm.value) return
  const apiKey = selectedProvider.value.requiresApiKey
    ? (settingsStore?.getAiProviderApiKey(selectedProvider.value.id) ?? '')
    : ''
  emit('confirm', {
    provider: selectedProvider.value,
    apiKey,
    redaction: redactionPreview.value,
  })
}
</script>

<style scoped>
.ai-confirm-body {
  display: grid;
  gap: 12px;
}

.ai-confirm-copy {
  margin: 0;
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.ai-confirm-field {
  display: grid;
  gap: 4px;
}

.ai-confirm-label {
  font-size: var(--app-font-xs);
  font-weight: 600;
  color: var(--app-text-secondary);
}

.ai-confirm-controls {
  display: grid;
  gap: 8px;
}

.ai-confirm-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.ai-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: var(--app-radius-pill);
  font-size: var(--app-font-xs);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
}

.ai-pill.is-safe {
  background: var(--app-success-soft);
  color: var(--app-success);
}

.ai-pill.is-danger {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.ai-spin {
  animation: ai-dialog-spin 1s linear infinite;
}

@keyframes ai-dialog-spin {
  to {
    transform: rotate(360deg);
  }
}

.ai-preview-btn {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--app-accent);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ai-confirm-preview {
  margin: 0;
  max-height: 180px;
  overflow: auto;
  padding: 10px 12px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border-soft);
  background: var(--workspace-code-bg, #0f172a);
  color: var(--workspace-code-text, #e2e8f0);
  font-family: var(--app-font-mono);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}

.ai-confirm-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
}
</style>
