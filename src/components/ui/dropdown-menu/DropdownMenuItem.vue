<template>
  <div
    class="tiptap-dropdown-menu-item"
    @click="handleClick"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { DROPDOWN_MENU_CONTEXT_KEY } from '../utils'

const props = defineProps<{
  hideOnClick?: boolean
}>()

const context = inject(DROPDOWN_MENU_CONTEXT_KEY)

const handleClick = (e: MouseEvent) => {
  if (props.hideOnClick !== false) {
    context?.close()
  }
}
</script>

<style scoped>
.tiptap-dropdown-menu-item {
  display: flex;
  align-items: center;
  min-height: 34px;
  padding: 0 10px;
  cursor: pointer;
  border-radius: 8px;
  font-size: 14px;
  color: inherit;
}

.tiptap-dropdown-menu-item:hover {
  background-color: color-mix(in srgb, var(--app-accent-soft) 48%, transparent);
}
</style>
