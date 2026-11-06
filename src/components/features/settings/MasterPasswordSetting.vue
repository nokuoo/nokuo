<template>
  <div class="security-section">
    <div class="security-section-head">
      <div>
        <h3>{{ $t('settings.security.vaultSettings') }}</h3>
        <p>{{ $t('settings.securitySummary.accessControlDesc') }}</p>
      </div>
    </div>

    <div class="security-rows">
      <div class="security-row">
        <div>
          <strong>{{ $t('settings.security.currentVault') }}</strong>
          <span class="value">{{ vaultRootDisplay }}</span>
        </div>
      </div>

      <div class="security-row">
        <div>
          <strong>{{ $t('settings.security.autoLock') }}</strong>
          <span>{{ $t('settings.security.autoLockDesc') }}</span>
        </div>
        <AppSelect
          class="auto-lock-select"
          :model-value="vaultStore.state.autoLockDuration"
          :options="autoLockOptions"
          @update:model-value="handleAutoLockChange"
        />
      </div>
    </div>

    <div class="session-actions">
      <div>
        <h4>{{ $t('settings.securitySummary.sessionActions') }}</h4>
        <p>{{ $t('settings.securitySummary.sessionActionsDesc') }}</p>
      </div>
      <div class="danger-actions">
        <AppButton variant="secondary" size="sm" @click="handleLockVault">{{ $t('settings.security.lockNow') }}</AppButton>
        <AppButton variant="danger" size="sm" @click="handleClearVaultRoot">{{ $t('settings.security.disconnect') }}</AppButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useVaultStore } from '../../../stores/vault'
import { useI18n } from 'vue-i18n'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'

const { t } = useI18n()
const router = useRouter()
const vaultStore = useVaultStore()
const closeSettingsModal = inject<() => void>('closeSettingsModal', () => {})
const vaultRootDisplay = computed(() => vaultStore.state.vaultRoot || t('settings.security.notConnected'))
const autoLockOptions = computed<AppSelectOption[]>(() => [
  { label: t('settings.security.never'), value: 0 },
  { label: t('settings.security.seconds', { n: 30 }), value: 30 },
  { label: t('settings.security.minutes', { n: 1 }), value: 60 },
  { label: t('settings.security.minutes', { n: 5 }), value: 300 },
  { label: t('settings.security.minutes', { n: 30 }), value: 1800 },
  { label: t('settings.security.hour', { n: 1 }), value: 3600 },
])

function handleAutoLockChange(value: string | number) {
  vaultStore.setAutoLockDuration(Number(value))
}

async function handleLockVault() {
  const confirmed = await confirmDialogService.confirm({
    title: t('settings.security.lockNow'),
    message: t('settings.securitySummary.lockConfirm'),
    confirmLabel: t('settings.security.lockNow'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return

  try {
    vaultStore.lock()
    closeSettingsModal()
    router.push('/unlock-vault').catch(err => console.error('[MasterPasswordSetting] Navigation failed:', err))
  } catch (error) {
    console.error('[MasterPasswordSetting] Lock failed with error:', error)
  }
}

async function handleClearVaultRoot() {
  const confirmed = await confirmDialogService.confirm({
    title: t('settings.security.disconnect'),
    message: t('confirm.disconnectVault'),
    confirmLabel: t('settings.security.disconnect'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })

  if (confirmed) {
    try {
      await vaultStore.setVaultRoot(null)
      closeSettingsModal()
      router.push('/welcome').catch(err => console.error('[MasterPasswordSetting] Navigation failed:', err))
    } catch (error) {
      console.error('[MasterPasswordSetting] Disconnect failed with error:', error)
    }
  }
}
</script>

<style scoped>
.security-section {
  display: grid;
  gap: 0;
  padding: var(--app-space-4);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 94%, var(--app-surface-muted));
  color: var(--app-text-primary);
}
.security-section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
}

h3,
h4 {
  margin: 0;
  color: var(--app-text-primary);
}

h3 {
  font-size: var(--app-font-md);
}

h4 {
  font-size: var(--app-font-sm);
}

.security-section-head p,
.session-actions p,
.security-row span {
  margin: 4px 0 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.security-rows {
  display: grid;
}

.security-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 0;
  border-top: 1px solid var(--app-border-soft);
  background: transparent;
}

.security-row > div {
  min-width: 0;
  display: grid;
  gap: var(--app-space-05);
}

.security-row strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.35;
}

.value {
  font-family: var(--app-font-mono);
  font-weight: 600;
  word-break: break-all;
}

.auto-lock-select {
  width: 180px;
  max-width: 100%;
  flex: 0 0 auto;
}

.session-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border-soft);
}

.danger-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.danger-actions :deep(.app-button--secondary) {
  background: var(--app-surface-subtle);
}

@media (max-width: 720px) {
  .security-section-head,
  .security-row,
  .session-actions {
    align-items: flex-start;
    flex-direction: column;
  }

  .auto-lock-select {
    width: 100%;
  }

  .danger-actions {
    display: grid;
  }

  .danger-actions :deep(.app-button) {
    width: 100%;
  }
}
</style>
