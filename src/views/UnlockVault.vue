<template>
  <main class="unlock-page">
    <section class="unlock-shell" :aria-label="modeTitle">
      <section class="unlock-card">
        <header class="unlock-topbar">
          <div class="brand-block">
            <img :src="brandLogo" alt="" class="brand-logo" />
            <div class="brand-name">Nokuo</div>
          </div>

          <div class="vault-pill" :title="vaultStore.state.vaultRoot || ''">
            <span class="sr-only">{{ $t('unlockVault.currentVault') }}:</span>
            <FolderOpen class="vault-pill-icon" aria-hidden="true" />
            <strong>{{ currentVaultLabel }}</strong>
          </div>
        </header>

        <div v-if="mode !== 'password'" class="panel-copy">
          <h1 class="panel-title">{{ modeTitle }}</h1>
          <p>{{ modeDesc }}</p>
        </div>

        <form v-if="mode === 'password'" class="unlock-form" :class="{ 'is-shaking': isShaking }"
          @submit.prevent="handleUnlock" @animationend="isShaking = false">
          <label class="sr-only" for="unlock-password">
            {{ $t('unlockVault.passwordLabel') }}
          </label>
          <div class="field">
            <input id="unlock-password" ref="passwordInputRef" v-model="password"
              :type="showPassword ? 'text' : 'password'" :placeholder="$t('unlockVault.placeholder')"
              class="input-field has-trailing-action" autocomplete="current-password" autofocus
              :aria-invalid="errorMsg ? 'true' : undefined" spellcheck="false"
              @input="clearError" @keydown="updateCapsLockState" @keyup="updateCapsLockState"
              @blur="isCapsLockOn = false" />
            <button class="field-toggle" type="button"
              :aria-label="showPassword ? $t('unlockVault.hidePassword') : $t('unlockVault.showPassword')"
              :aria-pressed="showPassword" tabindex="-1" @click="showPassword = !showPassword">
              <EyeOff v-if="showPassword" :size="17" aria-hidden="true" />
              <Eye v-else :size="17" aria-hidden="true" />
            </button>
          </div>

          <div class="error-slot" aria-live="polite">
            <p v-if="errorMsg" class="form-error" role="alert">
              <CircleAlert class="error-icon" aria-hidden="true" />
              {{ errorMsg }}
            </p>
            <p v-else-if="isCapsLockOn" class="caps-lock-text" role="status">{{ $t('unlockVault.capsLockOn') }}</p>
          </div>

          <button class="btn-primary" type="submit" :disabled="isUnlocking || !password">
            <LoaderCircle v-if="isUnlocking" class="spinner" :size="16" aria-hidden="true" />
            {{ isUnlocking ? $t('unlockVault.unlocking') : $t('unlockVault.unlock') }}
          </button>
        </form>

        <form v-else-if="mode === 'recovery'" class="unlock-form" :class="{ 'is-shaking': isShaking }"
          @submit.prevent="handleRecoveryUnlock" @animationend="isShaking = false">
          <label class="sr-only" for="unlock-recovery-key">
            {{ $t('unlockVault.recoveryKeyLabel') }}
          </label>
          <div class="field">
            <input id="unlock-recovery-key" ref="recoveryInputRef" v-model="recoveryKeyInput"
              placeholder="VAULT-XXXX-XXXX-XXXX" class="input-field code-input" autocomplete="off"
              :aria-invalid="errorMsg ? 'true' : undefined" spellcheck="false" autocapitalize="characters"
              @input="clearError" />
          </div>

          <div class="error-slot" aria-live="polite">
            <p v-if="errorMsg" class="form-error" role="alert">
              <CircleAlert class="error-icon" aria-hidden="true" />
              {{ errorMsg }}
            </p>
          </div>

          <button class="btn-primary" type="submit" :disabled="isUnlocking || !recoveryKeyInput">
            <LoaderCircle v-if="isUnlocking" class="spinner" :size="16" aria-hidden="true" />
            {{ isUnlocking ? $t('unlockVault.verifying') : $t('unlockVault.verifyAndUnlock') }}
          </button>
        </form>

        <form v-else class="unlock-form" :class="{ 'is-shaking': isShaking }"
          @submit.prevent="handleReset" @animationend="isShaking = false">
          <label class="sr-only" for="unlock-new-password">
            {{ $t('unlockVault.newPasswordLabel') }}
          </label>
          <div class="field">
            <input id="unlock-new-password" ref="newPasswordInputRef" v-model="newPassword"
              :type="showNewPassword ? 'text' : 'password'" :placeholder="$t('unlockVault.newPassword')"
              class="input-field has-trailing-action" autocomplete="new-password"
              :aria-invalid="errorMsg ? 'true' : undefined" spellcheck="false" @input="clearError"
              @keydown="updateCapsLockState" @keyup="updateCapsLockState" @blur="isCapsLockOn = false" />
            <button class="field-toggle" type="button"
              :aria-label="showNewPassword ? $t('unlockVault.hidePassword') : $t('unlockVault.showPassword')"
              :aria-pressed="showNewPassword" tabindex="-1" @click="showNewPassword = !showNewPassword">
              <EyeOff v-if="showNewPassword" :size="17" aria-hidden="true" />
              <Eye v-else :size="17" aria-hidden="true" />
            </button>
          </div>

          <label class="sr-only" for="unlock-confirm-password">
            {{ $t('unlockVault.confirmPasswordLabel') }}
          </label>
          <div class="field">
            <input id="unlock-confirm-password" v-model="confirmPassword"
              :type="showConfirmPassword ? 'text' : 'password'"
              :placeholder="$t('unlockVault.confirmNewPassword')"
              class="input-field has-trailing-action" autocomplete="new-password"
              :aria-invalid="errorMsg ? 'true' : undefined" spellcheck="false" @input="clearError"
              @keydown="updateCapsLockState" @keyup="updateCapsLockState" @blur="isCapsLockOn = false" />
            <button class="field-toggle" type="button"
              :aria-label="showConfirmPassword ? $t('unlockVault.hidePassword') : $t('unlockVault.showPassword')"
              :aria-pressed="showConfirmPassword" tabindex="-1"
              @click="showConfirmPassword = !showConfirmPassword">
              <EyeOff v-if="showConfirmPassword" :size="17" aria-hidden="true" />
              <Eye v-else :size="17" aria-hidden="true" />
            </button>
          </div>

          <div class="error-slot" aria-live="polite">
            <p v-if="errorMsg" class="form-error" role="alert">
              <CircleAlert class="error-icon" aria-hidden="true" />
              {{ errorMsg }}
            </p>
            <p v-else-if="isCapsLockOn" class="caps-lock-text" role="status">{{ $t('unlockVault.capsLockOn') }}</p>
          </div>

          <button class="btn-primary" type="submit" :disabled="isUnlocking || !newPassword || !confirmPassword">
            <LoaderCircle v-if="isUnlocking" class="spinner" :size="16" aria-hidden="true" />
            {{ isUnlocking ? $t('unlockVault.unlocking') : $t('unlockVault.reset') }}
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
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useVaultStore } from '../stores/vault'
import { useSyncStore } from '../stores/sync'
import { useI18n } from 'vue-i18n'
import { CircleAlert, Eye, EyeOff, FolderOpen, LoaderCircle } from 'lucide-vue-next'
import brandLogo from '@/assets/logo.png'
import { host } from '@/platform/host'
import { UnsupportedVaultKdfError } from '@/services/vault-types'

