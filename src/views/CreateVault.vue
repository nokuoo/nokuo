<template>
  <main class="create-vault-container">
    <section class="create-shell">
      <div class="step-card">
        <header class="create-topbar">
          <div class="brand-block">
            <img :src="brandLogo" alt="" class="brand-logo" />
            <div class="brand-copy">
              <div class="brand-name">Nokuo</div>
              <div class="brand-meta">{{ $t('createVault.tagline') }}</div>
            </div>
          </div>
        </header>

        <div class="step-indicator" aria-hidden="true">
          <span :class="{ active: step === 1, done: step > 1 }"></span>
          <span :class="{ active: step === 2, done: step > 2 }"></span>
          <span :class="{ active: step === 3, done: step > 3 }"></span>
          <span :class="{ active: step === 4 }"></span>
        </div>

        <!-- Step 1: Select Directory -->
        <div v-if="step === 1" class="step-content">
          <h2><FolderOpen class="icon-title" /> {{ $t('createVault.selectDir') }}</h2>
          <p class="desc">{{ $t('createVault.selectDirDesc') }}</p>

          <div class="current-path" v-if="selectedPath">
            <FolderOpen class="path-icon" />
            <span class="label">{{ $t('createVault.selected') }}</span>
            <code class="path" :title="selectedPath">{{ selectedPath }}</code>
          </div>

          <div class="actions">
            <button class="btn-secondary" @click="handleSelectDir">
              {{ selectedPath ? $t('createVault.reselect') : $t('createVault.chooseFolder') }}
            </button>
            <button v-if="selectedPath" class="btn-primary" :disabled="isExistingVaultSelected" @click="nextStep">
              {{ $t('createVault.nextStep') }}
            </button>
          </div>

          <p v-if="errorMsg" class="error-text">{{ errorMsg }}</p>
        </div>

        <!-- Step 2: Set Password -->
        <div v-if="step === 2" class="step-content">
          <h2><KeyRound class="icon-title" /> {{ $t('createVault.setPassword') }}</h2>
          
          <div class="form-group">
            <label>{{ $t('createVault.masterPassword') }}</label>
            <input
              type="password"
              v-model="password"
              :placeholder="$t('createVault.passwordPlaceholder')"
              class="input-field"
              autocomplete="new-password"
              autofocus
            />
          </div>
          
          <div class="form-group">
            <label>{{ $t('createVault.confirmPassword') }}</label>
            <input
              type="password"
              v-model="confirmPassword"
              :placeholder="$t('createVault.confirmPlaceholder')"
              class="input-field"
              autocomplete="new-password"
            />
          </div>

          <div class="agreement-panel">
            <label class="agreement-row">
              <input type="checkbox" v-model="hasAcceptedTerms" />
              <span>
                {{ $t('createVault.acceptTermsPrefix') }}
                <button type="button" class="inline-link" @click.prevent="openPolicyDialog('privacy')">
                  {{ $t('createVault.privacyPolicy') }}
                </button>
                {{ $t('createVault.acceptTermsConnector') }}
                <button type="button" class="inline-link" @click.prevent="openPolicyDialog('terms')">
                  {{ $t('createVault.termsOfUse') }}
                </button>
              </span>
            </label>
          </div>

          <p v-if="errorMsg" class="error-text">{{ errorMsg }}</p>

          <div class="actions">
            <button class="btn-secondary" @click="step = 1">{{ $t('createVault.prevStep') }}</button>
            <button class="btn-primary" @click="handleCreate" :disabled="isCreating || !hasAcceptedTerms || isExistingVaultSelected">
              {{ isCreating ? $t('createVault.creating') : $t('createVault.generateVault') }}
            </button>
          </div>
        </div>

        <!-- Recovery Key -->
        <div v-if="step === 3" class="step-content">
          <h2><ShieldCheck class="icon-title" /> {{ $t('createVault.recoveryKey') }}</h2>
          <div class="recovery-warning">
            <p><strong><AlertTriangle :size="14" /> {{ $t('createVault.recoveryWarningTitle') }}</strong>{{ $t('createVault.recoveryWarning') }}</p>
            <p>{{ $t('createVault.recoveryDesc') }}</p>
          </div>

          <div class="recovery-key-box">
            <code>{{ recoveryKey }}</code>
            <div class="key-actions">
              <button class="btn-copy" @click="copyRecoveryKey" :class="{ copied: isCopied }">
                {{ isCopied ? $t('createVault.copied') : $t('createVault.copy') }}
              </button>
              <button class="btn-download" @click="downloadRecoveryKey">
                <Download class="btn-icon" /> {{ $t('createVault.download') }}
              </button>
            </div>
          </div>
          
          <div class="save-instruction" v-html="$t('createVault.saveInstruction')"></div>

          <div class="confirmation">
            <label class="checkbox-label">
              <input type="checkbox" v-model="hasSavedKey" />
              {{ $t('createVault.checkbox') }}
            </label>
          </div>

          <div class="actions">
            <button class="btn-primary" @click="step = 4" :disabled="!hasSavedKey">
              {{ $t('createVault.nextStep') }}
            </button>
          </div>
        </div>

        <!-- Sync Mode -->
        <div v-if="step === 4" class="step-content">
          <h2><RefreshCw class="icon-title" /> {{ $t('createVault.syncModeTitle') }}</h2>
          <p class="desc">{{ $t('createVault.syncModeDesc') }}</p>

          <div class="sync-mode-options" role="radiogroup" :aria-label="$t('createVault.syncModeTitle')">
            <button
              v-for="opt in syncModeOptions"
              :key="opt.value"
              type="button"
              role="radio"
              class="sync-mode-option"
              :class="{ active: selectedSyncMode === opt.value }"
              :aria-checked="selectedSyncMode === opt.value"
              @click="selectedSyncMode = opt.value"
            >
              <component :is="opt.icon" class="sync-mode-option-icon" />
              <span class="sync-mode-option-copy">
                <strong>{{ opt.label }}</strong>
                <span>{{ opt.desc }}</span>
                <small v-if="opt.value === 'account' && !accountStore.isAuthenticated">{{ $t('settings.syncMode.notLoggedIn') }}</small>
              </span>
            </button>
          </div>

          <template v-if="selectedSyncMode === 'account' && !accountStore.isAuthenticated">
            <p class="desc">{{ $t('createVault.syncModeAccountHint') }}</p>
            <div class="actions">
              <button class="btn-secondary" type="button" @click="accountUiStore.openAuthDialog('login')">
                {{ $t('createVault.syncModeAccountLogin') }}
              </button>
            </div>
          </template>
          <p v-if="selectedSyncMode === 's3'" class="desc">{{ $t('createVault.syncModeS3Hint') }}</p>

          <div class="actions">
            <button class="btn-secondary" @click="step = 3">{{ $t('createVault.prevStep') }}</button>
            <button class="btn-primary" @click="finishCreation" :disabled="isApplyingSyncMode">
              {{ $t('createVault.enterVault') }}
            </button>
          </div>
        </div>

        <div class="card-footer">
          <div class="footer-path" v-if="selectedPath">
            <FolderOpen class="path-icon" />
            <span class="label">{{ $t('createVault.selected') }}</span>
            <code class="path" :title="selectedPath">{{ selectedPath }}</code>
          </div>
          <button class="text-button" type="button" @click="openDocs">
            {{ $t('createVault.helpEntry') }}
          </button>
        </div>
      </div>
    </section>

    <HelpDialog
      v-model="showPolicyDialog"
      :title="policyDialogTitle"
      :description="policyDialogDescription"
      :hint="policyDialogHint"
      :items="policyDialogItems"
      :confirm-label="$t('common.close')"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { markSelfCopied } from '@/services/clipboard-monitor'
