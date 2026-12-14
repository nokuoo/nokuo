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

    <section ref="settingsMainRef" class="settings-main">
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

      <div v-else-if="activeTab === 'ai'" class="settings-panel">
        <AiSetting />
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

      <div v-else-if="activeTab === 'sync'" class="settings-panel">
        <SyncSetting />
      </div>
    </section>

  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  KeyRound,
  LockKeyhole,
  PackageSearch,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
} from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import MasterPasswordSetting from './MasterPasswordSetting.vue'
import RecoveryKeySetting from './RecoveryKeySetting.vue'
import AccountSetting from './AccountSetting.vue'
import TeamSharingSetting from './TeamSharingSetting.vue'
import AiSetting from './AiSetting.vue'
import SyncSetting from './SyncSetting.vue'
import TelemetrySetting from './TelemetrySetting.vue'
import UpdateSetting from './UpdateSetting.vue'
import { useThemeStore } from '../../../stores/theme'
import { useVaultStore } from '../../../stores/vault'
import FormField from '@/components/ui/form/FormField.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import { setAppLocale, type AppLocale, supportedLocales } from '@/i18n'
import type { SettingsTabId } from './settings-tabs'

const props = withDefaults(defineProps<{
  initialTab?: SettingsTabId
}>(), {
  initialTab: 'general',
})

const i18n = useI18n()
const { t } = i18n
const router = useRouter()
const themeStore = useThemeStore()
const vaultStore = useVaultStore()


const normalizeTab = (tab: string): SettingsTabId => (tab === 'storage' ? 'sync' : tab) as SettingsTabId
const activeTab = ref<SettingsTabId>(normalizeTab(props.initialTab))
watch(() => props.initialTab, (tab) => {
  if (tab) activeTab.value = normalizeTab(tab)
})
const tabs = computed(() => {
  return [
    {
      id: 'general' as const,
      label: t('settings.general'),
      hint: t('settings.meta.generalHint'),
      icon: Settings,
    },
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
    {
      id: 'ai' as const,
      label: t('settings.ai.title'),
      hint: t('settings.meta.aiHint'),
      icon: Sparkles,
    },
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
const settingsMainRef = ref<HTMLElement | null>(null)

watch(activeTab, () => {
  if (settingsMainRef.value) settingsMainRef.value.scrollTop = 0
})

function handleThemeChange(value: string | number) {
  themeStore.setTheme(String(value) as any)
}

function handleLanguageChange(value: string | number) {
  const nextLocale = String(value) as AppLocale
  setAppLocale(nextLocale)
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
  background: var(--workspace-sidebar);
  overflow-y: auto;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
}
.settings-nav-item {
  width: 100%;
  min-height: 42px;
  flex: none;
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
  background: var(--app-surface);
  color: var(--workspace-accent-ink);
  box-shadow: inset 0 0 0 1px var(--workspace-accent-line);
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
  background: var(--workspace-bg);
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
.security-layout,
.bulk-action-grid {
  display: grid;
  gap: 10px;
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
.feedback-pill.success {
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
}
.empty-action.success {
  justify-content: flex-start;
  background: color-mix(in srgb, var(--app-success-soft) 58%, var(--app-surface));
  color: var(--app-success);
}
.file-status.warning {
  background: color-mix(in srgb, var(--app-warning-soft) 58%, var(--app-surface));
  color: var(--app-warning);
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
.security-layout,
  .bulk-action-grid {
    grid-template-columns: 1fr;
  }
}
</style>
