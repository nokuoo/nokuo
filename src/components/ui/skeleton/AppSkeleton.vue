<template>
  <div class="app-skeleton" :class="{ 'is-animated': animated }" aria-hidden="true">
    <div
      v-for="index in rows"
      :key="index"
      class="app-skeleton__row"
      :style="{ width: index === rows ? '72%' : '100%' }"
    />
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  rows?: number
  animated?: boolean
}>(), {
  rows: 3,
  animated: false,
})
</script>

<style scoped>
.app-skeleton {
  display: grid;
  gap: 10px;
}

.app-skeleton__row {
  height: 14px;
  border-radius: var(--app-radius-pill);
  background: rgba(148, 163, 184, 0.18);
}

.app-skeleton.is-animated .app-skeleton__row {
  animation: skeleton-pulse 1.4s ease-in-out infinite;
}

@keyframes skeleton-pulse {
  50% {
    opacity: 0.58;
  }
}
</style>
