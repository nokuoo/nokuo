<template>
  <main class="unlock-page">
    <section class="unlock-shell" :class="{ 'is-compact': mode === 'password' }" :aria-label="modeTitle">
      <section class="unlock-card">
        <header class="unlock-topbar">
          <div class="brand-block">
            <img :src="brandLogo" alt="" class="brand-logo" />
            <div class="brand-copy">
              <div class="brand-name">Nokuo</div>
              <div class="brand-meta">{{ $t('unlockVault.workspaceLabel') }}</div>
            </div>
          </div>

          <div class="vault-pill" :title="vaultStore.state.vaultRoot || ''">
            <span>{{ $t('unlockVault.currentVault') }}</span>
            <strong>{{ currentVaultLabel }}</strong>
          </div>
        </header>

        <div v-if="mode !== 'password'" class="panel-copy">
          <p>{{ modeDesc }}</p>
        </div>

        <form v-if="mode === 'password'" class="unlock-form" @submit.prevent="handleUnlock">
          <label class="sr-only" for="unlock-password">
            {{ $t('unlockVault.passwordLabel') }}
          </label>
          <div class="field">
            <input id="unlock-password" v-model="password" type="password" :placeholder="$t('unlockVault.placeholder')"
              class="input-field" autocomplete="current-password" autofocus @keydown="updateCapsLockState"
              @keyup="updateCapsLockState" @blur="isCapsLockOn = false" />
          </div>

          <p v-if="isCapsLockOn" class="caps-lock-text" role="status">{{ $t('unlockVault.capsLockOn') }}</p>
          <p v-if="errorMsg" class="error-text" role="alert" aria-live="polite">{{ errorMsg }}</p>

          <button class="btn-primary" type="submit" :disabled="isUnlocking || !password">
            {{ isUnlocking ? $t('unlockVault.unlocking') : $t('unlockVault.unlock') }}
          </button>
        </form>

        <form v-else-if="mode === 'recovery'" class="unlock-form" @submit.prevent="handleRecoveryUnlock">
          <label class="sr-only" for="unlock-recovery-key">
            {{ $t('unlockVault.recoveryKeyLabel') }}
          </label>
          <div class="field">
            <input id="unlock-recovery-key" v-model="recoveryKeyInput" placeholder="VAULT-XXXX-XXXX-XXXX"
              class="input-field code-input" autocomplete="off" />
          </div>

          <p v-if="errorMsg" class="error-text" role="alert" aria-live="polite">{{ errorMsg }}</p>

          <button class="btn-primary" type="submit" :disabled="isUnlocking || !recoveryKeyInput">
            {{ isUnlocking ? $t('unlockVault.verifying') : $t('unlockVault.verifyAndUnlock') }}
          </button>
        </form>

        <form v-else class="unlock-form" @submit.prevent="handleReset">
          <label class="sr-only" for="unlock-new-password">
            {{ $t('unlockVault.newPasswordLabel') }}
          </label>
          <div class="field">
            <input id="unlock-new-password" v-model="newPassword" type="password"
              :placeholder="$t('unlockVault.newPassword')" class="input-field" autocomplete="new-password"
              @keydown="updateCapsLockState" @keyup="updateCapsLockState" @blur="isCapsLockOn = false" />
          </div>

          <label class="sr-only" for="unlock-confirm-password">
            {{ $t('unlockVault.confirmPasswordLabel') }}
          </label>
          <div class="field">
            <input id="unlock-confirm-password" v-model="confirmPassword" type="password"
              :placeholder="$t('unlockVault.confirmNewPassword')" class="input-field" autocomplete="new-password"
              @keydown="updateCapsLockState" @keyup="updateCapsLockState" @blur="isCapsLockOn = false" />
          </div>

          <p v-if="isCapsLockOn" class="caps-lock-text" role="status">{{ $t('unlockVault.capsLockOn') }}</p>
          <p v-if="errorMsg" class="error-text" role="alert" aria-live="polite">{{ errorMsg }}</p>

          <button class="btn-primary" type="submit" :disabled="isUnlocking || !newPassword || !confirmPassword">
            {{ $t('unlockVault.reset') }}
          </button>
        </form>

        <div class="footer-actions">
          <button v-if="mode !== 'reset'" class="text-button" type="button"
            @click="mode === 'password' ? switchMode('recovery') : switchMode('password')">
            {{ mode === 'password' ? $t('unlockVault.forgotPassword') : $t('unlockVault.backToLogin') }}
          </button>

          <button class="text-button" type="button" @click="openDocs">
            {{ $t('unlockVault.helpEntry') }}
          </button>
        </div>
      </section>

      <button class="switch-vault" type="button" @click="handleSwitchVault">
        {{ $t('unlockVault.switchVault') }}
      </button>
    </section>

  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useVaultStore } from '../stores/vault'
