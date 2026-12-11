<template>
  <div class="sync-setting">
    <div class="sync-status-line">
      <span class="sync-status-item" :class="modeStatusClass">
        <component :is="modeIcon" class="summary-icon" />
        {{ modeStatusLabel }}
      </span>
      <span class="sync-status-item" :class="vaultStore.state.isUnlocked ? 'success' : 'warning'">
        <LockKeyhole class="summary-icon" />
        {{ vaultStore.state.isUnlocked ? $t('settings.syncSummary.vaultUnlocked') : $t('settings.syncSummary.vaultLocked') }}
      </span>
      <span v-if="currentMode !== 'local'" class="sync-status-item muted">{{ lastSyncedLabel }}</span>
      <span v-if="currentMode !== 'local' && (remoteSummary?.outboxCount || 0) > 0" class="sync-status-item warning">
        <RefreshCw class="summary-icon" />
        {{ $t('settings.syncMode.pendingCount', { count: remoteSummary?.outboxCount || 0 }) }}
      </span>
      <span v-if="remoteConflictEntries.length > 0" class="sync-status-item warning">
        <AlertTriangle class="summary-icon" />
        {{ $t('settings.syncSummary.conflictCount', { count: remoteConflictEntries.length }) }}
      </span>
    </div>

    <div>
      <div class="sync-picker-label">{{ $t('settings.syncMode.title') }}</div>

      <div class="sync-mode-options" role="radiogroup" :aria-label="$t('settings.syncMode.title')">
        <button
          v-for="opt in modeOptions"
          :key="opt.value"
          type="button"
          role="radio"
          class="sync-mode-option"
          :class="{ active: currentMode === opt.value, pending: pendingMode === opt.value, disabled: opt.disabled }"
          :aria-checked="displayMode === opt.value"
          :disabled="opt.disabled"
          @click="handleModeOptionClick(opt.value)"
        >
          <span class="sync-mode-option-icon-tile">
            <component :is="opt.icon" class="sync-mode-option-icon" />
          </span>
          <span class="sync-mode-option-copy">
            <strong>{{ opt.label }}</strong>
            <small v-if="currentMode !== opt.value && opt.disabledReason" class="is-reason">{{ opt.disabledReason }}</small>
            <small v-else-if="opt.desc">{{ opt.desc }}</small>
          </span>
          <span v-if="currentMode === opt.value" class="status-token" :class="opt.value === 'account' && accountSessionExpired ? 'warning' : 'success'">{{ opt.value === 'account' && accountSessionExpired ? $t('settings.syncMode.sessionExpired') : $t('settings.syncMode.current') }}</span>
          <span v-else-if="opt.badge" class="status-token warning">{{ opt.badge }}</span>
          <span v-else class="sync-mode-radio" aria-hidden="true" />
        </button>
      </div>

      <div v-if="activeProgress" class="sync-progress-panel">
        <div class="sync-progress-head">
          <span>{{ activeProgress.label }}</span>
          <strong>{{ activeProgress.percent }}%</strong>
        </div>
        <div class="sync-progress-track">
          <span :style="{ width: `${activeProgress.percent}%` }"></span>
        </div>
        <p>{{ activeProgress.path }}</p>
      </div>

      <span v-if="modeSwitchStatus" class="feedback-pill" :class="modeSwitchStatus.success ? 'success' : 'error'">
        {{ modeSwitchStatus.message }}
      </span>
    </div>

    <div class="settings-card sync-panel-card">
      <div v-if="currentMode !== 'local' && !pendingMode" class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ $t('settings.syncMode.manualSyncLabel') }}</strong>
        </div>
        <div class="action-bar">
          <AppButton variant="secondary" :disabled="isAnySyncOperationActive || syncStore.isSyncing || !vaultStore.state.isUnlocked" @click="handleManualSync">
            <RefreshCw :class="{ spin: syncStore.isSyncing }" :size="15" />
            {{ syncStore.isSyncing ? $t('settings.syncSummary.localRefreshing') : $t('settings.syncMode.syncNow') }}
          </AppButton>
          <span v-if="syncStore.syncError" class="feedback-pill error">{{ syncStore.syncError }}</span>
        </div>
      </div>

      <div v-if="displayMode === 'local'">
      <div class="sync-path-row">
        <span>{{ $t('settings.syncSummary.vaultPathLabel') }}</span>
        <strong :title="vaultStore.state.vaultRoot || ''">{{ vaultStore.state.vaultRoot || $t('settings.security.notConnected') }}</strong>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ $t('settings.syncSummary.localSyncTitle') }}</strong>
        </div>
        <button type="button" class="switch" :class="{ checked: syncStore.config.enabled }" @click="syncStore.config.enabled = !syncStore.config.enabled">
          <span></span>
        </button>
      </div>

      <div v-if="syncStore.config.enabled" class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ $t('settings.sync.autoSync') }}</strong>
          <span>{{ $t('settings.syncSummary.autoSyncDesc') }}</span>
        </div>
        <button type="button" class="switch" :class="{ checked: syncStore.config.autoSync }" @click="syncStore.config.autoSync = !syncStore.config.autoSync">
          <span></span>
        </button>
      </div>

      <div class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ $t('settings.syncSummary.localRefreshLabel') }}</strong>
          <span>{{ $t('settings.syncSummary.localRefreshExplain') }}</span>
        </div>
        <div class="action-bar">
          <AppButton variant="secondary" :disabled="isAnySyncOperationActive" @click="handleLocalRefresh">
            <RefreshCw :class="{ spin: isRefreshingLocal }" :size="15" />
            {{ isRefreshingLocal ? $t('settings.syncSummary.localRefreshing') : $t('settings.syncSummary.localRefreshNow') }}
          </AppButton>
          <span v-if="localRefreshStatus" class="feedback-pill" :class="localRefreshStatus.success ? 'success' : 'error'">
            {{ localRefreshStatus.message }}
          </span>
        </div>
      </div>
      </div>

      <div v-if="displayMode === 's3'">
        <p v-if="currentMode !== 's3'" class="sync-panel-hint">{{ $t('settings.syncMode.previewHint') }}</p>
        <p v-if="!vaultStore.state.isUnlocked" class="sync-panel-hint">{{ $t('settings.syncMode.lockedCredentialsHint') }}</p>

        <S3ConnectionForm
          :draft="s3Draft"
          :selected-provider="selectedProvider"
          :provider-meta="selectedProviderMeta"
          :provider-options="providerSelectOptions"
          :region-options="regionSelectOptions"
          :bucket-options="bucketSelectOptions"
          :endpoint-placeholder="endpointPlaceholder"
          :bucket-discovery-msg="bucketDiscoveryMsg"
          :is-discovering-buckets="isDiscoveringBuckets"
          :can-discover-buckets="canDiscoverBuckets"
          :show-endpoint-in-core="showEndpointInCore"
          :show-region-in-core="showRegionInCore"
          @update:selected-provider="onProviderUpdate"
          @discover-buckets="discoverBuckets"
          @open-docs="openProviderDocs"
        />

        <div class="settings-row">
          <div class="settings-row-copy">
            <strong>{{ $t('settings.storageSummary.stepTest') }}</strong>
          </div>
          <div class="action-bar">
            <AppButton variant="secondary" :disabled="isTesting || !hasS3RequiredFields" @click="testConnection">
              <RefreshCw v-if="isTesting" class="spin" :size="15" />
              <CheckCircle2 v-else :size="15" />
              {{ isTesting ? $t('settings.s3.testing') : $t('settings.s3.testConn') }}
            </AppButton>
            <span v-if="testResult" class="feedback-pill" :class="testResult.success ? 'success' : 'error'">
              {{ testResult.message }}
            </span>
          </div>
        </div>
      </div>

      <div v-else-if="displayMode === 'account'">
      <div v-if="currentMode === 'account'" class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ $t('settings.accountSync.statusEnabled') }}</strong>
          <span>{{ $t('settings.accountSync.enabledDesc') }}</span>
        </div>
        <div class="action-bar">
          <AppButton variant="danger" :disabled="isModeSwitchBusy || !vaultStore.state.isUnlocked" @click="handleModeOptionClick('local')">
            {{ $t('settings.accountSync.unbind') }}
          </AppButton>
        </div>
      </div>

      <div v-else class="settings-row">
        <div class="settings-row-copy">
          <strong>{{ $t('settings.syncMode.account') }}</strong>
          <span>{{ $t('settings.syncMode.accountDesc') }}</span>
        </div>
        <div class="action-bar">
          <AppButton v-if="accountSessionExpired" variant="primary" @click="accountUiStore.openAuthDialog('login')">
            {{ $t('settings.accountSync.loginFirst') }}
          </AppButton>
        </div>
      </div>
      </div>

      <div v-if="pendingMode && pendingMode !== currentMode" class="sync-apply-bar">
        <span class="sync-apply-copy">
          {{ $t('settings.syncMode.applyHint', { mode: pendingModeLabel }) }}
        </span>
        <div class="sync-apply-actions">
          <AppButton variant="secondary" :disabled="isModeSwitchBusy" @click="cancelPendingMode">
            {{ $t('common.cancel') }}
          </AppButton>
          <AppButton
            variant="primary"
            :disabled="isModeSwitchBusy || (pendingMode === 's3' && !hasS3RequiredFields)"
            @click="applyPendingMode"
          >
            {{ pendingApplyLabel }}
          </AppButton>
        </div>
      </div>
    </div>

    <div v-if="currentMode !== 'local' && !pendingMode && (accountSessionExpired || syncStatus || remoteSyncingFiles.length > 0 || remoteErrorFiles.length > 0 || remoteConflictEntries.length > 0)" class="settings-card settings-flat-section sync-mode-section">
      <div class="section-head inline compact">
        <div>
          <h3>{{ $t('settings.syncSummary.remoteSyncStatusTitle') }}</h3>
        </div>
      </div>

      <div v-if="accountSessionExpired" class="file-status warning">
        <AlertTriangle :size="13" />
        <span>{{ $t('settings.syncMode.sessionExpiredDesc') }}</span>
        <AppButton variant="secondary" size="sm" @click="accountUiStore.openAuthDialog('login')">
          {{ $t('settings.accountSync.loginFirst') }}
        </AppButton>
      </div>

      <template v-else>
      <span v-if="syncStatus" class="feedback-pill" :class="syncStatus.success ? 'success' : 'error'">
        {{ syncStatus.message }}
      </span>

      <div v-if="remoteSyncingFiles.length > 0" class="file-status-list">
        <div v-for="f in remoteSyncingFiles" :key="f.path" class="file-status">
          <RefreshCw class="spin" :size="13" />
          <span>{{ f.path }}</span>
        </div>
      </div>

      <div v-if="remoteErrorFiles.length > 0" class="file-status-list">
        <div v-for="f in remoteErrorFiles" :key="f.path" class="file-status error">
          <AlertTriangle :size="13" />
          <span>{{ f.path }}</span>
          <small>{{ f.error }}</small>
        </div>
      </div>

      <div v-if="remoteConflictEntries.length > 0" class="file-status-list">
        <div v-for="c in remoteConflictEntries" :key="c.docId" class="file-status warning">
          <AlertTriangle :size="13" />
          <span>{{ c.relativePath }}</span>
          <small>{{ $t('settings.syncSummary.conflictDetail', { localRev: c.localRevision, remoteRev: c.remoteRevision }) }}</small>
          <AppButton
            variant="secondary"
            size="sm"
            :disabled="resolvingDocId === c.docId || isAnySyncOperationActive"
            @click="resolveConflict(c.docId, 'local')"
          >
            {{ $t('settings.syncMode.keepLocal') }}
          </AppButton>
          <AppButton
            variant="danger"
            size="sm"
            :disabled="resolvingDocId === c.docId || isAnySyncOperationActive"
            @click="resolveConflict(c.docId, 'remote')"
          >
            {{ $t('settings.syncMode.useRemote') }}
          </AppButton>
        </div>
      </div>
      </template>

    </div>

    <div class="sync-advanced settings-card">
      <div class="section-head inline compact">
        <div>
          <h3>{{ $t('settings.syncMode.advancedTitle') }}</h3>
        </div>
        <button type="button" class="advanced-toggle" @click="showAdvancedOps = !showAdvancedOps">
          <ChevronDown :size="15" :class="{ open: showAdvancedOps }" />
          {{ showAdvancedOps ? $t('settings.storageSummary.hideAdvanced') : $t('settings.storageSummary.showAdvanced') }}
        </button>
      </div>

      <div v-if="showAdvancedOps" class="settings-action-list">
        <div v-if="currentMode !== 'local'" class="settings-action-row">
          <div class="settings-row-copy">
            <strong>{{ $t('settings.syncSummary.uploadActionTitle') }}</strong>
          </div>
          <AppButton variant="secondary" :disabled="isAnySyncOperationActive || !canRunCloudSyncActions" @click="handleFullUpload">
            <Upload :size="15" />
            {{ $t('settings.s3.uploadAll') }}
          </AppButton>
        </div>

        <div v-if="currentMode !== 'local'" class="settings-action-row danger">
          <div class="settings-row-copy">
            <strong>{{ $t('settings.syncSummary.downloadActionTitle') }}</strong>
          </div>
          <AppButton variant="danger" :disabled="isAnySyncOperationActive || !canRunCloudSyncActions" @click="handleFullDownload">
            <Download :size="15" />
            {{ $t('settings.s3.downloadAll') }}
          </AppButton>
        </div>

        <div class="settings-action-row sync-restore-row">
          <div class="settings-row-copy">
            <strong>{{ $t('settings.syncSummary.restoreCloudTitle') }}</strong>
          </div>
          <AppButton class="sync-restore-button" variant="primary" :disabled="isAnySyncOperationActive" @click="openRestoreVault">
            <CloudDownload :size="15" />
            {{ $t('settings.syncSummary.restoreCloudAction') }}
          </AppButton>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudDownload,
  Download,
  Folder,
  LockKeyhole,
  RefreshCw,
  Upload,
  UserRound,
} from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import S3ConnectionForm from './S3ConnectionForm.vue'
import { host } from '@/platform/host'
import { useSettingsStore } from '../../../stores/settings'
import { useSyncStore } from '../../../stores/sync'
import { useTelemetryStore } from '../../../stores/telemetry'
import { useVaultStore } from '../../../stores/vault'
import { useDevWorkspaceStore } from '../../../stores/devWorkspace'
import { useAccountStore } from '../../../stores/account'
import { useAccountUiStore } from '../../../stores/account-ui'
import { useS3ProviderConfig, type StorageProviderId } from '@/hooks/use-s3-provider-config'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { criticalOperationService } from '@/services/critical-operation-service'
import AppButton from '@/components/ui/button/AppButton.vue'
import type { VaultSyncMode } from '@/services/sync-mode'

