<template>
  <main class="restore-container">
    <section class="restore-shell">
      <div class="restore-card">
        <header class="restore-topbar">
          <div class="brand-block">
            <img :src="brandLogo" alt="" class="brand-logo" />
            <div class="brand-copy">
              <div class="brand-name">Nokuo</div>
              <div class="brand-meta">{{ $t('restoreVault.slogan') }}</div>
            </div>
          </div>
          <button class="top-link" type="button" @click="goBack">{{ $t('createVault.back') }}</button>
        </header>

        <div class="step-indicator" aria-hidden="true">
          <span :class="{ active: step === 1, done: step > 1 }"></span>
          <span :class="{ active: step === 2, done: step > 2 }"></span>
          <span :class="{ active: step === 3 }"></span>
        </div>

        <section v-if="step === 1" class="step-content">
          <h2>
            <CloudDownload class="icon-title" /> {{ $t('restoreVault.step1Title') }}
          </h2>
          <p class="desc">{{ $t('restoreVault.step1Desc') }}</p>

          <div class="current-path" v-if="selectedPath">
            <span class="label">{{ $t('createVault.selected') }}</span>
            <code class="path">{{ selectedPath }}</code>
          </div>

          <div class="actions actions-step1">
            <button class="btn-secondary btn-step1-select" type="button" @click="handleSelectDir">
              {{ selectedPath ? $t('createVault.reselect') : $t('restoreVault.chooseFolder') }}
            </button>
            <button v-if="selectedPath" class="btn-primary btn-step1-next" type="button" @click="goToStep2">
              {{ $t('createVault.nextStep') }}
            </button>
          </div>
        </section>

        <section v-else-if="step === 2" class="step-content">
          <h2>
            <CloudDownload class="icon-title" /> {{ $t('restoreVault.step2Title') }}
          </h2>
          <p class="desc">{{ $t('restoreVault.step2Desc') }}</p>

          <div class="restore-source-tabs" role="tablist" :aria-label="$t('restoreVault.sourceLabel')">
            <button type="button" role="tab" :aria-selected="source === 'account'" :class="{ active: source === 'account' }" @click="selectSource('account')">
              {{ $t('restoreVault.sourceAccount') }}
            </button>
            <button type="button" role="tab" :aria-selected="source === 's3'" :class="{ active: source === 's3' }" @click="selectSource('s3')">
              {{ $t('restoreVault.sourceS3') }}
            </button>
          </div>

          <div v-if="source === 'account'" class="account-restore-panel">
            <template v-if="!accountStore.isAuthenticated">
              <p class="desc">{{ $t('restoreVault.accountLoginHint') }}</p>
              <div class="actions">
                <button class="btn-primary" type="button" @click="accountUiStore.openAuthDialog('login')">
                  {{ $t('restoreVault.loginForRestore') }}
                </button>
              </div>
            </template>
            <template v-else>
              <p v-if="isLoadingAccountVaults" class="desc">{{ $t('restoreVault.accountLoadingVaults') }}</p>
              <p v-else-if="accountVaultsError" class="error-text">{{ accountVaultsError }}</p>
              <div v-else-if="availableVaults.length" class="vault-picker">
                <button v-for="item in availableVaults" :key="item.vaultId" type="button" class="vault-option"
                  :class="{ selected: vaultId === item.vaultId }" @click="vaultId = item.vaultId">
                  <span class="vault-option-id">{{ item.name || item.vaultId }}</span>
                  <span class="vault-option-meta">
                    <template v-if="item.name">{{ item.vaultId }} · </template>{{ item.lastModifiedLabel }}
                  </span>
                </button>
              </div>
              <p v-else class="desc">{{ $t('restoreVault.noAccountVaults') }}</p>
              <div class="actions">
                <button class="btn-secondary" type="button" :disabled="isLoadingAccountVaults" @click="loadAccountVaults">
                  {{ $t('restoreVault.reloadAccountVaults') }}
                </button>
              </div>
            </template>
          </div>

          <div v-else class="step2-grid">
            <div class="form-group">
              <label>{{ $t('restoreVault.providerLabel') }}</label>
              <div class="provider-select-row">
                <AppSelect v-model="selectedProvider" :options="providerSelectOptions" />
                <span
                  class="provider-hint-icon"
                  :data-tooltip="$t(selectedProviderMeta.hintKey)"
                >
                  <Info :size="14" />
                </span>
              </div>
            </div>

            <div class="form-group">
              <label>{{ $t('settings.s3.region') }}</label>
              <AppSelect v-if="regionSelectOptions.length" v-model="s3Draft.region"
                :options="regionSelectOptions" />
              <Input v-else v-model="s3Draft.region" placeholder="auto" />
            </div>

            <div class="form-group">
              <label>{{ $t('settings.s3.accessKey') }}</label>
              <Input v-model="s3Draft.accessKeyId" autocomplete="off" />
            </div>

            <div class="form-group">
              <label>{{ $t('settings.s3.secretKey') }}</label>
              <Input v-model="s3Draft.secretAccessKey" type="password" :show-password="true"
                autocomplete="off" />
            </div>

            <div class="form-group">
              <label>{{ $t('settings.s3.endpoint') }}</label>
              <Input v-model="s3Draft.endpoint" :placeholder="endpointPlaceholder" />
              <p class="field-hint">{{ $t('restoreVault.endpointAutoHint') }}</p>
            </div>

            <div class="form-group form-group--full">
              <label>{{ $t('settings.s3.bucket') }}</label>
              <div class="bucket-row">
                <AppSelect v-if="bucketSelectOptions.length" v-model="s3Draft.bucket"
                  :options="bucketSelectOptions" />
                <Input v-else v-model="s3Draft.bucket" autocomplete="off" />
                <button class="btn-secondary btn-discover" type="button" @click="discoverBuckets"
                  :disabled="isDiscoveringBuckets || !canDiscoverBuckets">
                  {{ isDiscoveringBuckets ? $t('restoreVault.discoveringBuckets') : $t('restoreVault.discoverBuckets') }}
                </button>
              </div>
              <p v-if="bucketDiscoveryMsg" class="success-text">{{ bucketDiscoveryMsg }}</p>
            </div>
          </div>

          <p v-if="vaultListSuccessMsg" class="success-text">{{ vaultListSuccessMsg }}</p>

          <div class="actions">
            <button class="btn-secondary" type="button" @click="step = 1">
              {{ $t('createVault.prevStep') }}
            </button>
            <button v-if="source === 's3'" class="btn-secondary" type="button" @click="testConnection" :disabled="isTesting || isLoadingVaults">
              {{ isTesting || isLoadingVaults ? $t('settings.s3.testing') : $t('restoreVault.testAndLoad') }}
            </button>
            <button class="btn-primary" type="button" :disabled="!availableVaults.length || isLoadingVaults || isLoadingAccountVaults" @click="goToStep3">
              {{ $t('createVault.nextStep') }}
            </button>
          </div>
        </section>

        <section v-else class="step-content">
          <h2>
            <CloudDownload class="icon-title" /> {{ $t('restoreVault.step3Title') }}
          </h2>
          <p class="desc">{{ $t('restoreVault.step3Desc') }}</p>

          <div class="form-group">
            <label>{{ $t('restoreVault.vaultId') }}</label>
            <div class="vault-picker">
              <button v-for="item in availableVaults" :key="item.vaultId" type="button" class="vault-option"
                :class="{ selected: vaultId === item.vaultId }" @click="vaultId = item.vaultId">
                <span class="vault-option-id">{{ item.name || item.vaultId }}</span>
                <span class="vault-option-meta">
                  <template v-if="source === 's3'">{{ $t('restoreVault.fileCount', { count: item.fileCount }) }}</template>
                  <template v-if="source === 'account' && item.name">{{ item.vaultId }}</template>
                  <template v-if="item.lastModifiedLabel">
                    · {{ item.lastModifiedLabel }}
                  </template>
                </span>
              </button>
              <div v-if="availableVaults.length === 0" class="vault-option-empty">
                {{ $t('restoreVault.chooseVault') }}
              </div>
            </div>
          </div>

          <div class="danger-note">
            <div class="danger-note__title">
              <AlertTriangle class="danger-note__icon" />
              <span>{{ $t('restoreVault.overwriteWarningTitle') }}</span>
            </div>
            <p class="danger-note__text">{{ $t('restoreVault.overwriteWarningDesc') }}</p>
            <p class="danger-note__text">{{ $t('restoreVault.overwriteWarningHint') }}</p>
          </div>

          <div v-if="isRestoring && restoreProgress.totalFiles > 0" class="restore-progress">
            <div class="restore-progress-head">
              <span>{{ $t('restoreVault.progressTitle') }}</span>
              <span>{{ restorePercent }}%</span>
            </div>
            <div class="restore-progress-bar">
              <div class="restore-progress-fill" :style="{ width: `${restorePercent}%` }"></div>
            </div>
            <p class="restore-progress-count">
              {{ $t('restoreVault.progressCount', {
                done: restoreProgress.completedFiles, total:
                  restoreProgress.totalFiles }) }}
            </p>
            <p v-if="restoreProgress.currentFile" class="restore-progress-file">
              {{ $t('restoreVault.progressCurrent') }}: {{ restoreProgress.currentFile }}
            </p>
          </div>

          <div class="actions">
            <button class="btn-secondary" type="button" @click="step = 2">
              {{ $t('createVault.prevStep') }}
            </button>
            <button class="btn-primary" type="button" :disabled="isRestoring || !vaultId.trim()" @click="handleRestore">
              {{ isRestoring ? $t('restoreVault.restoring') : $t('restoreVault.restore') }}
            </button>
          </div>
        </section>

        <div class="card-footer">
          <button class="text-button" type="button" @click="showHelp = !showHelp">
            {{ $t('restoreVault.helpEntry') }}
          </button>
        </div>
      </div>
    </section>

    <HelpDialog v-model="showHelp" :title="$t('restoreVault.helpTitle')"
      :description="$t('restoreVault.helpDescription')" :hint="$t('restoreVault.helpHint')" :items="restoreHelpItems"
      :confirm-label="$t('common.close')" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { CloudDownload, AlertTriangle, Info } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import brandLogo from '@/assets/logo.png'
