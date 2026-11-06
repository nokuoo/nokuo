<template>
  <div class="settings-view">
    <aside class="settings-sidebar">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="settings-nav-item"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        <component :is="tab.icon" class="settings-nav-icon" />
        <span class="settings-nav-text">
          <span class="settings-nav-label">{{ tab.label }}</span>
          <span class="settings-nav-hint">{{ tab.hint }}</span>
        </span>
      </button>
    </aside>

    <section class="settings-main">
      <header class="settings-header">
        <div>
          <h2>{{ currentTab.label }}</h2>
        </div>
      </header>

      <div v-if="activeTab === 'general'" class="settings-panel">
        <div class="settings-card">
          <div class="section-head">
            <div>
              <h3>{{ $t('settings.generalSections.appearanceTitle') }}</h3>
            </div>
          </div>

          <div class="form-stack">
            <FormField :label="$t('settings.language.label')" orientation="vertical">
              <AppSelect
                :model-value="currentLocale"
                :options="languageOptions"
                @update:model-value="handleLanguageChange"
              />
            </FormField>

            <FormField :label="$t('settings.theme.label')" orientation="vertical">
              <AppSelect v-model="themeStore.theme" :options="themeOptions" @update:model-value="handleThemeChange" />
            </FormField>

            <FormField :label="$t('settings.codeTheme.label')" orientation="vertical">
              <AppSelect
                :model-value="themeStore.preferredCodeTheme"
                :options="codeThemeOptions"
                @update:model-value="(value) => themeStore.setCodeTheme(String(value) as any)"
              />
            </FormField>
          </div>
        </div>
      </div>
