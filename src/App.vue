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
    <CriticalOperationOverlay />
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
import CriticalOperationOverlay from '@/components/ui/CriticalOperationOverlay.vue'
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
const showDesktopWindowFrame = windowFrameController.isFrameVisible
const desktopPlatform = useDesktopPlatform()
const showDesktopWindowMenuBar = computed(() => host.runtime.hasNativeHost)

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

useEventListener('nokuo-lock-vault', () => {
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

</style>
