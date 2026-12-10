<template>
  <AppDialog
    :model-value="visible"
    :title="dialogTitle"
    :description="dialogDescription"
    width="min(520px, calc(100vw - 32px))"
    :z-index="1300"
    @update:model-value="handleDialogUpdate"
  >
    <div class="auth-dialog">
      <div v-if="oauthBusy || oauthFailed" class="oauth-waiting-view" role="status">
        <template v-if="oauthFailed">
          <div class="oauth-waiting-icon is-error">
            <AlertTriangle :size="30" />
          </div>
          <h3>{{ $t('account.oauthFailedTitle') }}</h3>
          <p>{{ oauthFailedMessage }}</p>
          <div class="oauth-waiting-actions">
            <AppButton variant="ghost" size="sm" @click="handleCancelOAuth">{{ $t('common.cancel') }}</AppButton>
            <AppButton variant="primary" size="sm" @click="handleRetryOAuth">{{ $t('account.oauthRetry') }}</AppButton>
          </div>
        </template>
        <template v-else>
        <div class="oauth-waiting-icon">
          <svg v-if="pendingOAuthProvider === 'google'" width="36" height="36" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.75c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
          <Github v-else :size="36" />
        </div>
        <Loader2 :size="20" class="spin" />
        <h3>{{ $t('account.oauthWaiting') }}</h3>
        <p>{{ $t('account.oauthWaitingHint', { provider: pendingOAuthProviderLabel }) }}</p>
        <div class="oauth-steps">
          <div class="oauth-step is-done">
            <Globe :size="16" />
            <span>{{ $t('account.oauthStepBrowser') }}</span>
          </div>
          <div class="oauth-step is-active">
            <ShieldCheck :size="16" />
            <span>{{ $t('account.oauthStepAuthorize') }}</span>
          </div>
          <div class="oauth-step">
            <CheckCircle2 :size="16" />
            <span>{{ $t('account.oauthStepReturn') }}</span>
          </div>
        </div>
        <AppButton variant="ghost" size="sm" @click="handleCancelOAuth">{{ $t('common.cancel') }}</AppButton>
        </template>
      </div>
      <template v-else>
      <form v-if="authView === 'main'" class="auth-form" @submit.prevent="handleSubmit">
        <FormField :label="$t('account.email')" orientation="vertical">
          <Input v-model="authForm.email" type="email" autocomplete="email" :placeholder="$t('account.emailPlaceholder')" />
        </FormField>

        <FormField v-if="authMode === 'register'" :label="$t('account.displayName')" orientation="vertical">
          <Input v-model="authForm.displayName" autocomplete="nickname" :placeholder="$t('account.displayNamePlaceholder')" />
        </FormField>

        <FormField :label="$t('account.password')" orientation="vertical">
          <Input v-model="authForm.password" type="password" :show-password="true" autocomplete="current-password" :placeholder="$t('account.passwordPlaceholder')" />
        </FormField>

        <div v-if="authMode === 'login'" class="auth-row-end">
          <button type="button" class="link-button" @click="handleForgotPassword">{{ $t('account.forgotPassword') }}</button>
        </div>

        <p v-if="authMode === 'register'" class="helper-text">
          {{ $t('account.registerHint') }}
        </p>

        <p v-if="authError" class="feedback error" role="alert">
          {{ authError }}
        </p>

        <AppButton
          variant="primary"
          block
          :disabled="authBusy || oauthBusy || !authForm.email || !authForm.password"
        >
          <LogIn v-if="authMode === 'login'" :size="15" />
          <UserRound v-else :size="15" />
          {{ authBusy ? $t('account.submitting') : authMode === 'login' ? $t('account.login') : $t('account.register') }}
        </AppButton>

        <div v-if="authMode === 'login'" class="auth-switch-row">
          <span>{{ $t('account.noAccountYet') }}</span>
          <button type="button" class="link-button" @click="authMode = 'register'">{{ $t('account.register') }}</button>
        </div>
        <div v-else class="auth-switch-row">
          <span>{{ $t('account.hasAccountYet') }}</span>
          <button type="button" class="link-button" @click="authMode = 'login'">{{ $t('account.login') }}</button>
        </div>
      </form>

      <form v-else class="auth-form" @submit.prevent="handleResetSubmit">
        <div class="auth-row-start">
          <button type="button" class="link-button" @click="authView = 'main'">
            <ArrowLeft :size="13" />
            {{ $t('account.backToLogin') }}
          </button>
        </div>

        <FormField :label="$t('account.email')" orientation="vertical">
          <Input v-model="authForm.email" type="email" autocomplete="email" :placeholder="$t('account.emailPlaceholder')" />
        </FormField>

        <FormField :label="$t('account.emailCodePlaceholder')" orientation="vertical">
          <div class="email-code-row">
            <Input v-model="resetFormData.code" class="reset-code-input" :placeholder="$t('account.emailCodePlaceholder')" />
            <AppButton type="button" variant="secondary" :disabled="resetBusy || !authForm.email || codeCountdown > 0" @click="handleSendResetCode">
              <Send :size="14" />
              {{ codeCountdown > 0 ? `${codeCountdown}s` : $t('account.sendEmailCode') }}
            </AppButton>
          </div>
        </FormField>

        <FormField :label="$t('account.newPassword')" orientation="vertical">
          <Input v-model="resetFormData.newPassword" type="password" :show-password="true" autocomplete="new-password" :placeholder="$t('account.passwordPlaceholder')" />
        </FormField>

        <FormField :label="$t('account.confirmPassword')" orientation="vertical">
          <Input v-model="resetFormData.confirmPassword" type="password" :show-password="true" autocomplete="new-password" :placeholder="$t('account.passwordPlaceholder')" />
        </FormField>

        <p v-if="authError" class="feedback error" role="alert">{{ authError }}</p>

        <AppButton variant="primary" block :disabled="resetBusy || !authForm.email || !resetFormData.code || !resetFormData.newPassword">
          <KeyRound :size="15" />
          {{ $t('account.resetSubmit') }}
        </AppButton>
      </form>

      <div v-if="authView === 'main'" class="auth-divider"><span>{{ $t('account.otherMethods') }}</span></div>

      <div v-if="authView === 'main' && (providers.google || providers.github)" class="oauth-row">
        <AppButton v-if="providers.google" variant="secondary" :disabled="oauthBusy" @click="handleOAuth('google')">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.75c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
          {{ $t('account.googleLogin') }}
        </AppButton>
        <AppButton v-if="providers.github" variant="secondary" :disabled="oauthBusy" @click="handleOAuth('github')">
          <Github :size="16" />
          {{ $t('account.githubLogin') }}
        </AppButton>
      </div>
      </template>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { AlertTriangle, ArrowLeft, CheckCircle2, Github, Globe, KeyRound, Loader2, LogIn, Send, ShieldCheck, UserRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import AppButton from '@/components/ui/button/AppButton.vue'
import { useAccountStore } from '@/stores/account'
import { notificationService } from '@/services/notification-service'
import { accountService, type OAuthProviderName } from '@/services/account-service'
import type { AccountAuthMode } from '@/stores/account-ui'

const props = defineProps<{
  visible: boolean
  mode: AccountAuthMode
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'update:mode', value: AccountAuthMode): void
}>()