const { t } = useI18n()
const router = useRouter()
const settingsStore = useSettingsStore()
const syncStore = useSyncStore()
const telemetryStore = useTelemetryStore()
const vaultStore = useVaultStore()
const devWorkspaceStore = useDevWorkspaceStore()
const accountStore = useAccountStore()
const accountUiStore = useAccountUiStore()

// 单实例约束：本组件是全页唯一的 S3 配置 hook 实例，子组件 S3ConnectionForm 只接 props。
const {
  selectedProvider,
  s3Draft,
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
  buildErrorText,
} = useS3ProviderConfig({ resetOnProviderChange: false })

function onProviderUpdate(value: StorageProviderId) {
  selectedProvider.value = value
}

// Sync draft changes back to the settings store for auto-persist.
// 不变式：这里不写 enabled/syncEnabled——同步开关只经 setVaultSyncMode 变更。
watch(s3Draft, (draft) => {
  Object.assign(settingsStore.s3Config, {
    endpoint: draft.endpoint,
    region: draft.region,
    accessKeyId: draft.accessKeyId,
    secretAccessKey: draft.secretAccessKey,
    bucket: draft.bucket,
  })
}, { deep: true })

const isTesting = ref(false)
const testResult = ref<{ success: boolean; message: string } | null>(null)
const isSyncing = ref(false)
const syncStatus = ref<{ success: boolean; message: string } | null>(null)
const isRefreshingLocal = ref(false)
const localRefreshStatus = ref<{ success: boolean; message: string } | null>(null)
const syncOperation = ref({
  kind: null as null | 'upload' | 'download',
  label: '',
  path: '',
  current: 0,
  total: 0,
})
const isAccountSyncBusy = ref(false)
const bindProgress = ref<{ current: number; total: number; path: string } | null>(null)
const isModeSwitchBusy = ref(false)
const modeSwitchStatus = ref<{ success: boolean; message: string } | null>(null)
const pendingMode = ref<VaultSyncMode | null>(null)
const showAdvancedOps = ref(false)
const resolvingDocId = ref<string | null>(null)
const modeVersion = ref(0)
const remoteSummary = ref<{ outboxCount: number; lastPushedAt: number; lastPulledAt: number } | null>(null)