import { useSettingsStore } from '@/stores/settings'
import { useTelemetryStore } from '@/stores/telemetry'
import { useVaultStore } from '@/stores/vault'
import { useAccountStore } from '@/stores/account'
import { useAccountUiStore } from '@/stores/account-ui'
import { teamService } from '@/services/team-service'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { criticalOperationService } from '@/services/critical-operation-service'
import { useS3ProviderConfig } from '@/hooks/use-s3-provider-config'
import HelpDialog from '@/components/common/HelpDialog.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import { Input } from '@/components/ui/input'

interface RemoteVaultOption {
  vaultId: string
  name?: string
  fileCount: number
  lastModified: number | null
  lastModifiedLabel: string
}

const router = useRouter()
const { t } = useI18n()
const settingsStore = useSettingsStore()
const telemetryStore = useTelemetryStore()
const vaultStore = useVaultStore()
const accountStore = useAccountStore()
const accountUiStore = useAccountUiStore()

// ── Shared S3 provider config (reset on provider switch for restore flow) ────
const {
  selectedProvider,
  s3Draft,
  discoveredBuckets,
  bucketDiscoveryMsg,
  isDiscoveringBuckets,
  selectedProviderMeta,
  regionSelectOptions,
  providerSelectOptions,
  bucketSelectOptions,
  endpointPlaceholder,
  canDiscoverBuckets,
  discoverBuckets,
  validateConfig,
  buildS3Config,
  buildErrorText,
} = useS3ProviderConfig({ resetOnProviderChange: true })

