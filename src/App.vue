<template>
  <div
    id="app"
    :class="{
      'app-window-shell': showDesktopWindowMenuBar,
      'app-window-frame': showDesktopWindowFrame,
      [`app-platform-${desktopPlatform}`]: showDesktopWindowMenuBar,
    }"
  >
    <div class="app-window-surface">
      <AppTitlebar v-if="showDesktopWindowMenuBar" />
      <div class="app-router-content">
        <router-view />
      </div>
    </div>
    <div v-if="criticalOperationActive" class="critical-operation-overlay" role="alert" aria-live="assertive">
      <div class="critical-operation-card">
        <div class="critical-operation-status" aria-hidden="true">
          <div class="critical-operation-spinner"></div>
        </div>
        <div class="critical-operation-content">
          <strong class="critical-operation-title">
            {{ activeCriticalOperation?.reason || criticalOperationTitle }}
          </strong>
          <p class="critical-operation-description">{{ criticalOperationDescription }}</p>
          <div class="critical-operation-progress">
            <div class="critical-operation-progress-head">
              <span class="critical-operation-detail">
                {{ activeCriticalOperation?.progress?.detail || $t('syncProtection.preparing') }}
              </span>
              <strong>{{ criticalOperationPercent }}%</strong>
            </div>
            <div class="critical-operation-progress-track">
              <span :style="{ width: `${criticalOperationPercent}%` }"></span>
            </div>
            <small v-if="criticalOperationCountText" class="critical-operation-count">
              {{ criticalOperationCountText }}
            </small>
          </div>
        </div>
      </div>
    </div>
    <AppNotifications />
    <AppConfirmDialog />
    <AccountAuthDialog
      :visible="accountUiStore.authDialogVisible"
      :mode="accountUiStore.authDialogMode"
      @close="accountUiStore.closeAuthDialog()"
      @update:mode="accountUiStore.authDialogMode = $event"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppTitlebar from '@/components/layout/window-titlebar/AppTitlebar.vue'
import AppNotifications from '@/components/ui/AppNotifications.vue'
import AppConfirmDialog from '@/components/ui/AppConfirmDialog.vue'
import AccountAuthDialog from '@/components/features/account/AccountAuthDialog.vue'
import { useVaultStore } from './stores/vault'
import { useDevWorkspaceStore } from './stores/devWorkspace'
import { useSyncStore } from './stores/sync'
import { useTelemetryStore } from './stores/telemetry'
import { useAccountUiStore } from './stores/account-ui'
import { useThemeStore } from './stores/theme'
import { host } from './platform/host'
import { useEventListener } from './hooks/use-event-listener'
import { createIdleLockService } from './services/idle-lock-service'
import { criticalOperationService } from './services/critical-operation-service'
import { createLogger } from './services/logger-service'
import { notificationService } from './services/notification-service'
import { createWindowFrameController } from './services/window-frame-service'
import { useDesktopPlatform } from '@/components/layout/window-titlebar/useDesktopPlatform'

const router = useRouter()
const { t } = useI18n()
const vaultStore = useVaultStore()
const devWorkspaceStore = useDevWorkspaceStore()
const syncStore = useSyncStore()
const telemetryStore = useTelemetryStore()
const accountUiStore = useAccountUiStore()
const logger = createLogger('App')
const windowFrameController = createWindowFrameController()
const criticalOperationActive = criticalOperationService.isActive
const activeCriticalOperation = criticalOperationService.activeOperation
const showDesktopWindowFrame = windowFrameController.isFrameVisible
const desktopPlatform = useDesktopPlatform()
const showDesktopWindowMenuBar = computed(() => host.runtime.hasNativeHost)
const criticalOperationPercent = computed(() => {
  const progress = activeCriticalOperation.value?.progress
  if (!progress) return 5
  if (progress.total && progress.total > 0 && typeof progress.current === 'number') {
    return Math.min(100, Math.max(5, Math.round((progress.current / progress.total) * 100)))
  }
  if (typeof progress.percent === 'number' && Number.isFinite(progress.percent)) {
    return Math.min(100, Math.max(5, Math.round(progress.percent)))
  }
  return 5
})
const criticalOperationTitle = computed(() => (
  activeCriticalOperation.value?.kind === 'update'
    ? t('updateProtection.title')
    : t('syncProtection.title')
))
const criticalOperationDescription = computed(() => (
  activeCriticalOperation.value?.kind === 'update'
    ? t('updateProtection.description')
    : t('syncProtection.description')
))
const criticalOperationCountText = computed(() => {
  const progress = activeCriticalOperation.value?.progress
  if (!progress?.total || typeof progress.current !== 'number') return ''
  return t('syncProtection.progressCount', {
    current: Math.min(progress.current, progress.total),
    total: progress.total,
  })
})