<!--  -->
      <div v-else-if="activeTab === 'account'" class="settings-panel">
        <AccountSetting />
      </div>

      <div v-else-if="activeTab === 'team'" class="settings-panel">
        <TeamSharingSetting />
      </div>

      <div v-else-if="activeTab === 'privacy'" class="settings-panel">
        <TelemetrySetting />
      </div>

      <div v-else-if="activeTab === 'updates'" class="settings-panel">
        <UpdateSetting />
      </div>

      <div v-else-if="activeTab === 'security'" class="settings-panel">
        <div class="summary-strip summary-strip-flat settings-status-strip">
          <span class="status-token" :class="vaultStore.state.isUnlocked ? 'success' : 'warning'">
            <LockKeyhole class="summary-icon" />
            {{ vaultStore.state.isUnlocked ? $t('settings.security.unlocked') : $t('settings.security.locked') }}
          </span>
          <span class="status-token" :class="hasRecoveryKey ? 'success' : 'warning'">
            <KeyRound class="summary-icon" />
            {{ hasRecoveryKey ? $t('settings.securitySummary.recoveryEnabled') : $t('settings.securitySummary.recoveryPending') }}
          </span>
          <span class="status-token info">
            <Shield class="summary-icon" />
            {{ autoLockSummary }}
          </span>
        </div>

        <div class="security-layout">
          <MasterPasswordSetting />
          <RecoveryKeySetting />
        </div>
      </div>

      <div v-else-if="activeTab === 'storage'" class="settings-panel">
        <div class="summary-strip summary-strip-flat settings-status-strip" :aria-label="$t('settings.storageSummary.statusLabel')">
          <span class="status-token" :class="settingsStore.s3Config.enabled ? 'success' : 'warning'">
            <Image class="summary-icon" />
            {{ settingsStore.s3Config.enabled ? $t('settings.storageSummary.configured') : $t('settings.storageSummary.notConfigured') }}
          </span>
          <span class="status-token" :class="hasS3RequiredFields ? 'success' : 'warning'">
            <Cloud class="summary-icon" />
            {{ hasS3RequiredFields ? $t('settings.syncSummary.cloudSyncReady') : $t('settings.syncSummary.cloudSyncPending') }}
          </span>
        </div>

        <div class="settings-card settings-flat-section">
          <div class="section-head inline compact">
            <div>
              <h3>{{ $t('settings.s3.title') }}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-copy">
              <strong>{{ $t('settings.storageSummary.stepEnable') }}</strong>
              <span>{{ $t('settings.storageSummary.enableHelp') }}</span>
            </div>
            <button
              type="button"
              class="switch"
              :class="{ checked: settingsStore.s3Config.enabled }"
              :aria-pressed="settingsStore.s3Config.enabled"
              @click="toggleS3Enabled"
            >
              <span></span>
            </button>
          </div>

          <template v-if="settingsStore.s3Config.enabled">
            <div class="settings-row is-block">
              <div class="settings-row-copy">
                <strong>{{ $t('settings.storageSummary.stepConnection') }}</strong>
                <span>{{ $t('settings.storageSummary.providerPresetHelp') }}</span>
              </div>
              <div class="storage-setup-stack">
                <FormField :label="$t('restoreVault.providerLabel')" orientation="vertical">
                  <div class="provider-select-row">
                    <AppSelect v-model="selectedProvider" :options="providerSelectOptions" />
                    <span
                      class="provider-hint-icon"
                      :data-tooltip="$t(selectedProviderMeta.hintKey)"
                    >
                      <Info :size="14" />
                    </span>
                  </div>
                  <button type="button" class="provider-doc-link" @click="openProviderDocs">
                    <ExternalLink :size="13" />
                    <span>{{ $t('settings.storageSummary.providerDocsLabel') }}</span>
                    <code>{{ selectedProviderMeta.docsUrl }}</code>
                  </button>
                </FormField>

                <div class="form-grid">
                  <FormField :label="$t('settings.s3.accessKey')" required orientation="vertical">
                    <Input v-model="s3Draft.accessKeyId" autocomplete="off" />
                  </FormField>

                  <FormField :label="$t('settings.s3.secretKey')" required orientation="vertical">
                    <Input v-model="s3Draft.secretAccessKey" type="password" :show-password="true" autocomplete="off" />
                  </FormField>
                </div>

                <div v-if="showEndpointInCore || showRegionInCore" class="form-grid">
                  <FormField v-if="showRegionInCore" :label="$t('settings.s3.region')" required orientation="vertical">
                    <AppSelect v-if="regionSelectOptions.length" v-model="s3Draft.region" :options="regionSelectOptions" />
                    <Input v-else v-model="s3Draft.region" placeholder="auto" />
                  </FormField>

                  <FormField v-if="showEndpointInCore" :label="$t('settings.s3.endpoint')" required orientation="vertical">
                    <Input v-model="s3Draft.endpoint" :placeholder="endpointPlaceholder" />
                  </FormField>
                </div>

                <FormField :label="$t('settings.s3.bucket')" required orientation="vertical">
                  <div class="bucket-discovery-row">
                    <AppSelect v-if="bucketSelectOptions.length" v-model="s3Draft.bucket" :options="bucketSelectOptions" />
                    <Input v-else v-model="s3Draft.bucket" autocomplete="off" />
                    <AppButton
                      variant="secondary"
                      size="sm"
                      :disabled="isDiscoveringBuckets || !canDiscoverBuckets"
                      @click="discoverBuckets"
                    >
                      {{ isDiscoveringBuckets ? $t('restoreVault.discoveringBuckets') : $t('restoreVault.discoverBuckets') }}
                    </AppButton>
                  </div>
                  <span v-if="bucketDiscoveryMsg" class="field-hint-text">{{ bucketDiscoveryMsg }}</span>
                </FormField>
              </div>
            </div>

            <div class="settings-row is-block advanced-storage-row">
              <div class="settings-row-copy">
                <strong>{{ $t('settings.storageSummary.advancedTitle') }}</strong>
                <span>{{ $t('settings.storageSummary.advancedHelp') }}</span>
              </div>
              <div class="storage-setup-stack">
                <button type="button" class="advanced-toggle" @click="showS3AdvancedSettings = !showS3AdvancedSettings">
                  <ChevronDown :size="15" :class="{ open: showS3AdvancedSettings }" />
                  {{ showS3AdvancedSettings ? $t('settings.storageSummary.hideAdvanced') : $t('settings.storageSummary.showAdvanced') }}
                </button>

                <div v-if="showS3AdvancedSettings" class="form-grid">
                  <FormField v-if="!showRegionInCore" :label="$t('settings.s3.region')" required orientation="vertical">
                    <AppSelect v-if="regionSelectOptions.length" v-model="s3Draft.region" :options="regionSelectOptions" />
                    <Input v-else v-model="s3Draft.region" placeholder="auto" />
                  </FormField>

                  <FormField v-if="!showEndpointInCore" :label="$t('settings.s3.endpoint')" required orientation="vertical">
                    <Input v-model="s3Draft.endpoint" :placeholder="endpointPlaceholder" />
                  </FormField>

                  <FormField :label="$t('settings.s3.uploadPath')" orientation="vertical">
                    <Input v-model="s3Draft.uploadPath" :placeholder="$t('settings.s3.uploadPathPlaceholder')" />
                  </FormField>

                  <FormField :label="$t('settings.s3.customDomain')" orientation="vertical">
                    <Input v-model="s3Draft.publicUrl" placeholder="https://img.example.com" />
                  </FormField>
                </div>
              </div>
            </div>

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
          </template>
        </div>
      </div>

      <div v-else class="settings-panel">
        <div class="summary-strip summary-strip-flat settings-status-strip">
          <span class="status-token" :class="syncStore.config.enabled ? 'success' : 'warning'">
            <RefreshCw class="summary-icon" />
            {{ syncStore.config.enabled ? $t('settings.syncSummary.localSyncEnabled') : $t('settings.syncSummary.localSyncDisabled') }}
          </span>
          <span class="status-token" :class="cloudSyncStatusClass">
            <Cloud class="summary-icon" />
            {{ cloudSyncStatusLabel }}
          </span>
          <span class="status-token" :class="vaultStore.state.isUnlocked ? 'success' : 'warning'">
            <LockKeyhole class="summary-icon" />
            {{ vaultStore.state.isUnlocked ? $t('settings.syncSummary.vaultUnlocked') : $t('settings.syncSummary.vaultLocked') }}
          </span>
          <AppButton class="sync-help-action" variant="ghost" size="sm" @click="showSyncHelp = true">
            <Info :size="14" />
            {{ $t('settings.syncSummary.helpAction') }}
          </AppButton>
        </div>

        <div class="settings-card settings-flat-section sync-mode-section">
          <div class="section-head inline compact">
            <div>
              <h3>{{ $t('settings.syncSummary.localSyncTitle') }}</h3>
              <p>{{ $t('settings.syncSummary.localSyncDesc') }}</p>
            </div>
            <button type="button" class="switch" :class="{ checked: syncStore.config.enabled }" @click="syncStore.config.enabled = !syncStore.config.enabled">
              <span></span>
            </button>
          </div>

          <div class="sync-path-row">
            <span>{{ $t('settings.syncSummary.vaultPathLabel') }}</span>
            <strong :title="vaultStore.state.vaultRoot || ''">{{ vaultStore.state.vaultRoot || $t('settings.security.notConnected') }}</strong>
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

        <div class="settings-card settings-flat-section sync-mode-section">
          <div class="section-head inline compact">
            <div>
              <h3>{{ $t('settings.syncSummary.cloudSyncTitle') }}</h3>
              <p>{{ $t('settings.syncSummary.cloudSyncDesc') }}</p>
            </div>
            <div class="section-actions">
              <button
                type="button"
                class="switch"
                :class="{ checked: settingsStore.s3Config.syncEnabled }"
                :disabled="!cloudSyncAvailable"
                @click="toggleCloudSync"
              >
                <span></span>
              </button>
            </div>
          </div>

          <div class="settings-row is-block">
            <div class="requirement-row">
              <span class="requirement" :class="{ met: host.runtime.hasNativeHost }">{{ $t('settings.syncSummary.requireDesktop') }}</span>
              <span class="requirement" :class="{ met: settingsStore.s3Config.enabled && hasS3RequiredFields }">{{ $t('settings.syncSummary.requireStorage') }}</span>
              <span class="requirement" :class="{ met: vaultStore.state.isUnlocked }">{{ $t('settings.syncSummary.requireUnlocked') }}</span>
            </div>

            <div v-if="!cloudSyncAvailable" class="empty-action">
              <span>{{ $t('settings.syncSummary.cloudUnavailableHint') }}</span>
              <AppButton variant="secondary" size="sm" @click="activeTab = 'storage'">
                {{ $t('settings.storage') }}
              </AppButton>
            </div>

            <div v-if="settingsStore.s3Config.syncEnabled" class="sync-mode-callout">
              <CheckCircle2 :size="15" />
              <span>{{ $t('settings.syncSummary.cloudQueueHelp') }}</span>
            </div>
          </div>

          <div v-if="settingsStore.s3Config.syncEnabled" class="settings-action-list">
            <div class="settings-action-row">
              <div class="settings-row-copy">
                <strong>{{ $t('settings.syncSummary.uploadActionTitle') }}</strong>
                <span>{{ $t('settings.syncSummary.uploadActionDesc') }}</span>
              </div>
              <AppButton variant="secondary" :disabled="isAnySyncOperationActive || !canRunCloudSyncActions" @click="handleFullUpload">
                <Upload :size="15" />
                {{ $t('settings.s3.uploadAll') }}
              </AppButton>
            </div>

            <div class="settings-action-row danger">
              <div class="settings-row-copy">
                <strong>{{ $t('settings.syncSummary.downloadActionTitle') }}</strong>
                <span>{{ $t('settings.syncSummary.downloadActionDesc') }}</span>
              </div>
              <AppButton variant="danger" :disabled="isAnySyncOperationActive || !canRunCloudSyncActions" @click="handleFullDownload">
                <Download :size="15" />
                {{ $t('settings.s3.downloadAll') }}
              </AppButton>
            </div>
          </div>

          <div v-if="syncOperation.kind" class="sync-progress-panel">
            <div class="sync-progress-head">
              <span>{{ syncOperation.label }}</span>
              <strong>{{ syncProgressPercent }}%</strong>
            </div>
            <div class="sync-progress-track">
              <span :style="{ width: `${syncProgressPercent}%` }"></span>
            </div>
            <p>{{ syncOperation.path }}</p>
          </div>

          <span v-if="syncStatus" class="feedback-pill" :class="syncStatus.success ? 'success' : 'error'">
            {{ syncStatus.message }}
          </span>

          <div class="settings-action-row sync-restore-row">
            <div class="settings-row-copy">
              <strong>{{ $t('settings.syncSummary.restoreCloudTitle') }}</strong>
              <span>{{ $t('settings.syncSummary.restoreCloudDesc') }}</span>
            </div>
            <AppButton class="sync-restore-button" variant="primary" :disabled="isAnySyncOperationActive" @click="openRestoreVault">
              <CloudDownload :size="15" />
              {{ $t('settings.syncSummary.restoreCloudAction') }}
            </AppButton>
          </div>

          <div v-if="settingsStore.s3Config.syncEnabled" class="settings-row is-block">
            <div class="settings-row-copy">
              <strong>{{ $t('settings.syncSummary.remoteSyncStatusTitle') }}</strong>
            </div>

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
                <AppButton variant="secondary" size="sm" @click="resolveConflictToEditor(c.docId)">
                  {{ $t('settings.syncSummary.openInEditor') }}
                </AppButton>
              </div>
            </div>

            <div v-if="remoteConflictEntries.length === 0 && remoteSyncingFiles.length === 0 && remoteErrorFiles.length === 0" class="empty-action success">
              <CheckCircle2 :size="15" />
              <span>{{ $t('settings.syncSummary.allSynced') }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <HelpDialog
      v-model="showSyncHelp"
      :title="$t('settings.syncSummary.helpTitle')"
      :description="$t('settings.syncSummary.helpDescription')"
      :hint="$t('settings.syncSummary.helpHint')"
      :items="syncHelpItems"
      :confirm-label="$t('common.close')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudDownload,
  Download,
  ExternalLink,
  Image,
  Info,
  KeyRound,
  LockKeyhole,
  PackageSearch,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Upload,
} from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import HelpDialog from '@/components/common/HelpDialog.vue'
import MasterPasswordSetting from './MasterPasswordSetting.vue'
import RecoveryKeySetting from './RecoveryKeySetting.vue'
import TelemetrySetting from './TelemetrySetting.vue'
import UpdateSetting from './UpdateSetting.vue'
import { host } from '@/platform/host'
import { useThemeStore } from '../../../stores/theme'
import { useSettingsStore } from '../../../stores/settings'
import { useSyncStore } from '../../../stores/sync'
import { useTelemetryStore } from '../../../stores/telemetry'
import { useFilesStore } from '../../../stores/files'
import { useVaultStore } from '../../../stores/vault'
import { useDevWorkspaceStore } from '../../../stores/devWorkspace'
import { useS3ProviderConfig } from '@/hooks/use-s3-provider-config'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { criticalOperationService } from '@/services/critical-operation-service'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import { setAppLocale, type AppLocale, supportedLocales } from '@/i18n'