// ── Restore-specific state ───────────────────────────────────────────────────
const selectedPath = ref<string | null>(null)
const step = ref(1)
const restoreProgress = vaultStore.restoreProgress
const vaultId = ref('')
const availableVaults = ref<RemoteVaultOption[]>([])
const showHelp = ref(false)
const vaultListSuccessMsg = ref('')
const isTesting = ref(false)
const isLoadingVaults = ref(false)
const isRestoring = ref(false)
const source = ref<'account' | 's3'>('s3')
const accountTeamId = ref('')
const isLoadingAccountVaults = ref(false)
const accountVaultsError = ref('')
const hasLoadedVaults = computed(() => availableVaults.value.length > 0)
const restoreHelpItems = computed(() => [
  t('restoreVault.helpSelectDir'),
  t('restoreVault.helpTestConn'),
  t('restoreVault.helpLoadVaults'),
])
const restorePercent = computed(() => {
  if (restoreProgress.totalFiles <= 0) return 0
  return Math.min(100, Math.round((restoreProgress.completedFiles / restoreProgress.totalFiles) * 100))
})

// ── Restore-specific watchers ────────────────────────────────────────────────

// Clear vault list when connection details change
watch(
  () => [
    s3Draft.endpoint,
    s3Draft.region,
    s3Draft.accessKeyId,
    s3Draft.secretAccessKey,
    s3Draft.bucket,
  ],
  () => {
    availableVaults.value = []
    vaultId.value = ''
    vaultListSuccessMsg.value = ''
  }
)