const hasS3RequiredFields = computed(() => {
  return Boolean(
    s3Draft.endpoint?.trim() &&
    s3Draft.region?.trim() &&
    s3Draft.accessKeyId?.trim() &&
    s3Draft.secretAccessKey?.trim() &&
    s3Draft.bucket?.trim()
  )
})
const showEndpointInCore = computed(() => selectedProvider.value === 'cloudflare' || selectedProvider.value === 'custom')
const showRegionInCore = computed(() => selectedProvider.value === 'custom')
const cloudSyncAvailable = computed(() => host.runtime.hasNativeHost && settingsStore.s3Config.enabled && hasS3RequiredFields.value)
const currentMode = computed<VaultSyncMode>(() => {
  void modeVersion.value
  return vaultStore.getSyncMode()
})
const displayMode = computed<VaultSyncMode>(() => pendingMode.value ?? currentMode.value)
const pendingModeLabel = computed(() => {
  if (pendingMode.value === 'account') return t('settings.syncMode.account')
  if (pendingMode.value === 's3') return t('settings.syncMode.s3')
  if (pendingMode.value === 'local') return t('settings.syncMode.local')
  return ''
})
const pendingApplyLabel = computed(() => {
  if (pendingMode.value === 'account') return t('settings.accountSync.enable')
  if (pendingMode.value === 's3') return t('settings.syncMode.enableS3')
  return t('settings.syncMode.switchToLocalConfirm')
})
const accountSessionExpired = computed(() => !accountStore.isAuthenticated || accountStore.accessTokenExpired)
const modeIcon = computed(() => {
  if (currentMode.value === 'account') return UserRound
  if (currentMode.value === 's3') return Cloud
  return Folder
})
const modeStatusLabel = computed(() => {
  const mode = currentMode.value
  if (mode === 'account') {
    if (accountSessionExpired.value) return t('settings.syncMode.sessionExpired')
    return vaultStore.isAccountBound()
      ? t('settings.accountSync.statusEnabled')
      : t('settings.syncMode.local')
  }
  if (mode === 's3') {
    return vaultStore.state.isUnlocked && cloudSyncAvailable.value
      ? t('settings.syncSummary.cloudSyncEnabled')
      : t('settings.syncSummary.cloudSyncAvailable')
  }
  return syncStore.config.enabled
    ? t('settings.syncSummary.localSyncEnabled')
    : t('settings.syncSummary.localSyncDisabled')
})
const modeStatusClass = computed(() => {
  if (!vaultStore.state.isUnlocked) return 'warning'
  if (currentMode.value === 'local') return syncStore.config.enabled ? 'success' : 'warning'
  if (currentMode.value === 'account') return accountSessionExpired.value ? 'warning' : 'success'
  return cloudSyncAvailable.value ? 'success' : 'warning'
})

