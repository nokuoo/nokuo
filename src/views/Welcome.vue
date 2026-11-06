<template>
  <main class="welcome-page">
    <section class="welcome-shell">
      <div class="welcome-card">
        <header class="welcome-topbar">
          <div class="brand-block">
            <img :src="brandLogo" alt="" class="brand-logo" />
            <div class="brand-copy">
              <div class="brand-name">Nokuo</div>
            </div>
          </div>

          <button
            v-if="showBackButton"
            class="back-button"
            type="button"
            @click="handleBackToUnlock"
          >
            {{ $t('welcome.backToUnlock') }}
          </button>
        </header>

        <p class="subtitle">{{ $t('welcome.subtitle') }}</p>
      
        <div class="actions">
          <button class="btn-primary" @click="goToCreate">
            <Plus class="icon" />
            {{ $t('welcome.create') }}
          </button>
          <button class="btn-secondary" @click="goToAccount">
            <UserRound class="icon" />
            {{ $t('welcome.account') }}
          </button>
          <button class="btn-secondary" @click="openExistingVaultDialog">
            <FolderOpen class="icon" />
            {{ $t('welcome.open') }}
          </button>
          <button class="btn-cloud" @click="goToRestore">
            <CloudDownload class="icon" />
            {{ $t('welcome.restore') }}
          </button>
        </div>

        <div class="card-footer">
          <button class="text-button" type="button" @click="openDocs">
            {{ $t('welcome.helpEntry') }}
          </button>
        </div>
      </div>
    </section>

    <AppDialog
      v-model="showOpenDialog"
      :title="$t('welcome.openDialogTitle')"
      :description="$t('welcome.openDialogDescription')"
      width="min(540px, calc(100vw - 32px))"
    >
      <div class="open-dialog-body">
        <p class="open-dialog-hint">{{ $t('welcome.openDialogHint') }}</p>
        <p v-if="openDialogError" class="open-dialog-error" role="alert">{{ openDialogError }}</p>
      </div>

      <template #footer>
        <div class="open-dialog-actions">
          <AppButton variant="secondary" @click="showOpenDialog = false">
            {{ $t('common.cancel') }}
          </AppButton>
          <AppButton
            variant="primary"
            :disabled="isOpeningVault"
            @click="handleOpenExistingVault"
          >
            {{ isOpeningVault ? $t('welcome.openDialogOpening') : $t('welcome.openDialogChooseFolder') }}
          </AppButton>
        </div>
      </template>
    </AppDialog>

  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useVaultStore } from '../stores/vault'