const { t } = useI18n()
const accountStore = useAccountStore()

const authMode = computed({
  get: () => props.mode,
  set: (value: AccountAuthMode) => emit('update:mode', value),
})

const authBusy = ref(false)
const authError = ref('')
const authForm = reactive({
  email: '',
  password: '',
  displayName: '',
})
const providers = ref<Record<OAuthProviderName, boolean>>({ google: false, github: false })
const oauthBusy = ref(false)
const pendingOAuthProvider = ref<OAuthProviderName | null>(null)
const oauthFailed = ref<{ code: string; message: string } | null>(null)
const oauthFailedMessage = computed(() => {
  if (!oauthFailed.value) return ''
  return oauthFailed.value.code === 'IDENTITY_ALREADY_LINKED'
    ? t('account.oauthIdentityConflict', { provider: pendingOAuthProviderLabel.value })
    : oauthFailed.value.message || t('account.authFailed')
})
const pendingOAuthProviderLabel = computed(() => (pendingOAuthProvider.value === 'google' ? 'Google' : 'GitHub'))
const authView = ref<'main' | 'reset'>('main')
const resetBusy = ref(false)
const resetFormData = reactive({ code: '', newPassword: '', confirmPassword: '' })
const codeCountdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

function stopCodeCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  codeCountdown.value = 0
}

