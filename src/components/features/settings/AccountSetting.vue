<template>
  <div class="account-center">
    <section class="status-card">
      <template v-if="!isAuthenticated">
        <div class="account-empty">
          <div class="account-empty-icon">
            <AlertTriangle :size="28" />
          </div>
          <h3>{{ $t('account.notLoggedIn') }}</h3>
          <p class="account-empty-desc">{{ $t('account.loginToContinue') }}</p>
          
          <AppButton variant="primary" @click="openLoginDialog">
            <LogIn :size="15" />
            {{ $t('account.goToLogin') }}
          </AppButton>
         
        </div>
      </template>

      <template v-else>
        <div class="status-card-top">
          <div>
            <p class="status-eyebrow">{{ $t('account.summaryEyebrow') }}</p>
            <h3>{{ statusTitle }}</h3>
          </div>
          <span class="status-badge" :class="statusBadgeClass">
            <BadgeCheck v-if="isPro" :size="14" />
            <AlertTriangle v-else :size="14" />
            {{ statusBadgeLabel }}
          </span>
        </div>

        <div class="status-card-body">
          <div class="status-metric">
            <span>{{ $t('account.currentEmail') }}</span>
            <strong>{{ user?.email }}</strong>
          </div>
          <div class="status-metric">
            <span>{{ $t('account.currentPlan') }}</span>
            <strong>{{ currentPlan?.name || $t('account.freePlan') }}</strong>
          </div>
          <div class="status-metric">
            <span>{{ $t('account.subscriptionStatus') }}</span>
            <strong>{{ subscriptionStatusLabel }}</strong>
          </div>
        </div>

        <div class="status-actions">
          <template v-if="!isPro">
            <!--
            <AppButton variant="primary" size="sm" @click="openSubscriptionPage">
              <Sparkles :size="15" />
              {{ $t('account.upgradeToPlus') }}
            </AppButton>
            -->
            <p class="status-hint">{{ $t('account.upgradeHint') }}</p>
          </template>

          <template v-else>
            <AppButton variant="secondary" size="sm" :disabled="accountStore.loading || accountStore.refreshing" @click="refreshAccount">
              <RefreshCw :class="{ spin: accountStore.refreshing }" :size="15" />
              {{ $t('account.refresh') }}
            </AppButton>
            <AppButton
              v-if="accountStore.stripeConfigured"
              variant="secondary"
              size="sm"
              :disabled="checkoutBusy"
              @click="handleOpenPortal"
            >
              <ExternalLink :size="15" />
              {{ $t('account.manageBilling') }}
            </AppButton>
            <AppButton variant="ghost" size="sm" :disabled="authBusy" @click="handleLogout">
              <LogOut :size="15" />
              {{ $t('account.logout') }}
            </AppButton>
            <p class="status-hint status-hint--success">{{ $t('account.subscriptionActiveHint') }}</p>
          </template>
        </div>
      </template>
    </section>

    <p v-if="checkoutMessage" class="feedback" :class="checkoutMessageTone">
      {{ checkoutMessage }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BadgeCheck, AlertTriangle, ExternalLink, LogOut, RefreshCw } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import AppButton from '@/components/ui/button/AppButton.vue'
import { useAccountStore } from '@/stores/account'
import { useAccountUiStore } from '@/stores/account-ui'
import { host } from '@/platform/host'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const accountStore = useAccountStore()
const accountUiStore = useAccountUiStore()

const authBusy = ref(false)
const checkoutBusy = ref(false)
const checkoutMessage = ref('')
const checkoutMessageTone = ref<'success' | 'warning' | 'error'>('success')

const user = computed(() => accountStore.user)
const isAuthenticated = computed(() => accountStore.isAuthenticated)
const isPro = computed(() => accountStore.isPro)
const currentPlan = computed(() => accountStore.activePlan)
const subscriptionStatusLabel = computed(() => {
  const status = accountStore.subscriptionStatus
  switch (status) {
    case 'active':
      return t('account.subscriptionActive')
    case 'trialing':
      return t('account.subscriptionTrialing')
    case 'past_due':
      return t('account.subscriptionPastDue')
    case 'canceled':
      return t('account.subscriptionCanceled')
    default:
      return t('account.subscriptionInactive')
  }
})

