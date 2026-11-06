<template>
  <AppDialog
    :model-value="modelValue"
    :title="title"
    :description="description"
    :width="width"
    :close-on-outside="true"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="help-dialog-body">
      <p v-if="hint" class="help-dialog-hint">{{ hint }}</p>
      <ul class="help-dialog-list">
        <li v-for="(item, index) in items" :key="index">
          {{ item }}
        </li>
      </ul>
    </div>

    <template #footer>
      <AppButton variant="primary" @click="emit('update:modelValue', false)">
        {{ resolvedConfirmLabel }}
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppButton from '@/components/ui/button/AppButton.vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title: string
  description?: string
  hint?: string
  items: string[]
  confirmLabel?: string
  width?: string
}>(), {
  description: '',
  hint: '',
  confirmLabel: '',
  width: 'min(540px, calc(100vw - 32px))',
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const { t } = useI18n()

const resolvedConfirmLabel = computed(() => {
  return props.confirmLabel || t('common.gotIt')
})
</script>

<style scoped>
.help-dialog-body {
  display: grid;
  gap: var(--app-space-3);
}

.help-dialog-hint {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-md);
  line-height: 1.7;
}

.help-dialog-list {
  margin: 0;
  padding-left: 18px;
  color: var(--app-text-secondary);
  font-size: var(--app-font-base);
  line-height: 1.7;
}
</style>