import { useSyncStore } from '../stores/sync'
import { useI18n } from 'vue-i18n'
import brandLogo from '@/assets/logo.png'
import { host } from '@/platform/host'

const router = useRouter()
const { t } = useI18n()
const vaultStore = useVaultStore()
const syncStore = useSyncStore()
const password = ref('')
const errorMsg = ref('')
const isUnlocking = ref(false)

const mode = ref<'password' | 'recovery' | 'reset'>('password')
const recoveryKeyInput = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const isCapsLockOn = ref(false)
const DOCS_URL = 'https://www.nokuo.xyz/docs'

const modeTitle = computed(() => {
  if (mode.value === 'recovery') return t('unlockVault.recoveryTitle')
  if (mode.value === 'reset') return t('unlockVault.resetTitle')
  return t('unlockVault.unlockTitle')
})

const modeDesc = computed(() => {
  if (mode.value === 'recovery') return t('unlockVault.recoveryDesc')
  if (mode.value === 'reset') return t('unlockVault.resetDesc')
  return t('unlockVault.unlockDesc')
})

const currentVaultLabel = computed(() => {
  const root = vaultStore.state.vaultRoot
  if (!root) return 'Vault'
  const normalized = root.replace(/[\\/]+$/, '')
  return normalized.split(/[\\/]/).pop() || root
})

function switchMode(nextMode: typeof mode.value) {
  mode.value = nextMode
  errorMsg.value = ''
  isCapsLockOn.value = false
}

function openDocs() {
  void host.window.openUrl(DOCS_URL)
}

function updateCapsLockState(event: KeyboardEvent) {
  isCapsLockOn.value = event.getModifierState('CapsLock')
}

async function handleUnlock() {
  if (!password.value) return

  isUnlocking.value = true
  errorMsg.value = ''

  try {
    const success = await vaultStore.unlockVault(password.value)
    if (success) {
      await router.push('/dashboard')
      syncStore.syncOnUnlock()
    } else {
      errorMsg.value = t('unlockVault.errorPassword')
    }
  } catch (e) {
    errorMsg.value = t('unlockVault.errorUnlockFailed')
    console.error(e)
  } finally {
    isUnlocking.value = false
  }
}

async function handleRecoveryUnlock() {
  if (!recoveryKeyInput.value) return
  isUnlocking.value = true
  errorMsg.value = ''
  try {
    const success = await vaultStore.unlockWithRecoveryKey(recoveryKeyInput.value)
    if (success) {
      switchMode('reset')
    } else {
      errorMsg.value = t('unlockVault.errorInvalidKey')
    }
  } catch (e) {
    errorMsg.value = t('unlockVault.errorUnlockFailed')
  } finally {
    isUnlocking.value = false
  }
}

async function handleReset() {
  if (!newPassword.value) {
    errorMsg.value = t('unlockVault.errorEnterNew')
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    errorMsg.value = t('unlockVault.errorMismatch')
    return
  }

  isUnlocking.value = true
  try {
    await vaultStore.resetPassword(newPassword.value)
    await router.push('/dashboard')
    // 恢复密钥解锁后不会经过普通密码解锁分支，这里也必须启动一次云端拉取。
    syncStore.syncOnUnlock()
  } catch (e: any) {
    errorMsg.value = e.message || t('unlockVault.errorResetFailed')
  } finally {
    isUnlocking.value = false
  }
}

async function handleSwitchVault() {
  const currentRoot = vaultStore.state.vaultRoot
  if (currentRoot && typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem('nokuo_return_vault_root', currentRoot)
  }

  await vaultStore.setVaultRoot(null)
  router.push({ path: '/welcome', query: { from: 'unlock' } })
}
</script>

