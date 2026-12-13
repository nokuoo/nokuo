<template>
  <div class="ai-settings-panel">
    <AppAlert
      type="warning"
      :title="t('settings.ai.privacyBannerTitle')"
    >
      <p class="ai-banner-text">{{ t('settings.ai.privacyBannerDesc') }}</p>
    </AppAlert>

    <div class="settings-card">
      <div class="section-head">
        <div>
          <h3>{{ t('settings.ai.behaviorTitle') }}</h3>
          <p>{{ t('settings.ai.behaviorDesc') }}</p>
        </div>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.ai.enableTitle') }}</strong>
          <span>{{ t('settings.ai.enableDesc') }}</span>
        </div>
        <button
          type="button"
          class="switch"
          :class="{ checked: settingsStore.aiConfig.enabled }"
          :aria-pressed="settingsStore.aiConfig.enabled"
          @click="toggleEnabled"
        >
          <span></span>
        </button>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.ai.defaultRedactionTitle') }}</strong>
          <span>{{ t('settings.ai.defaultRedactionDesc') }}</span>
        </div>
        <button
          type="button"
          class="switch"
          :class="{ checked: settingsStore.aiConfig.defaultRedaction }"
          :aria-pressed="settingsStore.aiConfig.defaultRedaction"
          @click="toggleDefaultRedaction"
        >
          <span></span>
        </button>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.ai.infraRedactionTitle') }}</strong>
          <span>{{ t('settings.ai.infraRedactionDesc') }}</span>
        </div>
        <button
          type="button"
          class="switch"
          :class="{ checked: settingsStore.aiConfig.redactInfrastructure }"
          :aria-pressed="settingsStore.aiConfig.redactInfrastructure"
          @click="toggleRedactInfra"
        >
          <span></span>
        </button>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.ai.confirmBeforeSendTitle') }}</strong>
          <span>{{ t('settings.ai.confirmBeforeSendDesc') }}</span>
        </div>
        <button
          type="button"
          class="switch"
          :class="{ checked: settingsStore.aiConfig.confirmBeforeSend }"
          :aria-pressed="settingsStore.aiConfig.confirmBeforeSend"
          @click="toggleConfirmBeforeSend"
        >
          <span></span>
        </button>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.ai.clipboardWatchTitle') }}</strong>
          <span>{{ t('settings.ai.clipboardWatchDesc') }}</span>
        </div>
        <div class="clipboard-watch-select">
          <AppSelect
            :model-value="settingsStore.aiConfig.clipboardWatchMode"
            :options="clipboardWatchOptions"
            @update:model-value="handleWatchModeChange"
          />
        </div>
      </div>
    </div>

    <div class="settings-card">
      <div class="section-head inline">
        <div class="section-head__copy">
          <h3>{{ t('settings.ai.providersTitle') }}</h3>
          <p>{{ t('settings.ai.providersDesc') }}</p>
        </div>
        <AppButton variant="primary" size="sm" class="section-head__action" @click="openAddDialog">
          <Plus :size="14" />
          {{ t('settings.ai.addProvider') }}
        </AppButton>
      </div>

      <div v-if="settingsStore.aiConfig.providers.length === 0" class="ai-empty-providers">
        <strong>{{ t('settings.ai.noProvidersTitle') }}</strong>
        <span>{{ t('settings.ai.noProvidersDesc') }}</span>
      </div>

      <div v-else class="ai-provider-list">
        <div
          v-for="provider in settingsStore.aiConfig.providers"
          :key="provider.id"
          class="ai-provider-card"
          :class="{ 'is-default': settingsStore.aiConfig.defaultProviderId === provider.id }"
        >
          <div class="ai-provider-main">
            <div class="ai-provider-title-row">
              <strong>{{ provider.name }}</strong>
              <span class="ai-badge">{{ provider.kind === 'anthropic' ? 'Anthropic' : 'OpenAI' }}</span>
              <span class="ai-badge" :class="provider.isLocal ? 'is-local' : 'is-remote'">
                {{ provider.isLocal ? t('settings.ai.localBadge') : t('settings.ai.remoteBadge') }}
              </span>
              <span v-if="settingsStore.aiConfig.defaultProviderId === provider.id" class="ai-badge is-primary">
                {{ t('settings.ai.defaultBadge') }}
              </span>
            </div>

            <div class="ai-provider-meta">
              <span>{{ provider.model || t('settings.ai.noModelSelected') }}</span>
              <span>·</span>
              <span class="ai-provider-url">{{ provider.baseUrl }}</span>
              <span>·</span>
              <span>
                <template v-if="!provider.requiresApiKey">
                  {{ t('settings.ai.keyNotRequired') }}
                </template>
                <template v-else-if="settingsStore.hasAiProviderApiKey(provider.id)">
                  {{ t('settings.ai.keyEncryptedStored') }}
                </template>
                <template v-else>
                  {{ t('settings.ai.keyMissing') }}
                </template>
              </span>
            </div>
          </div>

          <div class="ai-provider-actions">
            <AppButton
              v-if="settingsStore.aiConfig.defaultProviderId !== provider.id"
              variant="ghost"
              size="sm"
              @click="settingsStore.setDefaultAiProvider(provider.id)"
            >
              {{ t('settings.ai.setDefault') }}
            </AppButton>
            <AppButton variant="secondary" size="sm" @click="openEditDialog(provider)">
              <Pencil :size="13" />
              {{ t('common.edit') }}
            </AppButton>
            <AppButton variant="ghost" size="sm" @click="handleDelete(provider)">
              <Trash2 :size="13" />
            </AppButton>
          </div>
        </div>
      </div>
    </div>

    <AiProviderEditorDialog
      v-model="editorOpen"
      :provider="editingProvider"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import type { ClipboardWatchMode } from '@/services/clipboard-monitor'
