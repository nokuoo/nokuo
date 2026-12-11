<template>
  <AppDialog
    :model-value="confirmDialogService.state.open"
    :title="confirmDialogService.state.title"
    width="460px"
    :z-index="2500"
    :close-on-outside="false"
    @update:model-value="handleOpenChange"
  >
    <p class="confirm-message">{{ confirmDialogService.state.message }}</p>

    <template #footer>
      <div class="confirm-actions">
        <AppButton variant="secondary" @click="confirmDialogService.cancel()">
          {{ confirmDialogService.state.cancelLabel }}
        </AppButton>
        <AppButton
          :variant="confirmDialogService.state.tone === 'danger' ? 'danger' : 'primary'"
          @click="confirmDialogService.accept()"
        >
          {{ confirmDialogService.state.confirmLabel }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import { confirmDialogService } from '@/services/confirm-dialog-service'

function handleOpenChange(value: boolean) {
  if (!value) {
    confirmDialogService.cancel()
  }
}
</script>

<style scoped>
.confirm-message {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--app-text-secondary);
  white-space: pre-wrap;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--app-space-2);
}
</style>
