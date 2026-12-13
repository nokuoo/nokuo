<template>
  <div class="recovery-section">
    <div class="recovery-head">
      <div>
        <h3>{{ $t('settings.recovery.title') }}</h3>
        <p class="desc">{{ $t('settings.recovery.desc') }}</p>
      </div>
    </div>

    <div v-if="!vaultStore.state.vaultConfig?.keys" class="legacy-vault-warning">
      <div class="warning-header">
        <AlertTriangle class="icon" />
        <span>{{ $t('settings.recovery.notEnabled') }}</span>
      </div>
      <p>{{ $t('settings.recovery.legacyWarning') }}</p>

      <div class="upgrade-action">
        <input
          v-if="showUpgradeInput"
          v-model="upgradePassword"
          type="password"
          :placeholder="$t('settings.recovery.verifyPasswordPlaceholder')"
          class="input-field"
        />
        <AppButton variant="primary" size="sm" :disabled="isUpgrading" @click="handleUpgrade">
          {{ isUpgrading ? $t('settings.recovery.upgrading') : (showUpgradeInput ? $t('settings.recovery.upgradeNow') : $t('settings.recovery.enable')) }}
        </AppButton>
      </div>
    </div>

    <div v-else class="recovery-status">
      <div class="status-header">
        <CheckCircle class="icon success" />
        <span>{{ $t('settings.recovery.enabled') }}</span>
      </div>
      <AppButton variant="secondary" size="sm" @click="showRegenerateConfirm = true">
        {{ $t('settings.recovery.regenerate') }}
      </AppButton>
    </div>

    <AppDialog
      :model-value="showRegenerateConfirm"
      :title="newRecoveryKey ? $t('settings.recovery.newKeyTitle') : $t('settings.recovery.regenerateTitle')"
      :description="newRecoveryKey ? $t('settings.recovery.saveWarning') : $t('settings.recovery.warning')"
      width="min(520px, calc(100vw - 32px))"
      :close-on-outside="!isGenerating"
      @update:model-value="handleRegenerateDialogUpdate"
    >
      <div v-if="!newRecoveryKey" class="regenerate-dialog-body">
        <div class="warning-text">
          {{ $t('settings.recovery.warning') }}
        </div>

        <div class="verify-password">
          <label>{{ $t('settings.recovery.verifyPassword') }}</label>
          <input
            v-model="regeneratePassword"
            type="password"
            :placeholder="$t('settings.recovery.enterPassword')"
            class="input-field input-field--full"
          />
        </div>
      </div>

      <div v-else class="new-key-display">
        <div class="key-box">
          <code>{{ newRecoveryKey }}</code>
          <button class="btn-icon" :title="$t('common.copy')" @click="copyKey">
            <Copy v-if="!copied" />
            <Check v-else />
          </button>
        </div>
      </div>

      <template #footer>
        <div class="modal-actions">
          <template v-if="!newRecoveryKey">
            <AppButton variant="ghost" @click="closeRegenerateModal">
              {{ $t('common.cancel') }}
            </AppButton>
            <AppButton variant="danger" :disabled="isGenerating" @click="confirmRegenerate">
              {{ isGenerating ? $t('settings.recovery.generating') : $t('settings.recovery.confirmGenerate') }}
            </AppButton>
          </template>
          <template v-else>
            <AppButton variant="secondary" @click="downloadKey">
              <Download class="icon-sm" /> {{ $t('common.download') }}
            </AppButton>
            <AppButton variant="primary" @click="closeRegenerateModal">
              {{ $t('settings.recovery.saved') }}
            </AppButton>
          </template>
        </div>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { markSelfCopied } from '@/services/clipboard-monitor'
import { AlertTriangle, Check, CheckCircle, Copy, Download } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { notificationService } from '@/services/notification-service'
import { useVaultStore } from '../../../stores/vault'

const { t } = useI18n()
const vaultStore = useVaultStore()
const showUpgradeInput = ref(false)
const newRecoveryKey = ref('')
const copied = ref(false)
const showRegenerateConfirm = ref(false)
const regeneratePassword = ref('')
const upgradePassword = ref('')
const isUpgrading = ref(false)
const isGenerating = ref(false)