// Init theme
useThemeStore()

const idleLockService = createIdleLockService()

function resetIdleTimer() {
  idleLockService.reset({
    autoLockDuration: vaultStore.state.autoLockDuration,
    isUnlocked: vaultStore.state.isUnlocked,
    onLock: () => {
      if (vaultStore.state.isUnlocked) {
        logger.info('Auto-locking due to inactivity')
        vaultStore.lock()
        router.push('/unlock-vault')
      }
    },
  })
}

function handleUserActivity() {
  // Simple debounce/throttle could be added if performance is an issue, 
  // but clearing/setting timeout is cheap enough for now.
  resetIdleTimer()
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!criticalOperationActive.value) return

  const message = t('syncProtection.beforeUnload')
  event.preventDefault()
  event.returnValue = message
  return message
}

function blockCriticalInteraction(event: Event) {
  if (!criticalOperationActive.value) return

  const target = event.target as HTMLElement | null
  if (target?.closest?.('.critical-operation-overlay')) return

  event.preventDefault()
  event.stopPropagation()
}

async function handleLockVaultRequest() {
  if (!vaultStore.state.vaultRoot) {
    await router.push('/unlock-vault')
    return
  }

  if (vaultStore.state.isUnlocked) {
    vaultStore.lock()
  }

  await router.push('/unlock-vault')
}

async function handleSwitchVaultRequest() {
  const currentRoot = vaultStore.state.vaultRoot
  if (currentRoot && typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem('nokuo_return_vault_root', currentRoot)
  }

  await vaultStore.setVaultRoot(null)
  await router.push({ path: '/welcome', query: { from: 'unlock' } })
}

// Global activity listeners
const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart']
events.forEach(event => {
  useEventListener(event, handleUserActivity, undefined, true)
})

useEventListener('beforeunload', handleBeforeUnload)
;['keydown', 'beforeinput', 'drop', 'dragstart', 'paste'].forEach(event => {
  useEventListener(event, blockCriticalInteraction, undefined, { capture: true })
})

host.events.onCriticalOperationBlocked((_event, data) => {
  notificationService.warning(t('syncProtection.blocked', {
    reason: data.reason || t('syncProtection.title'),
  }))
})

host.events.onLockVault(() => {
  void handleLockVaultRequest()
})

host.events.onSwitchVault(() => {
  void handleSwitchVaultRequest()
})

// Initial start
resetIdleTimer()

onMounted(() => {
  void windowFrameController.start()
})

// Watch for state changes to update timer logic
watch(() => vaultStore.state.isUnlocked, (unlocked) => {
  if (unlocked) {
    resetIdleTimer()
    if (host.runtime.hasNativeHost) {
      devWorkspaceStore.init().catch((error) => {
        logger.warn('Failed to initialize dev workspace context:', error)
      })
    }
  } else {
    idleLockService.clear()
  }
})

watch(() => vaultStore.state.autoLockDuration, () => {
  resetIdleTimer()
})

onUnmounted(() => {
  void windowFrameController.stop()
  idleLockService.clear()
  syncStore.dispose()
  telemetryStore.dispose()
  host.events.offCriticalOperationBlocked()
  host.events.offLockVault()
  host.events.offSwitchVault()
})
</script>

<style>
#app {
  width: 100%;
  height: 100vh;
  overflow: hidden;
  position: relative;
  display: flex;
  flex-direction: column;
  --app-window-titlebar-height: 40px;
}

.app-window-surface {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.app-router-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

#app.app-window-shell .editor-page,
#app.app-window-shell .welcome-page,
#app.app-window-shell .create-vault-container,
#app.app-window-shell .restore-container,
#app.app-window-shell .unlock-vault-page,
#app.app-window-shell .unlock-page,
#app.app-window-shell .workspace-page {
  height: 100%;
}

#app.app-window-shell .account-page {
  min-height: 100%;
}

#app.app-window-frame::after {
  display: none;
}

