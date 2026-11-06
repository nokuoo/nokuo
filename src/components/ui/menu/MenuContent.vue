<template>
  <Teleport to="body">
    <div
      v-if="context?.open.value"
      :ref="setRef"
      class="tiptap-menu-content-wrapper"
      :style="context.floatingStyles.value"
    >
      <div class="tiptap-menu-content">
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { MENU_CONTEXT_KEY } from '../utils'

const context = inject(MENU_CONTEXT_KEY)

const setRef = (el: any) => {
  if (context) {
    context.floating.value = el
  }
}
</script>

<style>
.tiptap-menu-content-wrapper {
  z-index: 9999;
  position: absolute;
  top: 0;
  left: 0;
  width: max-content;
}

.tiptap-menu-content {
  background: var(--app-surface-elevated);
  color: var(--app-text-primary);
  box-shadow: var(--app-shadow-popover);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  padding: 4px;
  min-width: 8rem;
  outline: none;
}
</style>