import { useRouter } from 'vue-router'
import { useVaultStore } from '../stores/vault'
import { useTelemetryStore } from '@/stores/telemetry'
import { useSettingsStore } from '../stores/settings'
import { useAccountStore } from '@/stores/account'
import { useAccountUiStore } from '@/stores/account-ui'
import { notificationService } from '@/services/notification-service'
import type { VaultSyncMode } from '@/services/sync-mode'
import { Cloud, Folder, FolderOpen, KeyRound, RefreshCw, ShieldCheck, Download, AlertTriangle, UserRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import brandLogo from '@/assets/logo.png'
import HelpDialog from '@/components/common/HelpDialog.vue'
import { host } from '@/platform/host'

const router = useRouter()
const { t } = useI18n()
const vaultStore = useVaultStore()
const telemetryStore = useTelemetryStore()
const settingsStore = useSettingsStore()
const accountStore = useAccountStore()
const accountUiStore = useAccountUiStore()
const step = ref(1)
const selectedPath = ref<string | null>(null)
const password = ref('')
const confirmPassword = ref('')
const errorMsg = ref('')
const isCreating = ref(false)
const recoveryKey = ref('')
const hasSavedKey = ref(false)
const isCopied = ref(false)
const hasAcceptedTerms = ref(true)
const selectedSyncMode = ref<VaultSyncMode>('local')
const isApplyingSyncMode = ref(false)
const syncModeOptions = computed(() => [
  { value: 'local' as VaultSyncMode, icon: Folder, label: t('settings.syncMode.local'), desc: t('settings.syncMode.localDesc') },
  { value: 'account' as VaultSyncMode, icon: UserRound, label: t('settings.syncMode.account'), desc: t('settings.syncMode.accountDesc') },
  { value: 's3' as VaultSyncMode, icon: Cloud, label: t('settings.syncMode.s3'), desc: t('settings.syncMode.s3Desc') },
])
const showPolicyDialog = ref(false)
const policyDialogType = ref<'privacy' | 'terms'>('privacy')
const isExistingVaultSelected = computed(() => !!selectedPath.value && !!vaultStore.state.vaultConfig)
const DOCS_URL = 'https://www.nokuo.xyz/docs'
const policyDialogTitle = computed(() => t(`createVault.${policyDialogType.value}Title`))
const policyDialogDescription = computed(() => t(`createVault.${policyDialogType.value}Description`))
const policyDialogHint = computed(() => t(`createVault.${policyDialogType.value}Hint`))
const policyDialogItems = computed(() => {
  const prefix = policyDialogType.value === 'privacy' ? 'privacyPolicyItem' : 'termsItem'
  return [1, 2, 3, 4].map(index => t(`createVault.${prefix}${index}`))
})

async function handleSelectDir() {
  errorMsg.value = ''
  try {
    const path = await vaultStore.selectVaultRoot()
    if (path) {
      selectedPath.value = path
      if (vaultStore.state.vaultConfig) {
        errorMsg.value = t('createVault.errorExistingVault')
        return
      }
    }
  } catch (e: any) {
    errorMsg.value = e.message || t('createVault.errorFailed')
  }
}

function nextStep() {
  if (isExistingVaultSelected.value) {
    errorMsg.value = t('createVault.errorExistingVault')
    return
  }
  if (!selectedPath.value) {
    errorMsg.value = t('createVault.errorSelectDir')
    return
  }
  errorMsg.value = ''
  step.value = 2
}

function openDocs() {
  void host.window.openUrl(DOCS_URL)
}

function openPolicyDialog(type: 'privacy' | 'terms') {
  policyDialogType.value = type
  showPolicyDialog.value = true
}

async function handleCreate() {
  errorMsg.value = ''
  if (!selectedPath.value) {
    errorMsg.value = t('createVault.errorSelectDir')
    return
  }
  if (isExistingVaultSelected.value) {
    errorMsg.value = t('createVault.errorExistingVault')
    return
  }
  if (!password.value) {
    errorMsg.value = t('createVault.errorEmpty')
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMsg.value = t('createVault.errorMismatch')
    return
  }
  if (!hasAcceptedTerms.value) {
    errorMsg.value = t('createVault.errorTermsRequired')
    return
  }

  isCreating.value = true
  try {
    telemetryStore.updateSettings({
      diagnosticsEnabled: true,
      productAnalyticsEnabled: false,
    })
    const key = await vaultStore.createVault(password.value)
    if (typeof key === 'string') {
      recoveryKey.value = key
      step.value = 3
    } else {
      router.push('/dashboard')
    }
  } catch (e: any) {
    errorMsg.value = e.message || t('createVault.errorFailed')
  } finally {
    isCreating.value = false
  }
}

function copyRecoveryKey() {
  if (recoveryKey.value) {
    markSelfCopied(recoveryKey.value)
    navigator.clipboard.writeText(recoveryKey.value)
    isCopied.value = true
    setTimeout(() => isCopied.value = false, 2000)
  }
}

function downloadRecoveryKey() {
  if (!recoveryKey.value) return
  const text = `Nokuo Recovery Key\n\nKey: ${recoveryKey.value}\n\nWarning: Keep this file safe and offline. Anyone with this key can access your vault.`
  const blob = new Blob([text], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'nokuo-recovery-key.txt'
  a.click()
  URL.revokeObjectURL(url)
}

async function finishCreation() {
  if (isApplyingSyncMode.value) return

  // 同步方式只是意向：应用失败时仅提示，绝不阻塞进入 Vault（之后可在设置里切换）。
  if (selectedSyncMode.value === 'account' && accountStore.isAuthenticated) {
    isApplyingSyncMode.value = true
    try {
      await vaultStore.setVaultSyncMode('account')
    } catch (e: any) {
      notificationService.warning(e?.message || t('createVault.syncModeApplyFailed'))
    } finally {
      isApplyingSyncMode.value = false
    }
  } else if (selectedSyncMode.value === 's3') {
    const cfg = settingsStore.s3Config
    const configured = cfg.endpoint?.trim() && cfg.accessKeyId?.trim() && cfg.secretAccessKey?.trim() && cfg.bucket?.trim()
    if (configured) {
      isApplyingSyncMode.value = true
      try {
        await vaultStore.setVaultSyncMode('s3')
      } catch (e: any) {
        notificationService.warning(e?.message || t('createVault.syncModeApplyFailed'))
      } finally {
        isApplyingSyncMode.value = false
      }
    } else {
      notificationService.info(t('createVault.syncModeS3Pending'))
    }
  }

  router.push('/dashboard')
}
</script>

<style scoped>
.create-vault-container {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 34px;
  background: var(--app-bg);
  color: var(--app-text-primary);
  overflow: hidden;
}

.create-shell {
  width: min(560px, 100%);
  max-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.create-topbar {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-bottom: 24px;
  padding: 0 0 18px;
  border-bottom: 1px solid var(--app-border-soft);
}

.brand-block {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-logo {
  width: 40px;
  height: 40px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  box-shadow: none;
}

.brand-copy {
  min-width: 0;
}

.brand-name {
  color: var(--app-text-primary);
  font-size: 16px;
  font-weight: 700;
}

.brand-meta {
  max-width: 380px;
  margin-top: 3px;
  overflow: hidden;
  color: var(--app-text-muted);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 18px;
}

.text-button {
  border: 0;
  background: transparent;
  min-height: auto;
  padding: 0;
  color: var(--app-text-muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
}

.card-footer .text-button {
  flex: 0 0 auto;
  margin-left: auto;
}

.text-button:hover {
  color: var(--app-text-primary);
  transform: none;
  box-shadow: none;
}

.step-card {
  width: 100%;
  max-height: calc(100vh - 120px);
  overflow-y: auto;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface);
  padding: 30px 32px 28px;
  box-shadow: none;
}

.step-indicator {
  display: flex;
  gap: 8px;
  margin-bottom: 26px;
}

.step-indicator span {
  height: 6px;
  flex: 1;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
}

.step-indicator span.active,
.step-indicator span.done {
  background: var(--app-accent);
}

.step-content {
  text-align: left;
}

.icon-title {
  width: 22px;
  height: 22px;
  margin-right: 8px;
  color: var(--app-text-secondary);
  vertical-align: text-bottom;
}

h2 {
  display: flex;
  align-items: center;
  margin-bottom: 12px;
  color: var(--app-text-primary);
  font-size: 24px;
  line-height: 1.22;
  letter-spacing: 0;
}

.desc {
  color: var(--app-text-secondary);
  font-size: 14px;
  margin-bottom: 24px;
  line-height: 1.65;
}

.current-path {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  gap: 6px;
  background: color-mix(in srgb, var(--app-surface-muted) 62%, transparent);
  padding: 5px 8px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  vertical-align: top;
}

.path-icon {
  flex: 0 0 auto;
  width: 13px;
  height: 13px;
  color: var(--app-text-muted);
}

.label {
  flex: 0 0 auto;
  color: var(--app-text-muted);
  font-size: 12px;
  font-weight: 600;
}

.path {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-secondary);
  font-size: 12px;
  font-family: var(--app-font-mono);
}

.footer-path {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  gap: 6px;
  color: var(--app-text-muted);
}

.footer-path .path {
  max-width: 300px;
}

.actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  flex-wrap: wrap;
}

.btn-primary, .btn-secondary {
  flex: 1;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  transition: background-color var(--app-motion-base), border-color var(--app-motion-base), color var(--app-motion-base), box-shadow var(--app-motion-base);
}

.btn-primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  box-shadow: none;
}

.btn-primary:not(:disabled):hover {
  background: var(--app-accent-strong);
}

.btn-primary:disabled {
  opacity: 0.56;
  box-shadow: none;
  cursor: not-allowed;
}

.btn-secondary {
  border-color: var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.form-group {
  margin-bottom: 16px;
}

.form-group label {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--app-text-primary);
}

.input-field {
  width: 100%;
  min-height: var(--app-control-lg);
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  outline: none;
  background: var(--app-surface);
  color: var(--app-text-primary);
  font-size: var(--app-font-md);
  transition: border-color var(--app-motion-base), box-shadow var(--app-motion-base), background-color var(--app-motion-base);
}

.input-field::placeholder {
  color: var(--app-text-placeholder);
}

.input-field:focus {
  border-color: var(--app-accent);
  background: var(--app-surface);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.checkbox-group {
  margin-bottom: 16px;
  font-size: 14px;
  color: var(--app-text-secondary);
}

.agreement-panel {
  margin-top: 12px;
  padding: 0 2px;
}

.agreement-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1.55;
}

.agreement-row input {
  width: 14px;
  height: 14px;
  margin-top: 2px;
}

.inline-link {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--app-text-secondary);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.inline-link:hover {
  color: var(--app-accent);
}

.inline-link:focus-visible {
  outline: none;
  box-shadow: 0 2px 0 var(--app-focus-ring);
}

.error-text {
  margin: 14px 0 0;
  width: 100%;
  box-sizing: border-box;
  padding: 10px 13px;
  border: 1px solid color-mix(in srgb, var(--app-danger) 24%, transparent);
  border-radius: var(--app-radius-lg);
  background: var(--app-danger-soft);
  color: var(--app-danger);
  font-size: 13px;
  line-height: 1.5;
}

.recovery-warning {
  background: var(--app-warning-soft);
  border: 1px solid color-mix(in srgb, var(--app-warning) 24%, transparent);
  padding: 12px 14px;
  border-radius: var(--app-radius-lg);
  margin-bottom: 20px;
  font-size: 14px;
  color: var(--app-text-secondary);
  line-height: 1.6;
}

.recovery-warning strong {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--app-warning);
}