const statusTitle = computed(() => {
  if (!isAuthenticated.value) return t('account.notLoggedIn')
  if (isPro.value) return t('account.subscribed')
  return t('account.notSubscribed')
})

const statusBadgeClass = computed(() => {
  if (!isAuthenticated.value) return 'warning'
  if (isPro.value) return 'success'
  return 'warning'
})

const statusBadgeLabel = computed(() => {
  if (!isAuthenticated.value) return t('account.statusSignedOut')
  if (isPro.value) return t('account.subscriptionActive')
  return t('account.subscriptionInactive')
})

function setCheckoutMessage(message: string, tone: 'success' | 'warning' | 'error' = 'success') {
  checkoutMessage.value = message
  checkoutMessageTone.value = tone
}

function openLoginDialog() {
  accountUiStore.openAuthDialog('login')
}

function openSubscriptionPage() {
  void host.window.openUrl('https://melon.codingguy.cn/pricing')
}

async function refreshAccount() {
  if (!isAuthenticated.value) return

  try {
    await accountStore.refreshAccount()
    setCheckoutMessage(t('account.refreshed'), 'success')
  } catch (error: any) {
    notificationService.error(error?.message || t('account.refreshFailed'))
  }
}

async function handleLogout() {
  if (!isAuthenticated.value) return

  const confirmed = await confirmDialogService.confirm({
    title: t('account.logout'),
    message: t('account.logoutConfirm'),
    confirmLabel: t('account.logout'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return

  authBusy.value = true
  try {
    await accountStore.logout()
    setCheckoutMessage(t('account.logoutSuccess'), 'success')
    notificationService.success(t('account.logoutSuccess'))
  } catch (error: any) {
    notificationService.error(error?.message || t('account.logoutFailed'))
  } finally {
    authBusy.value = false
  }
}

async function handleOpenPortal() {
  if (!isAuthenticated.value) return

  checkoutBusy.value = true
  try {
    const result = await accountStore.openBillingPortal({
      returnUrl: new URL(router.resolve({ path: route.path, query: route.query }).href, window.location.origin).toString(),
    })

    if (result.portalUrl) {
      setCheckoutMessage(t('account.portalOpened'), 'success')
      notificationService.info(t('account.portalOpened'))
    }
  } catch (error: any) {
    const message = error?.message || t('account.portalFailed')
    setCheckoutMessage(message, 'error')
    notificationService.error(message)
  } finally {
    checkoutBusy.value = false
  }
}

onMounted(() => {
  void accountStore.init()
})
</script>

<style scoped>
.account-center {
  display: grid;
  gap: 14px;
}

.account-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--app-space-5) var(--app-space-4);
  gap: var(--app-space-3);
}

.account-empty-icon {
  color: var(--app-text-muted);
  opacity: 0.6;
}

.account-empty h3 {
  margin: 0;
  font-size: var(--app-font-lg);
  font-weight: 600;
}

.account-empty-desc {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-base);
  line-height: 1.5;
}

.status-card {
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-surface-muted));
  padding: 14px;
}

.status-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.status-eyebrow {
  margin: 0 0 4px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.status-card h3 {
  margin: 0;
  font-size: var(--app-font-md);
  line-height: 1.35;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  min-height: 26px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
  white-space: nowrap;
}

.status-badge.success {
  color: var(--app-success);
  border-color: color-mix(in srgb, var(--app-success) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-success-soft) 55%, var(--app-surface));
}

.status-badge.warning {
  color: var(--app-warning);
  border-color: color-mix(in srgb, var(--app-warning) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-warning-soft) 50%, var(--app-surface));
}

.status-card-body {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.status-metric {
  display: grid;
  gap: var(--app-space-1);
  padding: 10px var(--app-space-3);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.status-metric span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.status-metric strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.4;
}

.status-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.status-hint {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.status-hint--success {
  color: var(--app-success);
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

.feedback.warning {
  background: color-mix(in srgb, var(--app-warning-soft) 55%, var(--app-surface));
  color: var(--app-warning);
}

.feedback.error {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.spin {
  animation: rotate 0.9s linear infinite;
}

@keyframes rotate {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 960px) {
  .status-card-body {
    grid-template-columns: 1fr;
  }
}
</style>