const isAnySyncOperationActive = computed(() => isSyncing.value || isRefreshingLocal.value || isModeSwitchBusy.value || syncStore.isSyncing || criticalOperationService.isActive.value)
const canRunCloudSyncActions = computed(() => {
  if (isAnySyncOperationActive.value || !vaultStore.state.isUnlocked) return false
  if (currentMode.value === 'account') return accountStore.isAuthenticated
  if (currentMode.value === 's3') return cloudSyncAvailable.value
  return false
})
const syncProgressPercent = computed(() => {
  if (!syncOperation.value.kind) return 0
  if (syncOperation.value.total <= 0) return 5
  return Math.min(100, Math.max(5, Math.round((syncOperation.value.current / syncOperation.value.total) * 100)))
})
const bindProgressPercent = computed(() => {
  const progress = bindProgress.value
  if (!progress || progress.total <= 0) return 0
  return Math.min(100, Math.round((progress.current / progress.total) * 100))
})
const activeProgress = computed(() => {
  if (bindProgress.value) {
    return { label: bindProgress.value.path, path: bindProgress.value.path, percent: bindProgressPercent.value }
  }
  if (syncOperation.value.kind) {
    return { label: syncOperation.value.label, path: syncOperation.value.path, percent: syncProgressPercent.value }
  }
  return null
})
const remoteConflictEntries = computed(() => Object.values(vaultStore.remoteSyncConflicts))
const remoteSyncingFiles = computed(() => (
  Object.entries(vaultStore.remoteSyncStatus)
    .filter(([, entry]) => entry.state === 'syncing')
    .map(([path, entry]) => ({ path, state: entry.state }))
))
const remoteErrorFiles = computed(() => (
  Object.entries(vaultStore.remoteSyncStatus)
    .filter(([, entry]) => entry.state === 'error')
    .map(([path, entry]) => ({ path, error: entry.lastError || 'Unknown error' }))
))
const lastSyncedAt = computed(() => Math.max(remoteSummary.value?.lastPushedAt || 0, remoteSummary.value?.lastPulledAt || 0))
const lastSyncedLabel = computed(() => lastSyncedAt.value
  ? t('settings.syncMode.lastSynced', { time: new Date(lastSyncedAt.value).toLocaleString() })
  : t('settings.syncMode.neverSynced'))