const i18n = useI18n()
const { t } = i18n
const router = useRouter()
const themeStore = useThemeStore()
const settingsStore = useSettingsStore()
const syncStore = useSyncStore()
const telemetryStore = useTelemetryStore()
const vaultStore = useVaultStore()
const filesStore = useFilesStore()
const devWorkspaceStore = useDevWorkspaceStore()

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
  buildErrorText,
} = useS3ProviderConfig({ resetOnProviderChange: false })

// Sync draft changes back to the settings store for auto-persist
watch(s3Draft, (draft) => {
  Object.assign(settingsStore.s3Config, {
    endpoint: draft.endpoint,
    region: draft.region,
    accessKeyId: draft.accessKeyId,
    secretAccessKey: draft.secretAccessKey,
    bucket: draft.bucket,
    uploadPath: draft.uploadPath,
    publicUrl: draft.publicUrl,
  })
}, { deep: true })

const activeTab = ref<'general' | 'account' | 'team' | 'privacy' | 'updates' | 'security' | 'storage' | 'sync'>('general')
const isTesting = ref(false)
const testResult = ref<{ success: boolean; message: string } | null>(null)
const isSyncing = ref(false)
const syncStatus = ref<{ success: boolean; message: string } | null>(null)
const isRefreshingLocal = ref(false)
const localRefreshStatus = ref<{ success: boolean; message: string } | null>(null)
const showSyncHelp = ref(false)
const showS3AdvancedSettings = ref(false)
const syncOperation = ref({
  kind: null as null | 'upload' | 'download',
  label: '',
  path: '',
  current: 0,
  total: 0,
})