// Also clear vault list when provider changes (composable already clears buckets)
watch(selectedProvider, () => {
  availableVaults.value = []
  vaultId.value = ''
  vaultListSuccessMsg.value = ''
})

// ── Restore-specific methods ─────────────────────────────────────────────────

async function handleSelectDir() {
  const result = await settingsStore.selectFolderForRestore()
  if (!result) return
  selectedPath.value = result
}

function goToStep2() {
  if (!selectedPath.value) {
    notificationService.error(t('restoreVault.errorFolder'))
    return
  }
  step.value = 2
}

function selectSource(next: 'account' | 's3') {
  if (source.value === next) return
  source.value = next
  availableVaults.value = []
  vaultId.value = ''
  vaultListSuccessMsg.value = ''
  if (next === 'account') {
    void loadAccountVaults()
  }
}

async function loadAccountVaults() {
  if (!accountStore.isAuthenticated) return
  isLoadingAccountVaults.value = true
  accountVaultsError.value = ''
  try {
    const token = await accountStore.getFreshAccessToken()
    if (!token) throw new Error(t('restoreVault.accountLoginHint'))
    const { team } = await teamService.ensurePersonalTeam(token)
    accountTeamId.value = team.id
    const { vaults } = await teamService.listVaults(token, team.id)
    availableVaults.value = vaults.map((vault) => {
      const createdAt = Date.parse(vault.createdAt)
      return {
        vaultId: vault.vaultId,
        name: vault.name,
        fileCount: 0,
        lastModified: Number.isNaN(createdAt) ? null : createdAt,
        lastModifiedLabel: Number.isNaN(createdAt)
          ? t('restoreVault.unknownTime')
          : t('restoreVault.createdAtLabel', { time: new Date(createdAt).toLocaleString() }),
      }
    })
    vaultId.value = availableVaults.value[0]?.vaultId || ''
    vaultListSuccessMsg.value = availableVaults.value.length ? '' : t('restoreVault.noAccountVaults')
  } catch (error: any) {
    accountVaultsError.value = error?.message || t('restoreVault.accountLoadFailed')
    availableVaults.value = []
    vaultId.value = ''
  } finally {
    isLoadingAccountVaults.value = false
  }
}

watch(
  () => accountStore.isAuthenticated,
  (authenticated) => {
    if (authenticated && source.value === 'account') {
      void loadAccountVaults()
    }
  },
)

function goToStep3() {
  if (source.value === 'account') {
    if (!hasLoadedVaults.value) {
      notificationService.error(t('restoreVault.errorLoadVaultsFirst'))
      return
    }
    if (!vaultId.value.trim()) {
      notificationService.error(t('restoreVault.errorVaultId'))
      return
    }
    step.value = 3
    return
  }
  if (!validateConfig({ requireBucket: true })) return

  if (!hasLoadedVaults.value) {
    notificationService.error(t('restoreVault.errorLoadVaultsFirst'))
    return
  }

  if (!vaultId.value.trim()) {
    notificationService.error(t('restoreVault.errorVaultId'))
    return
  }

  step.value = 3
}

async function testConnection() {
  if (!validateConfig({ requireBucket: true })) return

  isTesting.value = true

  try {
    await settingsStore.testS3Connection(buildS3Config())
    await loadVaultIds({ rethrow: true })
  } catch (error: any) {
    telemetryStore.capture('storage_connection_test_failed', 'diagnostic', {
      provider: selectedProvider.value,
      message: error?.message || 'Unknown error',
    })
    notificationService.error(buildErrorText(error))
  } finally {
    isTesting.value = false
  }
}

async function loadVaultIds(options?: { rethrow?: boolean }) {
  vaultListSuccessMsg.value = ''
  isLoadingVaults.value = true

  try {
    const items = await vaultStore.listRemoteVaultIds(buildS3Config())
    availableVaults.value = items.map((item: { vaultId: string; fileCount: number; lastModified: number | null }) => ({
      ...item,
      lastModifiedLabel: item.lastModified ? new Date(item.lastModified).toLocaleString() : t('restoreVault.unknownTime'),
    }))
    if (availableVaults.value.length > 0) {
      const matched = availableVaults.value.find((item) => item.vaultId === vaultId.value)
      vaultId.value = matched?.vaultId || availableVaults.value[0].vaultId
    }
    vaultListSuccessMsg.value = availableVaults.value.length > 0 ? t('restoreVault.vaultsLoaded') : t('restoreVault.noVaults')
  } catch (error: any) {
    if (options?.rethrow) throw error
    telemetryStore.capture('restore_remote_list_failed', 'diagnostic', {
      provider: selectedProvider.value,
      message: error?.message || 'Unknown error',
    })
    notificationService.error(buildErrorText(error))
  } finally {
    isLoadingVaults.value = false
  }
}