<style scoped>
.unlock-page {
  position: relative;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 34px;
  background: var(--app-bg);
  color: var(--app-text-primary);
  overflow: hidden;
}

.unlock-shell {
  position: relative;
  z-index: 1;
  width: min(520px, 100%);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 18px;
}

.unlock-shell.is-compact {
  width: min(420px, 100%);
}

.unlock-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: var(--app-space-5);
  padding: 0 0 18px;
  border-bottom: 1px solid var(--app-border-soft);
}

.brand-block {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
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
  font-size: var(--app-font-lg);
  font-weight: 700;
  letter-spacing: 0;
}

.brand-meta {
  max-width: 180px;
  margin-top: 3px;
  overflow: hidden;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vault-pill {
  min-width: 0;
  max-width: 240px;
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-2);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  padding: 8px 12px;
  color: var(--app-text-secondary);
  box-shadow: none;
}

.vault-pill span {
  flex: 0 0 auto;
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.vault-pill strong {
  min-width: 0;
  overflow: hidden;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.unlock-card {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface);
  padding: 30px 32px 28px;
  box-shadow: none;
}

.panel-copy {
  margin-bottom: var(--app-space-5);
  text-align: left;
}

.panel-copy p {
  max-width: 360px;
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-md);
  line-height: 1.65;
}

.unlock-form {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.field {
  width: 100%;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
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

.code-input {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  letter-spacing: 0.04em;
}

.error-text {
  margin: 0;
  padding: 10px 13px;
  border: 1px solid color-mix(in srgb, var(--app-danger) 24%, transparent);
  border-radius: var(--app-radius-lg);
  background: var(--app-danger-soft);
  color: var(--app-danger);
  font-size: var(--app-font-base);
  line-height: 1.5;
}

.caps-lock-text {
  margin: -2px 0 0;
  color: var(--app-warning);
  font-size: var(--app-font-sm);
  line-height: 1.4;
}

.btn-primary {
  width: 100%;
  min-height: 42px;
  border: none;
  border-radius: var(--app-radius-md);
  background: var(--app-accent);
  color: var(--app-text-inverse);
  cursor: pointer;
  font-size: var(--app-font-md);
  font-weight: 600;
  box-shadow: none;
  transition: background-color var(--app-motion-base), box-shadow var(--app-motion-base), opacity var(--app-motion-base);
}

.btn-primary:not(:disabled):hover {
  background: var(--app-accent-strong);
}

.btn-primary:disabled {
  cursor: not-allowed;
  opacity: 0.56;
  box-shadow: none;
}

.text-button,
.footer-actions button {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  justify-content: center;
  gap: var(--app-space-15);
  border: none;
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font-size: var(--app-font-base);
  font-weight: 600;
  transition: color var(--app-motion-base);
}

.text-button:hover,
.footer-actions button:hover {
  color: var(--app-text-primary);
}

.footer-actions {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: var(--app-space-4);
  margin-top: 18px;
  padding-top: 2px;
}

.switch-vault {
  align-self: center;
  border: none;
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  font-size: var(--app-font-base);
  font-weight: 600;
  transition: color var(--app-motion-base);
}

.switch-vault:hover {
  color: var(--app-text-primary);
}

.btn-primary:focus-visible,
.text-button:focus-visible,
.footer-actions button:focus-visible,
.switch-vault:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

@media (max-width: 860px) {
  .unlock-page {
    padding: var(--app-space-5);
  }
}

@media (max-width: 520px) {
  .unlock-page {
    align-items: stretch;
    padding: 18px;
  }

  .unlock-shell {
    justify-content: center;
    gap: 14px;
  }

  .unlock-topbar {
    align-items: flex-start;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 20px;
    padding-bottom: 16px;
  }

  .vault-pill {
    width: 100%;
    max-width: none;
    justify-content: space-between;
  }

  .unlock-card {
    border-radius: var(--app-radius-xl);
    padding: 28px 20px 24px;
  }

  .panel-copy {
    margin-bottom: 18px;
  }

  .footer-actions {
    flex-wrap: wrap;
  }
}
</style>