const tabs = computed(() => {
  return [
    {
      id: 'general' as const,
      label: t('settings.general'),
      hint: t('settings.meta.generalHint'),
      icon: Settings,
    },
    /*
    {
      id: 'account' as const,
      label: t('settings.account.title'),
      hint: t('settings.meta.accountHint'),
      icon: UserRound,
    },
    {
      id: 'team' as const,
      label: t('settings.team.title'),
      hint: t('settings.meta.teamHint'),
      icon: UsersRound,
    },
    */
    {
      id: 'privacy' as const,
      label: t('settings.privacy.title'),
      hint: t('settings.meta.privacyHint'),
      icon: ShieldCheck,
    },
    {
      id: 'updates' as const,
      label: t('settings.update.title'),
      hint: t('settings.meta.updateHint'),
      icon: PackageSearch,
    },
    {
      id: 'security' as const,
      label: t('settings.security.title'),
      hint: t('settings.meta.securityHint'),
      icon: Shield,
    },
    {
      id: 'storage' as const,
      label: t('settings.storage'),
      hint: t('settings.meta.storageHint'),
      icon: Image,
    },
    {
      id: 'sync' as const,
      label: t('settings.sync.title'),
      hint: t('settings.meta.syncHint'),
      icon: RefreshCw,
    },
  ]
})