function startCodeCountdown() {
  stopCodeCountdown()
  codeCountdown.value = 60
  countdownTimer = setInterval(() => {
    codeCountdown.value -= 1
    if (codeCountdown.value <= 0) stopCodeCountdown()
  }, 1000)
}

onBeforeUnmount(stopCodeCountdown)

watch(authView, (view) => {
  if (view !== 'reset') return
  void nextTick(() => {
    document.querySelector<HTMLInputElement>('.reset-code-input input, input.reset-code-input')?.focus()
  })
})

watch(authMode, () => {
  authView.value = 'main'
})

const dialogTitle = computed(() => (authView.value === 'reset'
  ? t('account.resetPasswordTitle')
  : authMode.value === 'login' ? t('account.loginTitle') : t('account.registerTitle')))
const dialogDescription = computed(() => (authView.value === 'reset'
  ? t('account.resetHint')
  : t('account.authDialogDesc')))

function resetForm() {
  authError.value = ''
  authForm.password = ''
  authView.value = 'main'
  resetFormData.code = ''
  resetFormData.newPassword = ''
  resetFormData.confirmPassword = ''
  oauthFailed.value = null
  stopCodeCountdown()
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      resetForm()
      void loadProviders()
      return
    }

    resetForm()
  },
)

async function loadProviders() {
  try {
    providers.value = (await accountService.providers()).providers
  } catch {
    providers.value = { google: false, github: false }
  }
}

async function finishAuthSuccess(messageKey: string) {
  notificationService.success(t(messageKey))
  await accountStore.refreshAccount().catch(() => undefined)
  emit('close')
}

function reportAuthError(error: any) {
  authError.value = error?.message || t('account.authFailed')
  notificationService.error(authError.value)
}

let oauthAbortController: AbortController | null = null

async function handleOAuth(provider: OAuthProviderName) {
  authError.value = ''
  oauthFailed.value = null
  oauthAbortController?.abort()
  oauthAbortController = new AbortController()
  pendingOAuthProvider.value = provider
  oauthBusy.value = true
  try {
    await accountStore.loginWithOAuth(provider, 'login', { signal: oauthAbortController.signal })
    oauthBusy.value = false
    pendingOAuthProvider.value = null
    oauthAbortController = null
    await finishAuthSuccess('account.loginSuccess')
  } catch (error: any) {
    oauthAbortController = null
    if (error?.name === 'AbortError') {
      oauthBusy.value = false
      pendingOAuthProvider.value = null
    } else if (error?.code) {
      // Keep the waiting view open in its failed state so the user can retry or cancel.
      oauthFailed.value = { code: error.code, message: error.message || '' }
    } else {
      oauthBusy.value = false
      pendingOAuthProvider.value = null
      reportAuthError(error)
    }
  }
}

function handleCancelOAuth() {
  oauthAbortController?.abort()
  oauthFailed.value = null
  oauthBusy.value = false
  pendingOAuthProvider.value = null
}

function handleRetryOAuth() {
  const provider = pendingOAuthProvider.value
  if (!provider || oauthBusy.value) return
  oauthFailed.value = null
  oauthBusy.value = false
  void handleOAuth(provider)
}

async function handleSendResetCode() {
  authError.value = ''
  resetBusy.value = true
  try {
    await accountStore.forgotPassword(authForm.email)
    notificationService.success(t('account.emailCodeSent'))
    startCodeCountdown()
  } catch (error: any) {
    reportAuthError(error)
  } finally {
    resetBusy.value = false
  }
}