async function confirmRegenerate() {
  if (!regeneratePassword.value) return
  isGenerating.value = true
  try {
    const key = await vaultStore.regenerateRecoveryKey(regeneratePassword.value)
    newRecoveryKey.value = key
    regeneratePassword.value = ''
  } catch (e: any) {
    notificationService.error(e.message || t('common.operationFailed'))
  } finally {
    isGenerating.value = false
  }
}

async function handleUpgrade() {
  if (!showUpgradeInput.value) {
    showUpgradeInput.value = true
    return
  }

  if (!upgradePassword.value) return

  isUpgrading.value = true
  try {
    const key = await vaultStore.upgradeVaultSecurity(upgradePassword.value)
    newRecoveryKey.value = key
    showRegenerateConfirm.value = true
    showUpgradeInput.value = false
    upgradePassword.value = ''
  } catch (e: any) {
    notificationService.error(e.message || t('common.upgradeFailed'))
  } finally {
    isUpgrading.value = false
  }
}

function closeRegenerateModal() {
  showRegenerateConfirm.value = false
  setTimeout(() => {
    newRecoveryKey.value = ''
    regeneratePassword.value = ''
    copied.value = false
  }, 300)
}

function handleRegenerateDialogUpdate(open: boolean) {
  if (!open) {
    closeRegenerateModal()
  }
}

function copyKey() {
  if (!newRecoveryKey.value) return
  markSelfCopied(newRecoveryKey.value)
  navigator.clipboard.writeText(newRecoveryKey.value)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

function downloadKey() {
  if (!newRecoveryKey.value) return
  const text = `Nokuo Recovery Key\n\nKey: ${newRecoveryKey.value}\n\nWarning: Keep this file safe and offline. Anyone with this key can access your vault.`
  const blob = new Blob([text], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'nokuo-recovery-key.txt'
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.recovery-section {
  display: grid;
  gap: 0;
  padding: var(--app-space-4);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 94%, var(--app-surface-muted));
  color: var(--app-text-primary);
}

.recovery-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
}

h3 {
  margin: 0;
  font-size: var(--app-font-md);
  color: var(--app-text-primary);
}

.desc {
  margin: 4px 0 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.legacy-vault-warning {
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border-soft);
}

.warning-header {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-bottom: 8px;
  color: var(--app-warning);
  font-weight: 600;
}

.legacy-vault-warning p {
  margin: 0;
  color: var(--app-text-secondary);
  line-height: 1.6;
}

.upgrade-action {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.recovery-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border-soft);
}

.status-header {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  color: var(--app-success);
  font-weight: 600;
}

.input-field {
  flex: 1;
  max-width: 220px;
  padding: 9px var(--app-space-3);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  outline: none;
  transition: border-color var(--app-motion-base), box-shadow var(--app-motion-base);
}

.input-field:focus {
  border-color: var(--app-accent);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.input-field--full {
  width: 100%;
  max-width: none;
}

.regenerate-dialog-body {
  display: grid;
  gap: var(--app-space-4);
}

.warning-text {
  padding: var(--app-space-3);
  border: 1px solid color-mix(in srgb, var(--app-danger) 18%, var(--app-border-soft));
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-danger-soft) 72%, var(--app-surface));
  color: var(--app-danger);
  font-size: var(--app-font-base);
  line-height: 1.5;
}

.verify-password {
  text-align: left;
}

.verify-password label {
  display: block;
  margin-bottom: 8px;
  color: var(--app-text-primary);
  font-size: var(--app-font-md);
  font-weight: 600;
}

.new-key-display {
  display: grid;
  gap: var(--app-space-3);
}

.key-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: var(--app-space-4);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 86%, var(--app-surface-muted));
}

.key-box code {
  color: var(--app-text-primary);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-lg);
  word-break: break-all;
}

.btn-icon {
  display: flex;
  align-items: center;
  padding: var(--app-space-15);
  border: none;
  border-radius: var(--app-radius-md);
  background: none;
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background-color var(--app-motion-base), color var(--app-motion-base);
}

.btn-icon:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.btn-icon:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--app-space-3);
  width: 100%;
}

.icon {
  width: 18px;
  height: 18px;
}

.icon-sm {
  width: 16px;
  height: 16px;
  margin-right: 4px;
}

.success {
  color: var(--app-success);
}

@media (max-width: 720px) {
  .upgrade-action,
  .recovery-status,
  .modal-actions {
    align-items: stretch;
    flex-direction: column;
  }

  .input-field {
    max-width: none;
  }

  .key-box {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