import { Plus, FolderOpen, CloudDownload, UserRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import brandLogo from '@/assets/logo.png'
import { notificationService } from '@/services/notification-service'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import { useAccountUiStore } from '@/stores/account-ui'
import { useAccountStore } from '@/stores/account'
import { host } from '@/platform/host'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const vaultStore = useVaultStore()
const accountUiStore = useAccountUiStore()
const accountStore = useAccountStore()
const showOpenDialog = ref(false)
const isOpeningVault = ref(false)
const openDialogError = ref('')
const RETURN_VAULT_ROOT_KEY = 'nokuo_return_vault_root'
const LEGACY_RETURN_VAULT_ROOT_KEY = 'melon_return_vault_root'
const DOCS_URL = 'https://www.nokuo.xyz/docs'

const showBackButton = computed(() => {
  if (route.query.from !== 'unlock') return false
  if (typeof window === 'undefined' || !window.sessionStorage) return false
  return !!(window.sessionStorage.getItem(RETURN_VAULT_ROOT_KEY) || window.sessionStorage.getItem(LEGACY_RETURN_VAULT_ROOT_KEY))
})

function openExistingVaultDialog() {
  openDialogError.value = ''
  showOpenDialog.value = true
}

function goToCreate() {
  router.push('/create-vault')
}

function goToAccount() {
  if (accountStore.isAuthenticated) {
    router.push('/account')
    return
  }

  accountUiStore.openAuthDialog('login')
}

function goToRestore() {
  router.push('/restore-vault')
}

function openDocs() {
  void host.window.openUrl(DOCS_URL)
}

async function handleBackToUnlock() {
  if (typeof window === 'undefined' || !window.sessionStorage) return

  const returnRoot = window.sessionStorage.getItem(RETURN_VAULT_ROOT_KEY) || window.sessionStorage.getItem(LEGACY_RETURN_VAULT_ROOT_KEY)
  if (!returnRoot) return

  await vaultStore.setVaultRoot(returnRoot)
  window.sessionStorage.removeItem(RETURN_VAULT_ROOT_KEY)
  window.sessionStorage.removeItem(LEGACY_RETURN_VAULT_ROOT_KEY)
  router.push('/unlock-vault')
}

async function handleOpenExistingVault() {
  openDialogError.value = ''
  isOpeningVault.value = true

  try {
    const selected = await vaultStore.selectVaultRoot()
    if (selected) {
      if (vaultStore.state.vaultConfig) {
        showOpenDialog.value = false
        router.push('/unlock-vault')
      } else {
        openDialogError.value = t('welcome.openDialogInvalid')
        notificationService.error(t('welcome.openDialogInvalid'))
        await vaultStore.setVaultRoot(null)
      }
    }
  } catch (e) {
    console.error(e)
    openDialogError.value = t('welcome.openDialogFailed')
    notificationService.error(t('welcome.openDialogFailed'))
  } finally {
    isOpeningVault.value = false
  }
}
</script>

<style scoped>
.welcome-page {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 34px;
  background: var(--app-bg);
  color: var(--app-text-primary);
  overflow: hidden;
}

.welcome-shell {
  width: min(420px, 100%);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.welcome-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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

.back-button {
  border: 0;
  background: transparent;
  min-height: auto;
  padding: 0;
  color: var(--app-text-muted);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.back-button:hover {
  color: var(--app-text-primary);
  transform: none;
  box-shadow: none;
}

.welcome-card {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface);
  padding: 30px 32px 28px;
  box-shadow: none;
}

.subtitle {
  max-width: 340px;
  margin: 2px 0 28px;
  color: var(--app-text-secondary);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.7;
  letter-spacing: 0;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.card-footer {
  display: flex;
  justify-content: flex-end;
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

.text-button:hover {
  color: var(--app-text-primary);
  transform: none;
  box-shadow: none;
}

.open-dialog-body {
  display: grid;
  gap: 12px;
}

.open-dialog-hint {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: 14px;
  line-height: 1.7;
}

.open-dialog-error {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--app-danger) 24%, transparent);
  border-radius: var(--app-radius-lg);
  background: var(--app-danger-soft);
  color: var(--app-danger);
  font-size: 13px;
  line-height: 1.5;
}

.open-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--app-motion-base), border-color var(--app-motion-base), color var(--app-motion-base), box-shadow var(--app-motion-base);
}

.btn-primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  box-shadow: none;
}

.btn-primary:hover {
  background: var(--app-accent-strong);
}

.btn-secondary {
  border-color: var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.btn-secondary:hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

.btn-cloud {
  border-color: var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.btn-cloud:hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

button:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.icon {
  width: 18px;
  height: 18px;
}

@media (max-width: 520px) {
  .welcome-page {
    align-items: stretch;
    padding: 18px;
  }

  .welcome-shell {
    justify-content: center;
  }

  .welcome-topbar {
    margin-bottom: 20px;
    padding-bottom: 16px;
  }

  .back-button {
    font-size: 11px;
  }

  .welcome-card {
    border-radius: var(--app-radius-xl);
    padding: 28px 20px 24px;
  }

  .card-footer {
    margin-top: 16px;
  }

  .open-dialog-actions {
    flex-direction: column;
  }
}
</style>