async function handleRestore() {
  if (!selectedPath.value) {
    notificationService.error(t('restoreVault.errorFolder'))
    return
  }

  if (!vaultId.value.trim()) {
    notificationService.error(t('restoreVault.errorVaultId'))
    return
  }

  const confirmed = await confirmDialogService.confirm({
    title: t('restoreVault.confirmRestoreTitle'),
    message: t('restoreVault.confirmRestoreMessage', {
      path: selectedPath.value,
      vaultId: vaultId.value.trim(),
    }),
    confirmLabel: t('restoreVault.confirmRestoreConfirm'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return

  const releaseCriticalOperation = criticalOperationService.begin(t('restoreVault.restoring'), {
    exclusive: true,
    progress: {
      detail: t('syncProtection.preparing'),
      current: 0,
      total: 0,
      percent: 5,
    },
  })
  if (!releaseCriticalOperation) return

  const stopProgressWatch = watch(
    () => ({
      current: restoreProgress.completedFiles,
      total: restoreProgress.totalFiles,
      detail: restoreProgress.currentFile || t('syncProtection.preparing'),
    }),
    (progress) => {
      releaseCriticalOperation.update(progress)
    },
    { immediate: true },
  )

  isRestoring.value = true
  const restoreS3Config = buildS3Config()

  try {
    await vaultStore.setVaultRoot(selectedPath.value)
    if (source.value === 'account') {
      await vaultStore.restoreVaultFromAccount(accountTeamId.value, vaultId.value)
    } else {
      await vaultStore.restoreVaultFromS3(vaultId.value, restoreS3Config)
      settingsStore.setS3Config(restoreS3Config)
    }
    telemetryStore.capture('restore_success', 'diagnostic', {
      provider: source.value === 'account' ? 'account' : selectedProvider.value,
      result: 'success',
    })
    router.push('/unlock-vault')
  } catch (error: any) {
    telemetryStore.capture('restore_failed', 'diagnostic', {
      provider: selectedProvider.value,
      message: error?.message || 'Unknown error',
    })
    notificationService.error(buildErrorText(error))
  } finally {
    isRestoring.value = false
    stopProgressWatch()
    releaseCriticalOperation()
  }
}

function goBack() {
  router.push('/welcome')
}
</script>

<style scoped>
.restore-container {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 34px;
  background: var(--app-bg);
  color: var(--app-text-primary);
  overflow: hidden;
}

.restore-shell {
  width: min(560px, 100%);
  max-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.restore-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
  max-width: 260px;
  margin-top: 3px;
  overflow: hidden;
  color: var(--app-text-muted);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.top-link {
  flex: 0 0 auto;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  padding: 8px 12px;
  color: var(--app-text-secondary);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  box-shadow: none;
}

.restore-card {
  width: 100%;
  max-height: calc(100vh - 120px);
  overflow-y: auto;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface);
  box-shadow: none;
  padding: 30px 32px 28px;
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
  background: var(--app-surface-muted);
  padding: 12px 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  margin-bottom: 24px;
  word-break: break-all;
}

.label {
  font-weight: 700;
  color: var(--app-text-primary);
  margin-right: 8px;
}

.path {
  color: var(--app-text-secondary);
  font-family: var(--app-font-mono);
}

.form-group {
  margin-bottom: 16px;
}

.step2-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 14px;
}

.form-group--full {
  grid-column: 1 / -1;
}

.form-group label {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--app-text-primary);
}

.field-hint {
  margin: 7px 0 0;
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1.5;
}

.provider-select-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.provider-select-row > :first-child {
  flex: 1;
  min-width: 0;
}

.provider-hint-icon {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  color: var(--app-text-muted);
  cursor: help;
}

.provider-hint-icon::after {
  content: attr(data-tooltip);
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  white-space: nowrap;
  background: var(--app-text-primary);
  color: var(--app-text-inverse);
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.provider-hint-icon:hover::after {
  opacity: 1;
}

.bucket-row {
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.bucket-row > :deep(.app-input-shell),
.bucket-row :deep(.app-select-root) {
  flex: 1;
  min-width: 0;
}

.btn-discover {
  flex: 0 0 132px;
  min-height: 52px;
}

.vault-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 4px;
}

.vault-option {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  padding: 11px 13px;
  background: var(--app-surface);
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vault-option.selected {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.vault-option-id {
  font-size: 13px;
  font-weight: 700;
  color: var(--app-text-primary);
  word-break: break-all;
}

.vault-option-meta,
.vault-option-empty {
  font-size: 12px;
  color: var(--app-text-secondary);
}

.danger-note {
  margin-top: 16px;
  padding: 14px 16px;
  border-radius: var(--app-radius-lg);
  background: var(--app-danger-soft);
  border: 1px solid color-mix(in srgb, var(--app-danger) 24%, transparent);
  color: var(--app-danger);
}

.danger-note__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 700;
}

.danger-note__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.danger-note__text {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
}

.danger-note__text + .danger-note__text {
  margin-top: 6px;
}

.restore-progress {
  margin-top: 18px;
  padding: 14px;
  border-radius: var(--app-radius-lg);
  background: var(--app-success-soft);
  border: 1px solid color-mix(in srgb, var(--app-success) 24%, transparent);
}

.restore-progress-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--app-success);
}

.restore-progress-bar {
  height: 10px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-muted);
  overflow: hidden;
}