const modeOptions = computed(() => {
  const unlocked = vaultStore.state.isUnlocked
  const writable = vaultStore.canWriteCurrentVault()
  const native = host.runtime.hasNativeHost
  const busy = isAnySyncOperationActive.value || isAccountSyncBusy.value
  const commonDisabled = !unlocked || !writable || busy
  const commonReason = !unlocked
    ? t('settings.syncMode.lockedHint')
    : !writable
      ? t('settings.syncMode.readonlyHint')
      : ''
  return [
    {
      value: 'local' as VaultSyncMode,
      icon: Folder,
      label: t('settings.syncMode.local'),
      desc: t('settings.syncMode.localDesc'),
      badge: '',
      disabledReason: commonReason,
      disabled: commonDisabled,
    },
    {
      value: 'account' as VaultSyncMode,
      icon: UserRound,
      label: t('settings.syncMode.account'),
      desc: t('settings.syncMode.accountDesc'),
      badge: accountStore.isAuthenticated ? '' : t('settings.syncMode.notLoggedIn'),
      disabledReason: !native ? t('settings.syncMode.browserOnly') : commonReason,
      disabled: commonDisabled || !native,
    },
    {
      value: 's3' as VaultSyncMode,
      icon: Cloud,
      label: t('settings.syncMode.s3'),
      desc: t('settings.syncMode.s3Desc'),
      badge: hasS3RequiredFields.value ? '' : t('settings.syncMode.configPending'),
      disabledReason: !native ? t('settings.syncMode.browserOnly') : commonReason,
      disabled: commonDisabled || !native,
    },
  ]
})

async function refreshSummary() {
  try {
    remoteSummary.value = await vaultStore.getRemoteSyncSummary()
  } catch {
    remoteSummary.value = null
  }
}

onMounted(() => {
  void refreshSummary()
})

watch(() => vaultStore.state.isUnlocked, () => {
  void refreshSummary()
})

function openRestoreVault() {
  router.push('/restore-vault')
}

function openProviderDocs() {
  void host.window.openUrl(selectedProviderMeta.value.docsUrl)
}

async function runS3Test(): Promise<boolean> {
  if (!validateConfig({ requireBucket: true })) return false

  isTesting.value = true
  testResult.value = null

  try {
    const success = await settingsStore.testS3Connection()
    testResult.value = success
      ? { success: true, message: t('settings.s3.successBucket', { bucket: s3Draft.bucket }) }
      : { success: false, message: t('settings.s3.fail') + t('settings.s3.checkConsole') }
    return success
  } catch (e: any) {
    testResult.value = { success: false, message: buildErrorText(e) }
    telemetryStore.capture('storage_connection_test_failed', 'diagnostic', {
      provider: selectedProvider.value,
      message: e?.message || 'Unknown error',
    })
    return false
  } finally {
    isTesting.value = false
  }
}

async function testConnection() {
  await runS3Test()
}

function switchConfirmCopy(mode: VaultSyncMode): { title: string; message: string; confirmLabel: string; tone?: 'default' | 'danger' } {
  if (mode === 'account') {
    return {
      title: t('settings.accountSync.bindConfirmTitle'),
      message: t('settings.accountSync.bindConfirmMessage'),
      confirmLabel: t('settings.accountSync.bindNow'),
    }
  }
  if (mode === 's3') {
    return {
      title: t('settings.syncMode.switchToS3Title'),
      message: currentMode.value === 'account'
        ? t('settings.syncMode.switchToS3FromAccountMessage')
        : t('settings.syncMode.switchToS3Message'),
      confirmLabel: t('settings.syncMode.enableS3'),
    }
  }
  return {
    title: t('settings.syncMode.switchToLocalTitle'),
    message: currentMode.value === 'account'
      ? t('settings.syncMode.switchToLocalFromAccountMessage')
      : t('settings.syncMode.switchToLocalMessage'),
    confirmLabel: t('settings.syncMode.switchToLocalConfirm'),
    tone: currentMode.value === 'account' ? 'danger' : 'default',
  }
}

function handleModeOptionClick(mode: VaultSyncMode) {
  if (isModeSwitchBusy.value || isAnySyncOperationActive.value) return
  if (!vaultStore.state.isUnlocked || !vaultStore.canWriteCurrentVault()) return
  pendingMode.value = mode === currentMode.value ? null : mode
}

function cancelPendingMode() {
  pendingMode.value = null
  modeSwitchStatus.value = null
}

async function applyPendingMode() {
  const mode = pendingMode.value
  if (!mode || mode === currentMode.value) return
  if (isModeSwitchBusy.value || isAnySyncOperationActive.value) return
  if (!vaultStore.state.isUnlocked || !vaultStore.canWriteCurrentVault()) return
  if (mode === 'account' && accountSessionExpired.value) {
    accountUiStore.openAuthDialog('login')
    return
  }
  if (mode === 's3') {
    if (!hasS3RequiredFields.value) return
    const tested = await runS3Test()
    if (!tested) return
  }

  const copy = switchConfirmCopy(mode)
  const confirmed = await confirmDialogService.confirm({
    title: copy.title,
    message: copy.message,
    confirmLabel: copy.confirmLabel,
    cancelLabel: t('common.cancel'),
    tone: copy.tone,
  })
  if (!confirmed) return

  await runModeSwitch(mode)
}

