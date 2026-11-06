<template>
  <div class="app-alert" :class="`app-alert--${type}`" role="alert">
    <component :is="iconComponent" v-if="showIcon" class="app-alert__icon" :size="18" />
    <div class="app-alert__body">
      <div class="app-alert__title">{{ title }}</div>
      <div v-if="$slots.default" class="app-alert__content">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle, CircleAlert, CircleCheckBig, Info } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  title: string
  type?: 'info' | 'success' | 'warning' | 'error'
  showIcon?: boolean
}>(), {
  type: 'info',
  showIcon: true,
})

const iconComponent = computed(() => {
  if (props.type === 'success') return CircleCheckBig
  if (props.type === 'warning') return AlertTriangle
  if (props.type === 'error') return CircleAlert
  return Info
})
</script>

<style scoped>
.app-alert {
  display: flex;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--app-radius-lg);
  border: 1px solid var(--app-border);
  background: var(--app-surface-subtle);
}

.app-alert--info {
  border-color: rgba(36, 93, 166, 0.16);
  background: var(--app-info-soft);
  color: var(--app-info);
}

.app-alert--success {
  border-color: rgba(47, 107, 63, 0.16);
  background: var(--app-success-soft);
  color: var(--app-success);
}

.app-alert--warning {
  border-color: rgba(161, 98, 7, 0.18);
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.app-alert--error {
  border-color: rgba(194, 65, 59, 0.16);
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.app-alert__body {
  min-width: 0;
}

.app-alert__title {
  font-size: var(--app-font-base);
  font-weight: 600;
  line-height: 1.6;
}

.app-alert__content {
  margin-top: 4px;
  font-size: var(--app-font-base);
  line-height: 1.6;
}
</style>
