<template>
  <main class="account-page">
    <section class="account-shell">
      <header class="account-topbar">
        <div class="brand-block">
          <img :src="brandLogo" alt="" class="brand-logo" />
          <div class="brand-copy">
            <div class="brand-name">Nokuo</div>
            <div class="brand-meta">{{ $t('account.pageMeta') }}</div>
          </div>
        </div>

        <button class="back-button" type="button" @click="goBack">
          {{ $t('account.backToWelcome') }}
        </button>
      </header>

      <section class="account-card">
        <div class="headline">
          <p class="eyebrow">{{ $t('account.pageEyebrow') }}</p>
          <h1>{{ $t('account.pageTitle') }}</h1>
          <p class="description">{{ $t('account.pageDescription') }}</p>
        </div>

        <p v-if="checkoutBanner" class="checkout-banner" :class="checkoutBannerTone">
          {{ checkoutBanner }}
        </p>

        <AccountSetting />
      </section>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AccountSetting from '@/components/features/settings/AccountSetting.vue'
import { useAccountStore } from '@/stores/account'
import brandLogo from '@/assets/logo.png'
import { notificationService } from '@/services/notification-service'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const accountStore = useAccountStore()

const checkoutBanner = computed(() => {
  const value = route.query.checkout
  if (value === 'success') return t('account.checkoutReturnSuccess')
  if (value === 'cancel') return t('account.checkoutReturnCanceled')
  return ''
})

const checkoutBannerTone = computed(() => {
  const value = route.query.checkout
  if (value === 'cancel') return 'warning'
  return 'success'
})

watch(
  () => route.query.checkout,
  async (value) => {
    if (value === 'success') {
      try {
        await accountStore.refreshAccount()
        notificationService.success(t('account.checkoutActivated'))
      } catch (error) {
        console.warn(error)
      }
    }
  },
  { immediate: true },
)

function goBack() {
  router.push('/welcome')
}
</script>

<style scoped>
.account-page {
  min-height: 100vh;
  padding: 28px;
  background:
    radial-gradient(circle at top left, color-mix(in srgb, var(--app-accent-soft) 28%, transparent) 0, transparent 32%),
    radial-gradient(circle at top right, color-mix(in srgb, var(--app-warning-soft) 24%, transparent) 0, transparent 28%),
    var(--app-bg);
  color: var(--app-text-primary);
}

.account-shell {
  width: min(1080px, 100%);
  margin: 0 auto;
  display: grid;
  gap: 18px;
}

.account-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 0 18px;
}

.brand-block {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.brand-logo {
  width: 40px;
  height: 40px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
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
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1.45;
}

.back-button {
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
  min-height: 38px;
  padding: 0 14px;
  border-radius: var(--app-radius-md);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.account-card {
  padding: 22px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-surface-muted));
  box-shadow: var(--app-shadow-card, none);
  display: grid;
  gap: 18px;
}

.headline {
  display: grid;
  gap: 6px;
}

.eyebrow {
  margin: 0;
  color: var(--app-text-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
}

.description {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.checkout-banner {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--app-success-soft) 56%, var(--app-surface));
  color: var(--app-success);
  font-size: 13px;
  line-height: 1.5;
}

.checkout-banner.warning {
  background: color-mix(in srgb, var(--app-warning-soft) 58%, var(--app-surface));
  color: var(--app-warning);
}

@media (max-width: 720px) {
  .account-page {
    padding: 16px;
  }

  .account-topbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .account-card {
    padding: 18px 14px;
  }

  h1 {
    font-size: 20px;
  }
}
</style>