async function runModeSwitch(mode: VaultSyncMode) {
  isModeSwitchBusy.value = true
  modeSwitchStatus.value = null

  let releaseCriticalOperation: ReturnType<typeof criticalOperationService.begin>
  if (mode !== 'local') {
    const release = criticalOperationService.begin(t('settings.syncMode.switching'), {
      exclusive: true,
      progress: {
        detail: t('settings.syncSummary.preparing'),
        current: 0,
        total: 0,
        percent: 5,
      },
    })
    if (!release) {
      isModeSwitchBusy.value = false
      return
    }
    releaseCriticalOperation = release
  }

  try {
    if (mode === 'account') {
      isAccountSyncBusy.value = true
      bindProgress.value = null
      await vaultStore.setVaultSyncMode('account', (progress) => {
        bindProgress.value = progress
        releaseCriticalOperation?.update({
          detail: progress.path,
          current: progress.current,
          total: progress.total,
        })
      })
    } else if (mode === 's3') {
      syncOperation.value = {
        kind: 'upload',
        label: t('settings.syncSummary.uploadProgress'),
        path: t('settings.syncSummary.preparing'),
        current: 0,
        total: 0,
      }
      await vaultStore.setVaultSyncMode('s3', (progress) => {
        releaseCriticalOperation?.update({
          detail: progress.path,
          current: progress.current,
          total: progress.total,
        })
        syncOperation.value = {
          kind: 'upload',
          label: t('settings.syncSummary.uploadProgress'),
          path: progress.path,
          current: progress.current,
          total: progress.total,
        }
      })
    } else {
      await vaultStore.setVaultSyncMode('local')
    }
    modeVersion.value += 1
    pendingMode.value = null
    modeSwitchStatus.value = { success: true, message: t('settings.syncMode.switchDone') }
    await refreshSummary()
  } catch (e: any) {
    modeSwitchStatus.value = { success: false, message: e?.message || t('common.operationFailed') }
  } finally {
    isModeSwitchBusy.value = false
    isAccountSyncBusy.value = false
    bindProgress.value = null
    syncOperation.value = { kind: null, label: '', path: '', current: 0, total: 0 }
    releaseCriticalOperation?.()
  }
}

async function handleManualSync() {
  if (isAnySyncOperationActive.value || syncStore.isSyncing) return
  await syncStore.syncWorkspace('manual').catch(() => {})
  await refreshSummary()
}

async function resolveConflict(docId: string, choice: 'local' | 'remote') {
  if (resolvingDocId.value || isAnySyncOperationActive.value) return
  if (choice === 'remote') {
    const confirmed = await confirmDialogService.confirm({
      title: t('settings.syncMode.conflictRemoteTitle'),
      message: t('settings.syncMode.conflictRemoteMessage'),
      confirmLabel: t('settings.syncMode.useRemote'),
      cancelLabel: t('common.cancel'),
      tone: 'danger',
    })
    if (!confirmed) return
  }

  resolvingDocId.value = docId
  syncStatus.value = null
  try {
    await vaultStore.resolveRemoteSyncConflict(docId, choice)
    syncStatus.value = { success: true, message: t('settings.syncMode.conflictResolved') }
    await refreshSummary()
  } catch (e: any) {
    syncStatus.value = { success: false, message: e?.message || t('common.operationFailed') }
  } finally {
    resolvingDocId.value = null
  }
}