async function handleResetSubmit() {
  authError.value = ''
  if (resetFormData.newPassword.length < 8) {
    authError.value = t('account.resetPasswordTooShort')
    return
  }
  if (resetFormData.newPassword !== resetFormData.confirmPassword) {
    authError.value = t('account.passwordMismatch')
    return
  }
  resetBusy.value = true
  try {
    await accountStore.resetPasswordWithCode(authForm.email, resetFormData.code, resetFormData.newPassword)
    resetFormData.code = ''
    resetFormData.newPassword = ''
    resetFormData.confirmPassword = ''
    stopCodeCountdown()
    authView.value = 'main'
    notificationService.success(t('account.resetSuccess'))
  } catch (error: any) {
    reportAuthError(error)
  } finally {
    resetBusy.value = false
  }
}

function handleForgotPassword() {
  authError.value = ''
  if (!authForm.email.trim()) {
    authError.value = t('account.emailRequired')
    return
  }
  authView.value = 'reset'
}

function handleDialogUpdate(open: boolean) {
  if (!open) {
    oauthAbortController?.abort()
    emit('close')
  }
}

async function handleSubmit() {
  authError.value = ''
  authBusy.value = true

  try {
    if (authMode.value === 'register') {
      if (!authForm.displayName.trim()) {
        authForm.displayName = authForm.email.split('@')[0] || ''
      }

      await accountStore.register({
        email: authForm.email.trim(),
        password: authForm.password,
        displayName: authForm.displayName.trim() || undefined,
      })
      notificationService.success(t('account.registerSuccess'))
    } else {
      await accountStore.login({
        email: authForm.email.trim(),
        password: authForm.password,
      })
      notificationService.success(t('account.loginSuccess'))
    }

    await accountStore.refreshAccount().catch(() => undefined)
    emit('close')
  } catch (error: any) {
    authError.value = error?.message || t('account.authFailed')
    notificationService.error(authError.value)
  } finally {
    authBusy.value = false
  }
}
</script>

<style scoped>
.auth-dialog {
  display: grid;
  gap: 14px;
}

.auth-switch-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.auth-form {
  display: grid;
  gap: var(--app-space-3);
}

.helper-text {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.auth-row-end {
  display: flex;
  justify-content: flex-end;
  margin-top: -6px;
}

.auth-row-start {
  display: flex;
  justify-content: flex-start;
}

.link-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: 0;
  padding: 0;
  color: var(--app-text-accent, #2563eb);
  cursor: pointer;
  font-size: 13px;
}

.link-button:disabled {
  opacity: 0.5;
  cursor: default;
}

.auth-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--app-text-muted);
  font-size: 12px;
}

.auth-divider::before,
.auth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: rgba(0, 0, 0, 0.12);
}

.oauth-waiting-view {
  display: grid;
  justify-items: center;
  gap: 14px;
  padding: 20px 0 8px;
  text-align: center;
}

.oauth-waiting-icon {
  width: 72px;
  height: 72px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
  color: var(--app-text-primary);
}

.oauth-waiting-view .spin {
  animation: oauth-spin 1s linear infinite;
  color: var(--app-text-accent, #2563eb);
}

@keyframes oauth-spin {
  to {
    transform: rotate(360deg);
  }
}

.oauth-waiting-view h3 {
  margin: 0;
  font-size: var(--app-font-lg);
  color: var(--app-text-primary);
}

.oauth-waiting-view p {
  margin: 0;
  max-width: 360px;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.6;
}

.oauth-waiting-icon.is-error {
  color: var(--app-danger);
  background: var(--app-danger-soft);
  border-color: transparent;
}

.oauth-waiting-actions {
  display: flex;
  gap: 8px;
}

.oauth-steps {
  display: flex;
  gap: 8px;
  margin-top: 2px;
}

.oauth-step {
  display: grid;
  justify-items: center;
  gap: 6px;
  width: 96px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.oauth-step.is-done {
  color: var(--app-success);
}

.oauth-step.is-active {
  color: var(--app-text-primary);
  font-weight: 600;
}

.oauth-row {
  display: flex;
  gap: 10px;
}

.oauth-row > * {
  flex: 1;
}

.email-code-block {
  display: grid;
  gap: 10px;
}

.email-code-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.email-code-row > :first-child {
  flex: 1;
}

.feedback {
  margin: 0;
  padding: 10px var(--app-space-3);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-success-soft) 55%, var(--app-surface));
  color: var(--app-success);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.feedback.error {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}
</style>
