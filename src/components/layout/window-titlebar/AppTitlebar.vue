<template>
  <header class="app-titlebar" :class="`platform-${platform}`">
    <div v-if="platform === 'macos'" class="app-titlebar-controls macos-controls" data-window-drag-ignore="true">
      <AppWindowControls platform="macos" />
    </div>

    <template v-if="!isVaultLocked">
      <AppTitlebarTools />
      <AppTitlebarContext />
      <AppTitlebarMenus v-if="platform === 'windows'" :is-locked="false" />
    </template>

    <div
      class="app-titlebar-drag-region"
      data-testid="titlebar-drag-region"
      aria-hidden="true"
      @mousedown="handleDragRegionMouseDown"
    ></div>

    <div v-if="platform !== 'macos'" class="app-titlebar-controls" data-window-drag-ignore="true">
      <AppWindowControls :platform="platform === 'gnome' ? 'gnome' : 'windows'" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppTitlebarMenus from './AppTitlebarMenus.vue'
import AppTitlebarContext from './AppTitlebarContext.vue'
import AppTitlebarTools from './AppTitlebarTools.vue'
import AppWindowControls from './AppWindowControls.vue'
import { useDesktopPlatform } from './useDesktopPlatform'
import { useVaultStore } from '@/stores/vault'
import { host } from '@/platform/host'
import { toggleWindowFrameState } from '@/services/window-state-service'
import './titlebar.css'

const platform = useDesktopPlatform()
const vaultStore = useVaultStore()
const isVaultLocked = computed(() => !vaultStore.state.isUnlocked)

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