async function handleFullUpload() {
  if (isAnySyncOperationActive.value) return

  const confirmed = await confirmDialogService.confirm({
    title: t('settings.s3.uploadAll'),
    message: t('settings.s3.uploadConfirm'),
    confirmLabel: t('settings.s3.uploadAll'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  if (isAnySyncOperationActive.value) return

  const releaseCriticalOperation = criticalOperationService.begin(t('settings.syncSummary.uploadProgress'), {
    exclusive: true,
    progress: {
      detail: t('settings.syncSummary.preparing'),
      current: 0,
      total: 0,
      percent: 5,
    },
  })
  if (!releaseCriticalOperation) return

  isSyncing.value = true
  syncStatus.value = null
  syncOperation.value = {
    kind: 'upload',
    label: t('settings.syncSummary.uploadProgress'),
    path: t('settings.syncSummary.preparing'),
    current: 0,
    total: 0,
  }
  try {
    await vaultStore.uploadAllToS3((progress) => {
      releaseCriticalOperation.update({
        detail: progress.path,
        current: progress.current,
        total: progress.total,
      })
      syncOperation.value = {
        kind: 'upload',
        label: t('settings.syncSummary.uploadProgress'),
        path: progress.path,
        current: progress.current,
        total: progress.total,
      }
    })
    syncStatus.value = { success: true, message: t('settings.s3.syncSuccess') }
    telemetryStore.capture('sync_success', 'diagnostic', {
      provider: selectedProvider.value,
      result: 'success',
    })
  } catch (e: any) {
    syncStatus.value = { success: false, message: t('settings.s3.syncFail') + e.message }
    telemetryStore.capture('sync_failed', 'diagnostic', {
      phase: 'full_upload',
      message: e?.message || 'Unknown error',
    })
  } finally {
    isSyncing.value = false
    releaseCriticalOperation()
    syncOperation.value = { kind: null, label: '', path: '', current: 0, total: 0 }
    await refreshSummary()
  }
}

async function handleFullDownload() {
  if (isAnySyncOperationActive.value) return

  const confirmed = await confirmDialogService.confirm({
    title: t('settings.s3.downloadAll'),
    message: t('settings.s3.downloadConfirm'),
    confirmLabel: t('settings.s3.downloadAll'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  if (isAnySyncOperationActive.value) return

  const releaseCriticalOperation = criticalOperationService.begin(t('settings.syncSummary.downloadProgress'), {
    exclusive: true,
    progress: {
      detail: t('settings.syncSummary.preparing'),
      current: 0,
      total: 0,
      percent: 5,
    },
  })
  if (!releaseCriticalOperation) return

  isSyncing.value = true
  syncStatus.value = null
  syncOperation.value = {
    kind: 'download',
    label: t('settings.syncSummary.downloadProgress'),
    path: t('settings.syncSummary.preparing'),
    current: 0,
    total: 0,
  }
  try {
    await vaultStore.downloadAllFromS3((progress) => {
      releaseCriticalOperation.update({
        detail: progress.path,
        current: progress.current,
        total: progress.total,
      })
      syncOperation.value = {
        kind: 'download',
        label: t('settings.syncSummary.downloadProgress'),
        path: progress.path,
        current: progress.current,
        total: progress.total,
      }
    })
    await devWorkspaceStore.reloadFromDisk()
    syncStatus.value = { success: true, message: t('settings.s3.syncSuccess') }
    telemetryStore.capture('sync_success', 'diagnostic', {
      provider: selectedProvider.value,
      result: 'success',
    })
  } catch (e: any) {
    syncStatus.value = { success: false, message: t('settings.s3.syncFail') + e.message }
    telemetryStore.capture('sync_failed', 'diagnostic', {
      phase: 'full_download',
      message: e?.message || 'Unknown error',
    })
  } finally {
    isSyncing.value = false
    releaseCriticalOperation()
    syncOperation.value = { kind: null, label: '', path: '', current: 0, total: 0 }
    await refreshSummary()
  }
}

async function handleLocalRefresh() {
  if (isAnySyncOperationActive.value) return

  const confirmed = await confirmDialogService.confirm({
    title: t('settings.syncSummary.localRefreshNow'),
    message: t('settings.syncSummary.localRefreshConfirm'),
    confirmLabel: t('settings.syncSummary.localRefreshNow'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  if (isAnySyncOperationActive.value) return

  isRefreshingLocal.value = true
  localRefreshStatus.value = null
  try {
    await vaultStore.loadManifest()
    await devWorkspaceStore.reloadFromDisk()
    localRefreshStatus.value = { success: true, message: t('settings.syncSummary.localRefreshSuccess') }
  } catch (e: any) {
    localRefreshStatus.value = { success: false, message: e?.message || t('common.operationFailed') }
  } finally {
    isRefreshingLocal.value = false
  }
}
</script>

<style scoped>
.sync-setting {
  display: grid;
  align-content: start;
  gap: var(--app-space-5);
  max-width: 800px;
}

.settings-card {
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: none;
}

/* 状态行：状态项是胶囊，上次同步时间是纯文本 */
.sync-status-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--app-space-2);
}

.sync-status-item {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  min-height: var(--app-control-xs);
  padding: var(--app-space-1) var(--app-space-2);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}

.sync-status-item.success {
  border-color: color-mix(in srgb, var(--app-success) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-success-soft) 62%, var(--app-surface));
  color: var(--app-success);
}

.sync-status-item.warning {
  border-color: color-mix(in srgb, var(--app-warning) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-warning-soft) 62%, var(--app-surface));
  color: var(--app-warning);
}

.sync-status-item.muted {
  padding-inline: var(--app-space-1);
  border-color: transparent;
  background: transparent;
  color: var(--app-text-muted);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.summary-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.success {
  color: var(--app-success);
}

.warning {
  color: var(--app-warning);
}

.error {
  color: var(--app-danger);
}

.info {
  color: var(--app-info);
}

.sync-picker-label {
  margin-bottom: var(--app-space-2);
  font-size: var(--app-font-sm);
  font-weight: 600;
  color: var(--app-text-muted);
}

/* 同步方式：纵向选项卡片 */
.sync-mode-options {
  display: grid;
  gap: var(--app-space-2);
}

.sync-mode-option {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  width: 100%;
  padding: 14px 16px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  text-align: left;
  cursor: pointer;
  transition: background var(--app-motion-fast, 0.16s ease), border-color var(--app-motion-fast, 0.16s ease), box-shadow var(--app-motion-fast, 0.16s ease);
}

.sync-mode-option:hover:not(:disabled) {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

.sync-mode-option:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.sync-mode-option.active {
  border-color: color-mix(in srgb, var(--app-accent) 42%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-accent-soft) 55%, var(--app-surface));
  color: var(--app-text-primary);
}

.sync-mode-option.disabled,
.sync-mode-option:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.sync-mode-option > .status-token,
.sync-mode-option > .sync-mode-radio {
  margin-left: auto;
  flex: none;
}

.sync-mode-option-icon-tile {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
  color: var(--app-text-secondary);
}

.sync-mode-option.active .sync-mode-option-icon-tile {
  background: var(--app-accent-soft);
  color: var(--app-accent);
}

.sync-mode-option-icon {
  width: 18px;
  height: 18px;
}

.sync-mode-option-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
}

.sync-mode-option-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}

.sync-mode-option-copy small {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.sync-mode-option-copy small.is-reason {
  color: var(--app-warning);
}

.sync-mode-radio {
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--app-border-strong);
  border-radius: 50%;
  background: transparent;
}

/* 待选（预览）态：与「使用中」的淡底卡片区分，选中待切换的用描边强调 */
.sync-mode-option.pending {
  border-color: var(--app-accent);
  background: var(--app-surface);
  box-shadow: 0 0 0 1px var(--app-accent);
}

.sync-mode-options:has(.pending) .sync-mode-option.active {
  border-color: var(--app-border-soft);
  background: var(--app-surface);
  box-shadow: none;
}

.sync-mode-option.pending .sync-mode-radio {
  border-color: var(--app-accent);
  background: var(--app-accent);
  box-shadow: inset 0 0 0 3px var(--app-surface);
}

/* 应用栏：选好目标模式、看完配置后在这里确认切换 */
.sync-apply-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  margin-top: var(--app-space-3);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border-soft);
}

.sync-apply-copy {
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  line-height: 1.45;
}

.sync-apply-actions {
  display: flex;
  flex: none;
  gap: var(--app-space-2);
}

@media (max-width: 900px) {
  .sync-apply-bar {
    align-items: stretch;
    flex-direction: column;
  }

  .sync-apply-actions {
    justify-content: flex-end;
  }
}

.status-token {
  margin-left: auto;
  flex: none;
}

.sync-mode-option-icon {
  flex: none;
  width: 16px;
  height: 16px;
}

.sync-mode-option-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
}

.sync-mode-option-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  line-height: 1.35;
}