import { useSettingsStore } from '@/stores/settings'
import type { AiProviderProfile } from '@/types/ai'
import AiProviderEditorDialog from './AiProviderEditorDialog.vue'

const { t } = useI18n()
const settingsStore = useSettingsStore()

const editorOpen = ref(false)
const editingProvider = ref<AiProviderProfile | null>(null)

const clipboardWatchOptions = computed<AppSelectOption[]>(() => [
  { value: 'on-focus', label: t('settings.ai.clipboardWatchModes.onFocus') },
  { value: 'polling', label: t('settings.ai.clipboardWatchModes.polling') },
  { value: 'off', label: t('settings.ai.clipboardWatchModes.off') },
])

function handleWatchModeChange(value: string | number | null | undefined) {
  const mode = value === 'off' || value === 'polling' ? value : 'on-focus'
  settingsStore.setAiPasteSettings({ clipboardWatchMode: mode as ClipboardWatchMode })
}

function toggleEnabled() {
  settingsStore.setAiPasteSettings({ enabled: !settingsStore.aiConfig.enabled })
}

function toggleDefaultRedaction() {
  settingsStore.setAiPasteSettings({ defaultRedaction: !settingsStore.aiConfig.defaultRedaction })
}

function toggleRedactInfra() {
  settingsStore.setAiPasteSettings({ redactInfrastructure: !settingsStore.aiConfig.redactInfrastructure })
}

function toggleConfirmBeforeSend() {
  settingsStore.setAiPasteSettings({ confirmBeforeSend: !settingsStore.aiConfig.confirmBeforeSend })
}

function openAddDialog() {
  editingProvider.value = null
  editorOpen.value = true
}

function openEditDialog(provider: AiProviderProfile) {
  editingProvider.value = provider
  editorOpen.value = true
}

async function handleDelete(provider: AiProviderProfile) {
  const confirmed = await confirmDialogService.confirm({
    title: t('settings.ai.deleteConfirmTitle'),
    message: t('settings.ai.deleteConfirmMessage', { name: provider.name }),
    confirmLabel: t('common.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  await settingsStore.deleteAiProvider(provider.id)
}
</script>

<style scoped>
.ai-settings-panel {
  display: grid;
  gap: 12px;
}

.settings-card {
  padding: var(--app-space-3) 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.section-head {
  display: grid;
  gap: 4px;
  margin-bottom: 10px;
}

.section-head.inline {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.section-head__copy {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 4px;
}

.section-head__action {
  flex-shrink: 0;
}

.section-head h3 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.35;
  font-weight: 650;
}

.section-head p {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.ai-banner-text {
  margin: 0;
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  min-width: 0;
  padding: 11px 0;
  border-top: 1px solid var(--app-border-soft);
}

.settings-row:last-child {
  padding-bottom: 2px;
}

.clipboard-watch-select {
  width: 240px;
  flex-shrink: 0;
}

.settings-row-copy {
  min-width: 0;
  display: grid;
  gap: var(--app-space-1);
}

.settings-row-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}

.settings-row-copy span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.switch {
  width: 42px;
  height: 24px;
  border: 0;
  border-radius: var(--app-radius-pill);
  background: rgba(136, 147, 162, 0.45);
  cursor: pointer;
  padding: 3px;
  flex: 0 0 auto;
}

.switch span {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--app-surface);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
  transition: transform var(--app-motion-base);
}

.switch.checked {
  background: var(--app-accent);
}

.switch.checked span {
  transform: translateX(18px);
}

.ai-empty-providers {
  display: grid;
  gap: 4px;
  padding: 16px;
  border: 1px dashed var(--app-border);
  border-radius: var(--app-radius-md);
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.ai-empty-providers strong {
  color: var(--app-text-primary);
}

.ai-provider-list {
  display: grid;
  gap: 8px;
}

.ai-provider-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
}

.ai-provider-card.is-default {
  border-color: color-mix(in srgb, var(--app-accent) 45%, var(--app-border));
}

.ai-provider-main {
  min-width: 0;
  display: grid;
  gap: 4px;
}

.ai-provider-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.ai-provider-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.ai-provider-url {
  font-family: var(--app-font-mono);
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--app-radius-pill);
  font-size: 11px;
  font-weight: 600;
  border: 1px solid var(--app-border-soft);
  color: var(--app-text-secondary);
}

.ai-badge.is-local {
  color: var(--app-success);
  border-color: color-mix(in srgb, var(--app-success) 30%, var(--app-border));
}

.ai-badge.is-remote {
  color: var(--app-warning);
  border-color: color-mix(in srgb, var(--app-warning) 30%, var(--app-border));
}

.ai-badge.is-primary {
  color: var(--app-accent);
  background: var(--app-accent-soft);
  border-color: color-mix(in srgb, var(--app-accent) 30%, var(--app-border));
}

.ai-provider-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

@media (max-width: 640px) {
  .section-head.inline {
    flex-direction: column;
    align-items: stretch;
  }

  .ai-provider-card {
    flex-direction: column;
    align-items: stretch;
  }

  .ai-provider-actions {
    justify-content: flex-end;
  }
}
</style>