const currentTab = computed(() => tabs.value.find(tab => tab.id === activeTab.value) ?? tabs.value[0])
const currentLocale = computed(() => i18n.locale.value)
const hasRecoveryKey = computed(() => Boolean(vaultStore.state.vaultConfig?.keys))
const autoLockSummary = computed(() => {
  const seconds = vaultStore.state.autoLockDuration
  if (!seconds) {
    return t('settings.securitySummary.autoLockNever')
  }
  if (seconds < 60) {
    return t('settings.securitySummary.autoLockSeconds', { n: seconds })
  }
  if (seconds < 3600) {
    return t('settings.securitySummary.autoLockMinutes', { n: Math.round(seconds / 60) })
  }
  return t('settings.securitySummary.autoLockHours', { n: Math.round(seconds / 3600) })
})
const themeOptions = computed<AppSelectOption[]>(() => {
  return [
    { label: t('settings.theme.light'), value: 'light' },
    { label: t('settings.theme.dark'), value: 'dark' },
  ]
})
const languageOptions = computed<AppSelectOption[]>(() => {
  return supportedLocales.map((entry) => ({
    label: t(`settings.language.options.${entry.value}`),
    value: entry.value,
  }))
})
const codeThemeOptions = computed<AppSelectOption[]>(() => {
  return themeStore.allCodeThemes.map((theme) => ({ label: theme.name, value: theme.id }))
})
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
const cloudSyncReady = computed(() => cloudSyncAvailable.value && settingsStore.s3Config.syncEnabled && vaultStore.state.isUnlocked)
const cloudSyncStatusLabel = computed(() => {
  if (!cloudSyncAvailable.value) return t('settings.syncSummary.cloudSyncNotConfigured')
  if (!settingsStore.s3Config.syncEnabled) return t('settings.syncSummary.cloudSyncAvailable')
  if (!vaultStore.state.isUnlocked) return t('settings.syncSummary.cloudSyncLocked')
  return t('settings.syncSummary.cloudSyncEnabled')
})
const cloudSyncStatusClass = computed(() => {
  if (cloudSyncReady.value) return 'success'
  if (cloudSyncAvailable.value) return 'info'
  return 'warning'
})
const isAnySyncOperationActive = computed(() => isSyncing.value || isRefreshingLocal.value || syncStore.isSyncing || criticalOperationService.isActive.value)
const canRunCloudSyncActions = computed(() => cloudSyncReady.value && !isAnySyncOperationActive.value)
const syncHelpItems = computed(() => [
  t('settings.syncSummary.helpLocalMode'),
  t('settings.syncSummary.helpAutoRefresh'),
  t('settings.syncSummary.helpCloudMode'),
  t('settings.syncSummary.helpUpload'),
  t('settings.syncSummary.helpDownload'),
  t('settings.syncSummary.helpConflict'),
])
const syncProgressPercent = computed(() => {
  if (!syncOperation.value.kind) return 0
  if (syncOperation.value.total <= 0) return 5
  return Math.min(100, Math.max(5, Math.round((syncOperation.value.current / syncOperation.value.total) * 100)))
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

function handleThemeChange(value: string | number) {
  themeStore.setTheme(String(value) as any)
}

function handleLanguageChange(value: string | number) {
  const nextLocale = String(value) as AppLocale
  setAppLocale(nextLocale)
}

function toggleS3Enabled() {
  testResult.value = null
  settingsStore.s3Config.enabled = !settingsStore.s3Config.enabled
}

function openRestoreVault() {
  router.push('/restore-vault')
}

function openProviderDocs() {
  void host.window.openUrl(selectedProviderMeta.value.docsUrl)
}

function resolveConflictToEditor(docId: string) {
  const file = filesStore.getNodeById(docId)
  if (file) {
    filesStore.setCurrentFile(file)
  }
}

async function toggleCloudSync() {
  if (!cloudSyncAvailable.value) return
  const nextEnabled = !settingsStore.s3Config.syncEnabled
  const confirmed = await confirmDialogService.confirm({
    title: nextEnabled ? t('settings.syncSummary.enableCloudConfirmTitle') : t('settings.syncSummary.disableCloudConfirmTitle'),
    message: nextEnabled ? t('settings.syncSummary.enableCloudConfirm') : t('settings.syncSummary.disableCloudConfirm'),
    confirmLabel: nextEnabled ? t('settings.syncSummary.enableCloudAction') : t('settings.syncSummary.disableCloudAction'),
    cancelLabel: t('common.cancel'),
    tone: nextEnabled ? 'default' : 'danger',
  })
  if (!confirmed) return
  settingsStore.s3Config.syncEnabled = !settingsStore.s3Config.syncEnabled
}

async function testConnection() {
  if (!validateConfig({ requireBucket: true })) return

  isTesting.value = true
  testResult.value = null

  try {
    const success = await settingsStore.testS3Connection()
    testResult.value = success
      ? { success: true, message: t('settings.s3.successBucket', { bucket: s3Draft.bucket }) }
      : { success: false, message: t('settings.s3.fail') + t('settings.s3.checkConsole') }
  } catch (e: any) {
    testResult.value = { success: false, message: buildErrorText(e) }
    telemetryStore.capture('storage_connection_test_failed', 'diagnostic', {
      provider: selectedProvider.value,
      message: e?.message || 'Unknown error',
    })
  } finally {
    isTesting.value = false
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
    await filesStore.refreshFiles()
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
    await filesStore.refreshFiles()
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
    await filesStore.refreshFiles()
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
.settings-view {
  display: flex;
  height: 100%;
  min-height: 0;
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.settings-sidebar {
  width: 208px;
  padding: var(--app-space-3) 10px;
  border-right: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
}

.settings-nav-item {
  width: 100%;
  min-height: 42px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: var(--app-space-2) 10px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  text-align: left;
}

.settings-nav-item:hover {
  background: var(--app-surface-subtle);
  color: var(--app-text-primary);
}

.settings-nav-item.active {
  background: var(--app-surface-selected);
  color: var(--app-text-primary);
}

.settings-nav-icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
}

.settings-nav-text {
  display: grid;
  gap: var(--app-space-05);
  min-width: 0;
}

.settings-nav-label {
  font-size: var(--app-font-base);
  font-weight: 700;
}

.settings-nav-hint {
  font-size: var(--app-font-xs);
  line-height: 1.25;
  color: var(--app-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settings-main {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 18px 22px var(--app-space-5);
  background: var(--app-surface);
}

.settings-header {
  max-width: 900px;
  margin-bottom: 14px;
}

.settings-header h2 {
  margin: 0 0 4px;
  font-size: var(--app-font-xl);
  line-height: 1.25;
}

.settings-panel {
  max-width: 900px;
  display: grid;
  gap: 10px;
}

.settings-card,
.summary-strip {
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  box-shadow: none;
}

.settings-card {
  padding: var(--app-space-3) 14px;
}

.settings-flat-section {
  display: grid;
  gap: 0;
}

.settings-section-card {
  background: color-mix(in srgb, var(--app-surface) 92%, var(--app-surface-muted));
}

.sync-mode-section {
  gap: 0;
}

.sync-path-row {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 10px 0;
  border-top: 1px solid var(--app-border-soft);
}

.sync-path-row span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.sync-path-row strong {
  min-width: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.security-layout,
.bulk-action-grid {
  display: grid;
  gap: 10px;
}

.security-settings-card {
  background: color-mix(in srgb, var(--app-surface) 94%, var(--app-surface-muted));
}

.bulk-action-card strong,
.sync-progress-head span,
.sync-progress-head strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.35;
}

.bulk-action-card span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.4;
}

.clarity-card {
  display: grid;
  gap: var(--app-space-3);
  padding: 14px var(--app-space-4);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.clarity-card.subtle {
  background: var(--app-surface-subtle);
}

.clarity-list {
  display: grid;
  gap: 10px;
}

.clarity-item {
  display: grid;
  gap: 3px;
}

.clarity-item strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.35;
}

.clarity-item span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.summary-strip {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-2) 10px;
}

.summary-strip-flat {
  background: color-mix(in srgb, var(--app-surface) 78%, var(--app-surface-muted));
}

.settings-status-strip {
  flex-wrap: wrap;
}

.sync-help-action {
  margin-left: auto;
  gap: 6px;
  border: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 78%, var(--app-surface-muted));
  color: var(--app-text-primary);
  font-weight: 700;
}

.sync-help-action:hover {
  border-color: color-mix(in srgb, var(--app-info) 38%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-info-soft) 42%, var(--app-surface));
  color: var(--app-info);
}

.summary-icon {
  width: 15px;
  height: 15px;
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

.section-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.section-head h3 {
  margin: 0;
  font-size: var(--app-font-base);
  line-height: 1.35;
  font-weight: 650;
}

.section-head p {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.4;
}

.form-stack {
  display: grid;
  gap: var(--app-space-3);
}

.workflow-stack {
  display: grid;
  gap: 0;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  overflow: hidden;
}

.workflow-row {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--app-space-3);
  padding: 11px var(--app-space-3);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.workflow-row + .workflow-row {
  border-top: 1px solid var(--app-border-soft);
}

.workflow-row.is-block {
  align-items: start;
  grid-template-columns: 28px minmax(0, 1fr);
}

.workflow-index {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface-subtle) 72%, var(--app-surface));
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 700;
}

.workflow-copy {
  min-width: 0;
  display: grid;
  gap: 10px;
}

.workflow-copy > strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  line-height: 1.35;
}