const router = useRouter()
const { t } = useI18n()
const vaultStore = useVaultStore()
const syncStore = useSyncStore()
const password = ref('')
const errorMsg = ref('')
const isUnlocking = ref(false)
const isShaking = ref(false)
const showPassword = ref(false)
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)
const passwordInputRef = ref<HTMLInputElement | null>(null)
const recoveryInputRef = ref<HTMLInputElement | null>(null)
const newPasswordInputRef = ref<HTMLInputElement | null>(null)

const mode = ref<'password' | 'recovery' | 'reset'>('password')
const recoveryKeyInput = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const isCapsLockOn = ref(false)
const DOCS_URL = 'https://www.nokuo.xyz/docs'

watch(mode, () => {
  void nextTick(() => {
    if (mode.value === 'recovery') recoveryInputRef.value?.focus()
    else if (mode.value === 'reset') newPasswordInputRef.value?.focus()
  })
})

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
  isShaking.value = false
}

function clearError() {
  if (errorMsg.value) errorMsg.value = ''
}

function flagError(message: string, input?: HTMLInputElement | null) {
  errorMsg.value = message
  isShaking.value = false
  void nextTick(() => {
    isShaking.value = true
    input?.select()
  })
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
      flagError(t('unlockVault.errorPassword'), passwordInputRef.value)
    }
  } catch (e) {
    flagError(t(e instanceof UnsupportedVaultKdfError ? 'unlockVault.errorKdf' : 'unlockVault.errorUnlockFailed'), passwordInputRef.value)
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
      flagError(t('unlockVault.errorInvalidKey'), recoveryInputRef.value)
    }
  } catch (e) {
    flagError(t(e instanceof UnsupportedVaultKdfError ? 'unlockVault.errorKdf' : 'unlockVault.errorUnlockFailed'), recoveryInputRef.value)
  } finally {
    isUnlocking.value = false
  }
}

async function handleReset() {
  if (!newPassword.value) {
    flagError(t('unlockVault.errorEnterNew'), newPasswordInputRef.value)
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    flagError(t('unlockVault.errorMismatch'))
    return
  }

  isUnlocking.value = true
  errorMsg.value = ''
  try {
    await vaultStore.resetPassword(newPassword.value)
    await router.push('/dashboard')
    // 恢复密钥解锁后不会经过普通密码解锁分支，这里也必须启动一次云端拉取。
    syncStore.syncOnUnlock()
  } catch (e: any) {
    flagError(e.message || t('unlockVault.errorResetFailed'))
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
  width: min(440px, 100%);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 16px;
}

.unlock-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 20px;
}

