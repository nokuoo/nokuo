<template>
  <AppDialog
    :model-value="visible"
    :title="$t('settings.title')"
    width="min(1040px, calc(100vw - 32px))"
    @update:model-value="handleDialogUpdate"
  >
    <div class="settings-modal-body">
      <SettingsView :initial-tab="initialTab" />
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { provide } from 'vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import SettingsView from './SettingsView.vue'
import type { SettingsTabId } from './settings-tabs'

withDefaults(defineProps<{
  visible: boolean
  initialTab?: SettingsTabId
}>(), {
  initialTab: 'general',
})

const emit = defineEmits<{
  (e: 'close'): void
}>()

function handleDialogUpdate(open: boolean) {
  if (!open) {
    emit('close')
  }
}

function closeSettingsModal() {
  emit('close')
}

provide('closeSettingsModal', closeSettingsModal)
</script>

<style scoped>
.settings-modal-body {
  height: min(760px, calc(100vh - 140px));
  overflow: hidden;
  border-radius: calc(var(--app-radius-lg) + 4px);
  background: var(--app-surface);
}
</style>