.recovery-key-box {
  background: var(--app-surface-muted);
  border: 1px solid var(--app-border-soft);
  padding: 16px;
  border-radius: var(--app-radius-lg);
  margin-bottom: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.recovery-key-box code {
  font-family: var(--app-font-mono);
  font-size: 16px;
  color: var(--app-text-primary);
  word-break: break-all;
  text-align: center;
}

.key-actions {
  display: flex;
  gap: 10px;
}

.btn-copy {
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  padding: 8px 12px;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
}

.btn-copy.copied {
  border-color: var(--app-success);
  color: var(--app-success);
}

.save-instruction {
  text-align: center;
  color: var(--app-text-secondary);
  margin-bottom: 20px;
  font-size: 14px;
}

.confirmation {
  margin-bottom: 24px;
  display: flex;
  justify-content: center;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}

.btn-download {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  border: none;
  padding: 8px 12px;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
}

.btn-download:hover {
  background: var(--app-accent-strong);
}

.btn-secondary:hover,
.btn-copy:hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

.text-button:focus-visible,
.btn-primary:focus-visible,
.btn-secondary:focus-visible,
.btn-copy:focus-visible,
.btn-download:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.btn-icon {
  width: 14px;
  height: 14px;
}

@media (max-width: 620px) {
  .create-vault-container {
    align-items: stretch;
    padding: 18px;
  }

  .create-shell {
    justify-content: center;
  }

  .create-topbar {
    align-items: flex-start;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 20px;
    padding-bottom: 16px;
  }

  .card-footer {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
    margin-top: 16px;
  }

  .footer-path {
    width: 100%;
  }

  .step-card {
    max-height: calc(100vh - 132px);
    border-radius: var(--app-radius-xl);
    padding: 28px 20px 24px;
  }

  .actions,
  .key-actions {
    flex-direction: column;
  }

  .btn-primary,
  .btn-secondary,
  .btn-copy,
  .btn-download {
    width: 100%;
  }
}

.sync-mode-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 16px 0;
}

.sync-mode-option {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  text-align: left;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
}

.sync-mode-option.active {
  border-color: var(--app-accent);
  color: var(--app-text-primary);
}

.sync-mode-option-icon {
  flex: none;
  width: 20px;
  height: 20px;
  margin-top: 2px;
}

.sync-mode-option-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sync-mode-option-copy strong {
  color: var(--app-text-primary);
}

.sync-mode-option-copy small {
  color: var(--app-text-muted);
}
</style>