.restore-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--app-accent);
  transition: width 0.2s ease;
}

.restore-progress-count,
.restore-progress-file {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--app-text-secondary);
}

.restore-progress-file {
  word-break: break-all;
  color: var(--app-text-muted);
}

.actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  flex-wrap: wrap;
}

.actions-step1 {
  flex-direction: row;
  align-items: stretch;
  gap: 14px;
}

.btn-step1-select,
.btn-step1-next {
  flex: 1;
  width: auto;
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
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
}

.text-button:hover {
  color: var(--app-text-primary);
  transform: none;
  box-shadow: none;
}

.btn-primary,
.btn-secondary {
  flex: 1;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  transition: background-color var(--app-motion-base), border-color var(--app-motion-base), color var(--app-motion-base), box-shadow var(--app-motion-base), opacity var(--app-motion-base);
}

.btn-primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  box-shadow: none;
}

.btn-secondary {
  border-color: var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.btn-primary:not(:disabled):hover {
  background: var(--app-accent-strong);
}

.btn-secondary:not(:disabled):hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

.btn-primary:disabled,
.btn-secondary:disabled {
  cursor: not-allowed;
  opacity: 0.58;
  box-shadow: none;
}

.success-text {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 13px;
  border: 1px solid color-mix(in srgb, var(--app-success) 24%, transparent);
  border-radius: var(--app-radius-lg);
  background: var(--app-success-soft);
  color: var(--app-success);
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.5;
}

.top-link:hover,
.vault-option:hover {
  background: var(--app-surface-hover);
  border-color: var(--app-border-strong);
}

.top-link:focus-visible,
.text-button:focus-visible,
.btn-primary:focus-visible,
.btn-secondary:focus-visible,
.vault-option:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

@media (max-width: 620px) {
  .restore-container {
    align-items: stretch;
    padding: 18px;
  }

  .restore-shell {
    justify-content: center;
  }

  .restore-topbar {
    align-items: flex-start;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 20px;
    padding-bottom: 16px;
  }

  .top-link {
    width: auto;
  }

  .card-footer {
    margin-top: 16px;
  }

  .restore-card {
    max-height: calc(100vh - 132px);
    border-radius: var(--app-radius-xl);
    padding: 28px 20px 24px;
  }

  .actions {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .actions-step1 {
    flex-direction: row;
  }

  .step2-grid {
    grid-template-columns: 1fr;
  }

  .form-group--full {
    grid-column: auto;
  }

  .bucket-row {
    flex-direction: column;
  }
  .btn-discover {
    flex-basis: auto;
  }

  .btn-primary,
  .btn-secondary {
    width: 100%;
  }

  h2 {
    font-size: 22px;
    line-height: 1.3;
  }

  .desc,
  .path {
    font-size: 13px;
  }

  .current-path {
    padding: 10px;
    margin-bottom: 14px;
  }

  .vault-picker {
    max-height: 180px;
  }
}

.restore-source-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.restore-source-tabs button {
  flex: 1;
  min-height: 38px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.restore-source-tabs button.active {
  border-color: var(--app-accent);
  color: var(--app-text-primary);
}

.account-restore-panel .actions {
  justify-content: flex-start;
}

.error-text {
  color: var(--app-danger, #c0392b);
}
</style>
