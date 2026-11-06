<template>
  <AppDialog
    :model-value="visible"
    :title="authMode === 'login' ? $t('account.loginTitle') : $t('account.registerTitle')"
    :description="$t('account.authDialogDesc')"
    width="min(520px, calc(100vw - 32px))"
    :z-index="1300"
    @update:model-value="handleDialogUpdate"
  >
    <div class="auth-dialog">
      <div class="auth-mode-switch" role="tablist" :aria-label="$t('account.authEyebrow')">
        <button type="button" class="mode-button" :class="{ active: authMode === 'login' }" @click="authMode = 'login'">
          {{ $t('account.login') }}
        </button>
        <button type="button" class="mode-button" :class="{ active: authMode === 'register' }" @click="authMode = 'register'">
          {{ $t('account.register') }}
        </button>
      </div>

      <form class="auth-form" @submit.prevent="handleSubmit">
        <FormField :label="$t('account.email')" orientation="vertical">
          <Input v-model="authForm.email" type="email" autocomplete="email" :placeholder="$t('account.emailPlaceholder')" />
        </FormField>

        <FormField v-if="authMode === 'register'" :label="$t('account.displayName')" orientation="vertical">
          <Input v-model="authForm.displayName" autocomplete="nickname" :placeholder="$t('account.displayNamePlaceholder')" />
        </FormField>

        <FormField :label="$t('account.password')" orientation="vertical">
          <Input v-model="authForm.password" type="password" :show-password="true" autocomplete="current-password" :placeholder="$t('account.passwordPlaceholder')" />
        </FormField>

        <p class="helper-text">
          {{ authMode === 'login' ? $t('account.loginHint') : $t('account.registerHint') }}
        </p>

        <p v-if="authError" class="feedback error" role="alert">
          {{ authError }}
        </p>

        <AppButton
          variant="primary"
          block
          :disabled="authBusy || !authForm.email || !authForm.password"
        >
          <LogIn v-if="authMode === 'login'" :size="15" />
          <UserRound v-else :size="15" />
          {{ authBusy ? $t('account.submitting') : authMode === 'login' ? $t('account.login') : $t('account.register') }}
        </AppButton>
      </form>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { LogIn, UserRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import AppButton from '@/components/ui/button/AppButton.vue'
import { useAccountStore } from '@/stores/account'
import { notificationService } from '@/services/notification-service'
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

function resetForm() {
  authError.value = ''
  authForm.password = ''
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      resetForm()
      return
    }

    resetForm()
  },
)

function handleDialogUpdate(open: boolean) {
  if (!open) {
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

.auth-mode-switch {
  display: inline-flex;
  gap: var(--app-space-15);
  padding: var(--app-space-1);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  width: fit-content;
}

.mode-button {
  min-height: var(--app-control-sm);
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-pill);
  background: transparent;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;
}

.mode-button.active {
  background: var(--app-surface);
  color: var(--app-text-primary);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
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