.workflow-copy > span {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--app-space-3);
}

.storage-setup-stack {
  display: grid;
  gap: var(--app-space-3);
}

.advanced-storage-row {
  padding-top: var(--app-space-3);
}

.advanced-toggle {
  width: fit-content;
  min-height: var(--app-control-sm);
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  padding: 0 var(--app-space-3);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;
}

.advanced-toggle:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

.advanced-toggle svg {
  transition: transform var(--app-motion-base);
}

.advanced-toggle svg.open {
  transform: rotate(180deg);
}

.bucket-discovery-row {
  display: flex;
  align-items: stretch;
  gap: var(--app-space-2);
}

.bucket-discovery-row > :first-child {
  flex: 1;
  min-width: 0;
}

.field-hint-text {
  display: block;
  margin-top: 4px;
  font-size: var(--app-font-xs);
  line-height: 1.4;
  color: var(--app-text-muted);
}

.provider-select-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-15);
}

.provider-select-row > :first-child {
  flex: 1;
  min-width: 0;
}

.provider-doc-link {
  width: 100%;
  min-height: 28px;
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  margin-top: 6px;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  padding: 0;
  font-size: var(--app-font-xs);
  line-height: 1.4;
  cursor: pointer;
  text-align: left;
}

.provider-doc-link:hover {
  color: var(--app-text-secondary);
}

