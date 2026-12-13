<template>
  <header class="app-titlebar" :class="`platform-${platform}`">
    <div v-if="platform === 'macos'" class="app-titlebar-controls macos-controls" data-window-drag-ignore="true">
      <AppWindowControls platform="macos" />
    </div>

    <template v-if="!isVaultLocked">
      <AppTitlebarTools />
      <AppTitlebarMenus v-if="platform === 'windows'" :is-locked="false" />
    </template>

    <div
      class="app-titlebar-drag-region"
      data-testid="titlebar-drag-region"
      @mousedown="handleDragRegionMouseDown"
    >
      <AppTitlebarContext v-if="!isVaultLocked" />
    </div>

    <div
      v-if="!isVaultLocked"
      class="app-titlebar-actions"
      data-window-drag-ignore="true"
      @mousedown.stop
    >
      <button
        type="button"
        class="titlebar-sync-button"
        :class="`tone-${syncStatus.tone}`"
        :title="`${t('devWorkspace.dashboard.stats.sync')} · ${syncStatus.label} (${t('titlebarContext.syncSettings')})`"
        :aria-label="`${t('devWorkspace.dashboard.stats.sync')} · ${syncStatus.label}`"
        @click="openSyncSettings"
      >
        <span class="titlebar-sync-dot" :class="{ 'is-pulsing': syncStatus.tone === 'info' }" />
        <span class="titlebar-sync-label">{{ syncStatus.label }}</span>
      </button>

      <span class="titlebar-divider" aria-hidden="true" />

      <button
        type="button"
        class="titlebar-lock-button"
        data-testid="titlebar-lock-vault"
        :aria-label="t('sidebar.lockVault')"
        :title="lockButtonTitle"
        @click="handleLockVault"
      >
        <Lock :size="13" />
        <span class="titlebar-lock-label">{{ t('titlebarContext.lock') }}</span>
      </button>
    </div>

    <div v-if="platform !== 'macos'" class="app-titlebar-controls" data-window-drag-ignore="true">
      <AppWindowControls :platform="platform === 'gnome' ? 'gnome' : 'windows'" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'
import AppTitlebarMenus from './AppTitlebarMenus.vue'
import AppTitlebarContext from './AppTitlebarContext.vue'
import AppTitlebarTools from './AppTitlebarTools.vue'
import AppWindowControls from './AppWindowControls.vue'
import { useDesktopPlatform } from './useDesktopPlatform'
import { useVaultStore } from '@/stores/vault'
import { useSyncStore } from '@/stores/sync'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { host } from '@/platform/host'
import { toggleWindowFrameState } from '@/services/window-state-service'
import './titlebar.css'

const platform = useDesktopPlatform()
const vaultStore = useVaultStore()
const syncStore = useSyncStore()
const teamWorkspace = useTeamWorkspaceStore()
const { t } = useI18n()

const isVaultLocked = computed(() => !vaultStore.state.isUnlocked)
const lockButtonTitle = computed(() => {
  const shortcut = platform.value === 'macos' ? '⌘L' : 'Ctrl+L'
  return `${t('sidebar.lockVault')} (${shortcut})`
})

const syncStatus = computed(() => {
  if (teamWorkspace.isTeamScopeActive && teamWorkspace.context) {
    switch (teamWorkspace.status) {
      case 'offline':
        return { label: t('team.offline'), tone: 'danger' as const }
      case 'rotating':
        return { label: t('team.rotating'), tone: 'warning' as const }
      case 'loading':
        return { label: t('team.syncing'), tone: 'info' as const }
      default:
        return { label: t('team.synced'), tone: 'success' as const }
    }
  }

  if (!vaultStore.isRemoteSyncActive()) {
    return { label: t('devWorkspace.dashboard.syncStatus.disabled'), tone: 'muted' as const }
  }
  if (syncStore.isSyncing) {
    return { label: t('devWorkspace.dashboard.syncStatus.syncing'), tone: 'info' as const }
  }
  if (syncStore.syncError) {
    return { label: t('devWorkspace.dashboard.syncStatus.error'), tone: 'danger' as const }
  }
  return { label: t('devWorkspace.dashboard.syncStatus.synced'), tone: 'success' as const }
})

const openSyncSettings = () => {
  window.dispatchEvent(new CustomEvent('nokuo-open-sync-settings'))
}

const handleLockVault = () => {
  window.dispatchEvent(new CustomEvent('nokuo-lock-vault'))
}

const handleDragRegionMouseDown = (event: MouseEvent) => {
  if (event.buttons !== 1) return

  // 官方推荐的手写拖拽模式：第一次按下开始拖拽，第二次按下直接切换最大化。
  if (event.detail === 2) {
    event.preventDefault()
    void toggleWindowFrameState(host)
    return
  }

  void host.window.startDragging()
}
</script>
