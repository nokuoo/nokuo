<template>
  <div class="app-window-controls" :data-platform="platform" data-testid="window-controls" @mousedown.stop>
    <template v-if="platform === 'macos'">
      <button
        class="macos-window-control close"
        data-testid="titlebar-window-close"
        type="button"
        :aria-label="t('common.close')"
        @click="runWindowAction(() => host.window.close())"
      ></button>
      <button
        class="macos-window-control minimize"
        data-testid="titlebar-window-minimize"
        type="button"
        :aria-label="t('windowControls.minimize')"
        @click="runWindowAction(() => host.window.minimize())"
      ></button>
      <button
        class="macos-window-control maximize"
        data-testid="titlebar-window-maximize"
        type="button"
        :aria-label="t('windowControls.maximize')"
        @click="runWindowAction(() => toggleWindowFrameState(host))"
      ></button>
    </template>

    <template v-else>
      <button
        class="windows-window-control"
        data-testid="titlebar-window-minimize"
        type="button"
        :aria-label="t('windowControls.minimize')"
        @click="runWindowAction(() => host.window.minimize())"
      >
        <Minus class="windows-control-icon" />
      </button>
      <button
        class="windows-window-control"
        data-testid="titlebar-window-maximize"
        type="button"
        :aria-label="t('windowControls.maximize')"
        @click="runWindowAction(() => toggleWindowFrameState(host))"
      >
        <Square class="windows-control-icon square-icon" />
      </button>
      <button
        class="windows-window-control close"
        data-testid="titlebar-window-close"
        type="button"
        :aria-label="t('common.close')"
        @click="runWindowAction(() => host.window.close())"
      >
        <X class="windows-control-icon" />
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Minus, Square, X } from 'lucide-vue-next'
import { host } from '@/platform/host'
import { toggleWindowFrameState } from '@/services/window-state-service'
import type { DesktopTitlebarPlatform } from './useDesktopPlatform'

defineProps<{
  platform: Exclude<DesktopTitlebarPlatform, 'browser'>
}>()

const { t } = useI18n()

const runWindowAction = (action: () => Promise<void>) => {
  if (!host.runtime.hasNativeHost) return
  void action()
}
</script>