.provider-doc-link > svg,
.provider-doc-link > span {
  flex-shrink: 0;
}

.provider-doc-link > span {
  font-weight: 650;
}

.provider-doc-link > code {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: inherit;
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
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
  border-radius: var(--app-radius-sm);
  font-size: var(--app-font-sm);
  font-weight: 500;
  line-height: 1.4;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--app-motion-fast);
}

.provider-hint-icon:hover::after {
  opacity: 1;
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

.sync-restore-row {
  margin-top: 4px;
  border-top: 1px solid var(--app-border-soft);
}

.sync-restore-button {
  min-width: 132px;
  justify-content: center;
  padding-inline: var(--app-space-4);
}

.settings-row,
.settings-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  min-width: 0;
  padding: 11px 0;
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

.switch {
  width: 42px;
  height: 24px;
  border: 0;
  border-radius: var(--app-radius-pill);
  background: rgba(136, 147, 162, 0.45);
  cursor: pointer;
  padding: 3px;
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

.switch-list {
  display: grid;
  border-top: 1px solid var(--app-border-soft);
  border-bottom: 1px solid var(--app-border-soft);
}

.switch-row {
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: var(--app-space-2) 0;
  font-size: var(--app-font-base);
  font-weight: 600;
}

.switch-row + .switch-row {
  border-top: 1px solid var(--app-border-soft);
}

.action-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 2px;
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

.requirement-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  margin-bottom: 12px;
}

.requirement {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 0 9px;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.requirement.met {
  color: var(--app-success);
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
}

.empty-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 10px var(--app-space-3);
  border-radius: var(--app-radius-md);
  border: 1px solid color-mix(in srgb, var(--app-warning) 18%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-warning-soft) 72%, var(--app-surface));
  color: var(--app-warning);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.empty-action.success {
  justify-content: flex-start;
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
}

.sync-cloud-card {
  display: grid;
  gap: 14px;
}

.sync-mode-callout {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-2);
  width: fit-content;
  padding: var(--app-space-2) 10px;
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.bulk-action-grid {
  width: 100%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--app-space-3);
}