#app.app-window-shell.app-platform-gnome {
  padding: 10px;
  background: transparent;
}

#app.app-window-shell.app-platform-gnome .app-window-surface {
  overflow: hidden;
  border-radius: var(--app-radius-xl);
  border: 1px solid color-mix(in srgb, var(--app-border) 92%, white 8%);
  background: var(--app-bg);
  box-shadow:
    0 18px 48px rgba(15, 23, 42, 0.28),
    0 4px 14px rgba(15, 23, 42, 0.18);
}

#app.app-window-frame.app-platform-gnome::after {
  display: none;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  background: var(--app-bg);
  color: var(--app-text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei',
    'Hiragino Sans GB', 'Noto Sans CJK SC', 'Noto Sans SC', 'Source Han Sans SC',
    'Source Han Sans CN', 'WenQuanYi Micro Hei', sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

.critical-operation-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: var(--app-space-6, 32px);
  background: var(--app-overlay, rgba(13, 24, 33, 0.46));
  backdrop-filter: blur(6px);
  pointer-events: auto;
}

.critical-operation-card {
  width: min(620px, 100%);
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: var(--app-space-5, 24px);
  align-items: start;
  padding: 28px 30px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  background: var(--app-surface-elevated, rgba(251, 252, 250, 0.96));
  color: var(--app-text-primary, #16222e);
  box-shadow: var(--app-shadow-modal, 0 24px 60px rgba(13, 24, 33, 0.28));
}

.critical-operation-status {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border-radius: var(--app-radius-lg);
  background: var(--app-accent-soft, #deefe9);
}

.critical-operation-content {
  min-width: 0;
}

.critical-operation-title {
  display: block;
  margin-bottom: var(--app-space-2, 8px);
  font-size: var(--app-font-2xl);
  line-height: 1.35;
  font-weight: 700;
  letter-spacing: 0;
}

.critical-operation-description {
  margin: 0;
  max-width: 520px;
  font-size: var(--app-font-md);
  line-height: 1.7;
  color: var(--app-text-secondary, #4f5f6d);
}

.critical-operation-progress {
  display: grid;
  gap: 9px;
  margin-top: var(--app-space-5, 24px);
}

.critical-operation-progress-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--app-space-4, 16px);
  align-items: baseline;
  font-size: var(--app-font-base);
  line-height: 1.35;
  color: var(--app-text-secondary, #4f5f6d);
}

.critical-operation-detail {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.critical-operation-progress-head strong {
  min-width: 42px;
  margin: 0;
  text-align: right;
  font-size: var(--app-font-xl);
  line-height: 1;
  font-weight: 700;
  color: var(--app-text-primary, #16222e);
  font-variant-numeric: tabular-nums;
}

.critical-operation-progress-track {
  height: 7px;
  overflow: hidden;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-muted, rgba(31, 111, 97, 0.15));
}

.critical-operation-progress-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--app-accent, #1f6f61);
  transition: width var(--app-motion-base, 0.2s ease);
}

.critical-operation-count {
  font-size: var(--app-font-sm);
  line-height: 1.4;
  color: var(--app-text-muted, #7e8c99);
  font-variant-numeric: tabular-nums;
}

.critical-operation-spinner {
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  border: 3px solid rgba(31, 111, 97, 0.16);
  border-top-color: var(--app-accent, #1f6f61);
  border-radius: var(--app-radius-pill);
  animation: critical-operation-spin 0.8s linear infinite;
}

@media (max-width: 640px) {
  .critical-operation-overlay {
    padding: 18px;
    align-items: end;
  }

  .critical-operation-card {
    grid-template-columns: 40px minmax(0, 1fr);
    gap: var(--app-space-3, 12px);
    padding: 22px;
  }

  .critical-operation-status {
    width: 40px;
    height: 40px;
  }

  .critical-operation-spinner {
    width: 24px;
    height: 24px;
  }

  .critical-operation-title {
    font-size: var(--app-font-xl);
  }

  .critical-operation-description {
    font-size: var(--app-font-base);
    line-height: 1.55;
  }

  .critical-operation-progress {
    margin-top: 20px;
  }

  .critical-operation-progress-head {
    gap: var(--app-space-3, 12px);
    font-size: var(--app-font-sm);
  }

  .critical-operation-progress-head strong {
    min-width: 36px;
    font-size: var(--app-font-lg);
  }
}

@keyframes critical-operation-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
