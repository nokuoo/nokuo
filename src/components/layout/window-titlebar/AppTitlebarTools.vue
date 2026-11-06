<template>
  <div class="app-titlebar-tools" data-window-drag-ignore="true" @mousedown.stop @dblclick="handleDblClick">
    <button
      class="titlebar-tool-button"
      type="button"
      :aria-label="navToggleLabel"
      :title="navToggleLabel"
      @click="uiStore.toggleNav()"
    >
      <PanelLeft class="titlebar-tool-icon" />
    </button>
    <button
      v-if="showUpdateButton"
      class="titlebar-tool-button update-button"
      type="button"
      :aria-label="updateButtonLabel"
      :title="updateButtonLabel"
      :disabled="updateService.state.isChecking || updateService.state.isDownloading"
      @click="handleUpdateClick"
    >
      <Download class="titlebar-tool-icon" :class="{ spin: updateService.state.isChecking || updateService.state.isDownloading }" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, PanelLeft } from 'lucide-vue-next'
import { useUiStore } from '@/stores/ui'
import { updateService } from '@/services/update-service'
import { host } from '@/platform/host'
import { createLogger } from '@/services/logger-service'

const uiStore = useUiStore()
const { t } = useI18n()
const logger = createLogger('TitlebarTools')
const showUpdateButton = computed(() => updateService.nativeUpdateReady.value && updateService.hasAvailableUpdate.value)
const updateButtonLabel = computed(() => {
  const version = updateService.state.availableUpdate?.version
  return version ? t('update.titlebarUpdateWithVersion', { version }) : t('update.titlebarUpdate')
})

const navToggleLabel = computed(() => {
  return uiStore.isNavCollapsed ? t('titlebarTools.expandWorkspace') : t('titlebarTools.collapseWorkspace')
})

const handleUpdateClick = async () => {
  logger.info('update button clicked')
  await updateService.downloadAndRestartUpdate()
}

const handleDblClick = () => {
  void host.window.toggleMaximize()
}

onMounted(() => {
  if (import.meta.env.VITE_ENABLE_AUTO_UPDATE_CHECK === 'true') {
    void updateService.checkForUpdate()
  }
})
</script>