.brand-block {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
}

.brand-logo {
  width: 38px;
  height: 38px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  box-shadow: none;
}

.brand-name {
  color: var(--app-text-primary);
  font-size: var(--app-font-lg);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0;
}

.vault-pill {
  min-width: 0;
  max-width: 210px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-muted);
  padding: 7px 12px;
  color: var(--app-text-secondary);
}

.vault-pill-icon {
  width: 14px;
  height: 14px;
  flex: 0 0 auto;
  color: var(--app-text-muted);
}

.vault-pill strong {
  min-width: 0;
  overflow: hidden;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.unlock-card {
  width: 100%;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface);
  padding: 26px 28px 20px;
  box-shadow: var(--app-shadow-popover);
}

.panel-copy {
  margin-bottom: var(--app-space-4);
}

.panel-title {
  margin: 0 0 6px;
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: 0;
}

.panel-copy p {
  max-width: 360px;
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-base);
  line-height: 1.6;
}

.unlock-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.unlock-form.is-shaking {
  animation: unlock-shake 0.4s ease;
}

.field {
  position: relative;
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
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  outline: none;
  background: var(--app-surface-muted);
  color: var(--app-text-primary);
  font-size: 15px;
  transition: border-color var(--app-motion-base), box-shadow var(--app-motion-base), background-color var(--app-motion-base);
}

.input-field.has-trailing-action {
  padding-right: 44px;
}

.input-field::placeholder {
  color: var(--app-text-placeholder);
}

.input-field:focus {
  border-color: var(--app-accent);
  background: var(--app-surface);
  box-shadow: 0 0 0 3px var(--app-focus-ring);
}

.input-field[aria-invalid="true"] {
  border-color: var(--app-danger);
}

.input-field[aria-invalid="true"]:focus {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--app-danger) 18%, transparent);
}

.field-toggle {
  position: absolute;
  right: 5px;
  top: 50%;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  transform: translateY(-50%);
  border: none;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  transition: color var(--app-motion-base), background-color var(--app-motion-base);
}

.field-toggle:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.field-toggle:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.code-input {
  font-family: var(--app-font-mono);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

/* 预留一行高度：报错/大写提示出现或消失时，下方按钮不跳动 */
.error-slot {
  min-height: 20px;
  margin: -8px 0;
}

.form-error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--app-danger);
  font-size: var(--app-font-base);
  font-weight: 500;
  line-height: 1.45;
}

.error-icon {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
}

.caps-lock-text {
  margin: 0;
  color: var(--app-warning);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.btn-primary {
  width: 100%;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid var(--app-accent);
  border-radius: var(--app-radius-lg);
  background: var(--app-accent);
  color: var(--app-text-inverse);
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
  box-shadow: none;
  transition: background-color var(--app-motion-base), border-color var(--app-motion-base), color var(--app-motion-base), opacity var(--app-motion-base);
}

.btn-primary:not(:disabled):hover {
  background: var(--app-accent-strong);
  border-color: var(--app-accent-strong);
}

/* 全局 .btn-primary 以 !important 锁定主色，未激活只能靠透明度区分（与 AppButton 一致） */
.btn-primary:disabled {
  opacity: 0.56;
  cursor: not-allowed;
}

/* 解锁中不褪色，靠转圈反馈进度 */
.btn-primary:disabled:has(.spinner) {
  opacity: 1;
  cursor: wait;
}

.spinner {
  animation: unlock-spin 0.8s linear infinite;
}

.text-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 3px 6px;
  border: none;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font-size: var(--app-font-base);
  font-weight: 600;
  transition: color var(--app-motion-base), background-color var(--app-motion-base);
}

.text-button:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.footer-actions {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: var(--app-space-4);
  margin-top: 14px;
}

.switch-vault {
  align-self: center;
  min-height: 30px;
  padding: 3px 6px;
  border: none;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  font-size: var(--app-font-base);
  font-weight: 600;
  transition: color var(--app-motion-base), background-color var(--app-motion-base);
}

.switch-vault:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.btn-primary:focus-visible,
.text-button:focus-visible,
.switch-vault:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

@keyframes unlock-shake {
  0%, 100% { transform: translateX(0); }
  15% { transform: translateX(-6px); }
  35% { transform: translateX(5px); }
  55% { transform: translateX(-4px); }
  75% { transform: translateX(2px); }
}

@keyframes unlock-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .unlock-form.is-shaking {
    animation: none;
  }

  .spinner {
    animation-duration: 1.8s;
  }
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
    gap: 12px;
  }

  .vault-pill {
    max-width: 46%;
    flex: 0 1 auto;
  }

  .unlock-card {
    padding: 24px 20px 18px;
  }

  .footer-actions {
    flex-wrap: wrap;
  }
}
</style>