.bulk-action-card {
  min-width: 0;
  display: grid;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 76%, var(--app-surface-muted));
}

.bulk-action-card.danger {
  border-color: color-mix(in srgb, var(--app-danger) 20%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-danger-soft) 58%, var(--app-surface));
}

.bulk-action-card > div {
  min-width: 0;
  display: grid;
  gap: var(--app-space-1);
}

.bulk-action-card :deep(.app-button) {
  justify-self: start;
}

.sync-progress-panel {
  display: grid;
  gap: var(--app-space-2);
  padding: 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 76%, var(--app-surface-muted));
}

.section-list {
  gap: 0;
}

.section-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding: 10px 0;
}

.section-row + .section-row {
  border-top: 1px solid var(--app-border-soft);
}

.section-row > div {
  min-width: 0;
  display: grid;
  gap: var(--app-space-1);
}

.sync-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.sync-progress-track {
  height: 8px;
  overflow: hidden;
  border-radius: var(--app-radius-pill);
  background: rgba(136, 147, 162, 0.18);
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
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

@media (max-width: 900px) {
  .settings-view {
    flex-direction: column;
  }

  .settings-sidebar {
    width: 100%;
    flex-direction: row;
    overflow-x: auto;
    border-right: 0;
    border-bottom: 1px solid var(--app-border-soft);
  }

  .settings-nav-item {
    min-width: 150px;
  }

  .settings-main {
    padding: 18px;
  }

  .summary-strip,
  .section-head.inline,
  .action-bar,
  .empty-action,
  .settings-row,
  .settings-action-row {
    align-items: stretch;
    flex-direction: column;
  }

  .sync-path-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }

  .sync-help-action {
    margin-left: 0;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .bucket-discovery-row {
    flex-direction: column;
  }

  .security-layout,
  .bulk-action-grid {
    grid-template-columns: 1fr;
  }

  .section-row {
    flex-direction: column;
    align-items: stretch;
  }

  .file-status {
    grid-template-columns: auto minmax(0, 1fr);
  }

}
</style>
