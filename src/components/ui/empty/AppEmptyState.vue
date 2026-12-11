<template>
  <div class="app-empty-state">
    <div class="app-empty-state__icon">
      <Inbox :size="20" />
    </div>
    <p class="app-empty-state__description">{{ description }}</p>
    <div v-if="$slots.default" class="app-empty-state__actions">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { Inbox } from 'lucide-vue-next'

defineProps<{
  description: string
}>()
</script>

<style scoped>
.app-empty-state {
  display: grid;
  justify-items: center;
  gap: var(--app-space-3);
  padding: 28px 18px;
  border: 1px dashed var(--app-border);
  border-radius: 18px;
  background: var(--app-surface);
  text-align: center;
}

.app-empty-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: var(--app-radius-xl);
  background: rgba(15, 23, 42, 0.04);
  color: var(--app-text-muted);
}

.app-empty-state__description {
  margin: 0;
  font-size: var(--app-font-md);
  line-height: 1.6;
  color: var(--app-text-secondary);
}

.app-empty-state__actions {
  display: grid;
  gap: var(--app-space-3);
  justify-items: center;
}
</style>