.sync-mode-option-copy small {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  line-height: 1.45;
}

.status-token {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  min-height: var(--app-control-xs);
  max-width: 100%;
  padding: 0 var(--app-space-2);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-pill);
  background: transparent;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
  white-space: nowrap;
}

.status-token.success {
  color: var(--app-success);
  border-color: color-mix(in srgb, var(--app-success) 16%, var(--app-border-soft));
}

.status-token.warning {
  color: var(--app-warning);
  border-color: color-mix(in srgb, var(--app-warning) 16%, var(--app-border-soft));
}

/* 切换进度 */
.sync-progress-panel {
  display: grid;
  gap: var(--app-space-2);
  margin-top: var(--app-space-3);
  padding: 14px 16px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 76%, var(--app-surface-muted));
}

.sync-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.sync-progress-head span,
.sync-progress-head strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.35;
}

.sync-progress-head strong {
  font-variant-numeric: tabular-nums;
}

.sync-progress-track {
  height: 8px;
  overflow: hidden;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-muted);
}

.sync-progress-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--app-accent);
  transition: width var(--app-motion-base);
}

.sync-progress-panel p {
  margin: 0;
  overflow: hidden;
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 主卡片行节奏 */
.sync-panel-card {
  padding: var(--app-space-2) var(--app-space-4);
}

.sync-panel-card > .settings-row:first-child,
.sync-panel-card > div:first-child > .sync-path-row:first-child {
  border-top: 0;
}

.sync-panel-hint {
  margin: 0 0 var(--app-space-3);
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.4;
}

.settings-row,
.settings-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  min-width: 0;
  padding: 13px 0;
  border-top: 1px solid var(--app-border-soft);
}

.settings-row.is-block {
  display: grid;
  align-items: start;
  justify-content: stretch;
  gap: 10px;
}

.settings-row-copy {
  min-width: 0;
  display: grid;
  gap: var(--app-space-1);
}

.settings-row-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}

.settings-row-copy span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.sync-path-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 13px 0;
  border-top: 1px solid var(--app-border-soft);
}

.sync-path-row span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.sync-path-row strong {
  min-width: 0;
  overflow: hidden;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.switch {
  width: 42px;
  height: 24px;
  padding: 3px;
  border: 0;
  border-radius: var(--app-radius-pill);
  background: rgba(136, 147, 162, 0.45);
  cursor: pointer;
  flex: 0 0 auto;
}

.switch span {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--app-surface);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
  transition: transform var(--app-motion-base);
}

.switch.checked {
  background: var(--app-accent);
}

.switch.checked span {
  transform: translateX(18px);
}

.switch:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.feedback-pill {
  display: inline-flex;
  align-items: center;
  min-height: var(--app-control-sm);
  max-width: 100%;
  padding: 0 10px;
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface-subtle) 78%, var(--app-surface));
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.feedback-pill.success {
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
}

.feedback-pill.error {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

/* 远程同步状态 */
.settings-flat-section {
  display: grid;
}

.section-head {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  margin-bottom: 10px;
}

.section-head.compact {
  margin-bottom: 10px;
}

.section-head.inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.section-head h3 {
  margin: 0;
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}

.section-head p {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.4;
}

.file-status-list {
  display: grid;
  gap: var(--app-space-2);
}

.file-status {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-2) 10px;
  border-radius: var(--app-radius-md);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
}

.file-status span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-status small {
  color: var(--app-text-muted);
}

.file-status.error {
  background: color-mix(in srgb, var(--app-danger-soft) 58%, var(--app-surface));
  color: var(--app-danger);
}

.file-status.warning {
  background: color-mix(in srgb, var(--app-warning-soft) 58%, var(--app-surface));
  color: var(--app-warning);
}

/* 高级操作 */
.sync-advanced .section-head h3 {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.sync-advanced .section-head {
  margin-bottom: var(--app-space-2);
}

.advanced-toggle {
  width: fit-content;
  min-height: var(--app-control-sm);
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  padding: 0 var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;
  transition: background var(--app-motion-fast, 0.16s ease), border-color var(--app-motion-fast, 0.16s ease);
}

.advanced-toggle:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

.advanced-toggle:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.advanced-toggle svg {
  transition: transform var(--app-motion-base);
}

.advanced-toggle svg.open {
  transform: rotate(180deg);
}

.settings-action-list {
  display: grid;
  border-top: 1px solid var(--app-border-soft);
}

.settings-action-row {
  border-top: 0;
}

.settings-action-row + .settings-action-row {
  border-top: 1px solid var(--app-border-soft);
}

.settings-action-row.danger {
  color: var(--app-danger);
}

.sync-restore-row {
  margin-top: 4px;
  border-top: 1px solid var(--app-border-soft);
}

.sync-restore-button {
  min-width: 132px;
  justify-content: center;
  padding-inline: var(--app-space-4);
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

@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }

  .sync-mode-option,
  .sync-progress-track span,
  .switch span,
  .advanced-toggle,
  .advanced-toggle svg {
    transition: none;
  }
}

@media (max-width: 900px) {
  .sync-mode-options {
    grid-template-columns: 1fr;
  }

  .section-head.inline,
  .action-bar,
  .settings-row,
  .settings-action-row {
    align-items: stretch;
    flex-direction: column;
  }

  .sync-path-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }

  .file-status {
    grid-template-columns: auto minmax(0, 1fr);
  }
}
</style>
