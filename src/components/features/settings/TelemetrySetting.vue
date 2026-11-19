<template>
  <div class="telemetry-panel">
    <div class="settings-card">
      <div class="section-head">
        <div>
          <h3>{{ t('settings.privacy.title') }}</h3>
          <p>{{ t('settings.privacy.desc') }}</p>
        </div>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.privacy.diagnosticsTitle') }}</strong>
          <span>{{ t('settings.privacy.diagnosticsDesc') }}</span>
        </div>
        <div class="row-actions">
          <AppButton variant="ghost" size="sm" class="privacy-help-action" @click="showPrivacyDetails = true">
            <Info :size="14" />
            {{ t('settings.privacy.detailsAction') }}
          </AppButton>
          <button
            type="button"
            class="switch"
            :class="{ checked: telemetryStore.settings.diagnosticsEnabled }"
            :aria-pressed="telemetryStore.settings.diagnosticsEnabled"
            @click="toggleDiagnostics"
          >
            <span></span>
          </button>
        </div>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ t('settings.privacy.productTitle') }}</strong>
          <span>{{ t('settings.privacy.productDesc') }}</span>
        </div>
        <div class="row-actions">
          <button
            type="button"
            class="switch"
            :class="{ checked: telemetryStore.settings.productAnalyticsEnabled }"
            :aria-pressed="telemetryStore.settings.productAnalyticsEnabled"
            @click="toggleProductAnalytics"
          >
            <span></span>
          </button>
        </div>
      </div>

      <div class="settings-row is-block">
        <div class="settings-row-copy">
          <strong>{{ t('settings.privacy.anonymousIdTitle') }}</strong>
          <span>{{ t('settings.privacy.anonymousIdDesc') }}</span>
        </div>
        <div class="action-bar">
          <span class="id-pill">{{ telemetryStore.maskedInstallationId }}</span>
          <AppButton variant="secondary" size="sm" @click="resetInstallationId">
            {{ t('settings.privacy.resetAnonymousId') }}
          </AppButton>
          <span v-if="statusMessage" class="feedback-pill success">{{ statusMessage }}</span>
        </div>
      </div>
    </div>

    <HelpDialog
      v-model="showPrivacyDetails"
      :title="t('settings.privacy.detailsTitle')"
      :description="t('settings.privacy.detailsDescription')"
      :hint="t('settings.privacy.detailsHint')"
      :items="privacyDetailItems"
      :confirm-label="t('common.close')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Info } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import HelpDialog from '@/components/common/HelpDialog.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import { useTelemetryStore } from '@/stores/telemetry'

const { t } = useI18n()
const telemetryStore = useTelemetryStore()
const statusMessage = ref('')
const showPrivacyDetails = ref(false)
const privacyDetailItems = computed(() => [
  t('settings.privacy.detailStability'),
  t('settings.privacy.detailProduct'),
  t('settings.privacy.detailLocalFirst'),
  t('settings.privacy.detailStorage'),
  t('settings.privacy.detailIdentity'),
])

const toggleDiagnostics = () => {
  telemetryStore.updateSettings({
    diagnosticsEnabled: !telemetryStore.settings.diagnosticsEnabled,
  })
}

const toggleProductAnalytics = () => {
  telemetryStore.updateSettings({
    productAnalyticsEnabled: !telemetryStore.settings.productAnalyticsEnabled,
  })
}

const resetInstallationId = async () => {
  await telemetryStore.resetInstallationId()
  statusMessage.value = t('settings.privacy.resetSuccess')
  window.setTimeout(() => {
    statusMessage.value = ''
  }, 2500)
}
</script>

<style scoped>
.telemetry-panel {
  display: grid;
  gap: 10px;
}

.settings-card {
  padding: var(--app-space-3) 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin-bottom: 10px;
}

.section-head.compact {
  display: grid;
  justify-content: stretch;
}

.section-head h3 {
  margin: 0;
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

.id-pill,
.feedback-pill {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 0 10px;
  border-radius: var(--app-radius-pill);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.id-pill {
  border: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 76%, var(--app-surface-muted));
  color: var(--app-text-secondary);
}

.feedback-pill.success {
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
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

.settings-row.is-block {
  display: grid;
  align-items: start;
  justify-content: stretch;
  gap: 10px;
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

.action-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
}

.privacy-help-action {
  gap: 6px;
  border: 1px solid var(--app-border-soft);
  color: var(--app-text-primary);
  font-weight: 650;
}

.privacy-help-action:hover {
  border-color: color-mix(in srgb, var(--app-info) 32%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-info-soft) 36%, var(--app-surface));
  color: var(--app-info);
}

@media (max-width: 900px) {
  .section-head,
  .settings-row,
  .action-bar,
  .row-actions {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
