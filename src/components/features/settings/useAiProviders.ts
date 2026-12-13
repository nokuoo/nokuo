import { computed } from 'vue'
import { getActivePinia } from 'pinia'
import { redactPastedText, type RedactionResult } from '@/components/features/dev-workspace/paste-recognition/paste-redactor'
import { aiService } from '@/services/ai-service'
import { useSettingsStore } from '@/stores/settings'
import type { AiProviderProfile } from '@/types/ai'

export interface DirectAiExecutionPayload {
  provider: AiProviderProfile
  apiKey: string
  redaction: RedactionResult
}

export function useAiProviders() {
  const settingsStore = getActivePinia() ? useSettingsStore() : null

  const readyProviders = computed<AiProviderProfile[]>(() =>
    (settingsStore?.aiConfig.providers ?? []).filter(
      (provider) =>
        provider.baseUrl.trim().length > 0 &&
        provider.model.trim().length > 0 &&
        (!provider.requiresApiKey || Boolean(settingsStore?.hasAiProviderApiKey(provider.id))),
    ),
  )

  const defaultProvider = computed<AiProviderProfile | null>(() => {
    const defId = settingsStore?.aiConfig.defaultProviderId
    return (
      readyProviders.value.find((provider) => provider.id === defId) ??
      readyProviders.value[0] ??
      null
    )
  })

  const canUseAi = computed(
    () => aiService.isSupported() && Boolean(settingsStore?.aiConfig.enabled) && readyProviders.value.length > 0,
  )

  const shouldConfirmBeforeSend = computed(() => Boolean(settingsStore?.aiConfig.confirmBeforeSend))

  function getEndpointHost(baseUrl: string): string {
    try {
      return new URL(baseUrl).host
    } catch {
      return baseUrl
    }
  }

  function openAiSettings() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nokuo-open-ai-settings'))
    }
  }

  function buildConfiguredAiPayload(rawPayload: string): DirectAiExecutionPayload | null {
    const provider = defaultProvider.value
    if (!provider || !settingsStore) return null
    const apiKey = provider.requiresApiKey ? settingsStore.getAiProviderApiKey(provider.id) : ''
    if (provider.requiresApiKey && !apiKey) return null

    const redaction = redactPastedText(rawPayload, {
      enabled: settingsStore.aiConfig.defaultRedaction !== false,
      redactInfrastructure: Boolean(settingsStore.aiConfig.redactInfrastructure),
    })

    return {
      provider,
      apiKey,
      redaction,
    }
  }

  function runAiOrConfirm(
    rawPayload: string,
    openConfirmDialog: () => void,
    executeDirectly: (payload: DirectAiExecutionPayload) => Promise<void> | void,
  ) {
    if (!shouldConfirmBeforeSend.value) {
      const payload = buildConfiguredAiPayload(rawPayload)
      if (payload) {
        void executeDirectly(payload)
        return
      }
    }
    openConfirmDialog()
  }

  return {
    settingsStore,
    readyProviders,
    defaultProvider,
    canUseAi,
    shouldConfirmBeforeSend,
    getEndpointHost,
    openAiSettings,
    buildConfiguredAiPayload,
    runAiOrConfirm,
  }
}
