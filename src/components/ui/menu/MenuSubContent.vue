<template>
  <Teleport to="body">
    <div 
      v-if="context?.open.value"
      ref="contentRef"
      class="tiptap-menu-content-wrapper"
      :style="context.floatingStyles.value"
    >
      <div 
        class="tiptap-menu-content"
        @mouseenter="handleMouseEnter"
        @mouseleave="handleMouseLeave"
      >
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { inject, ref, onMounted, watch, onBeforeUnmount } from 'vue'
import { MENU_SUB_CONTEXT_KEY, MENU_CONTEXT_KEY } from '../utils'

const context = inject(MENU_SUB_CONTEXT_KEY)
const rootMenuContext = inject(MENU_CONTEXT_KEY, null)
const contentRef = ref<HTMLElement | null>(null)

onMounted(() => {
  if (context && contentRef.value) {
    context.contentRef.value = contentRef.value
  }
  if (rootMenuContext && contentRef.value) {
    rootMenuContext.registerIgnore(contentRef.value)
  }
})

onBeforeUnmount(() => {
  if (rootMenuContext && contentRef.value) {
    rootMenuContext.unregisterIgnore(contentRef.value)
  }
})

watch(contentRef, (el, oldEl) => {
  if (context) {
    context.contentRef.value = el
  }
  if (rootMenuContext) {
    if (oldEl) rootMenuContext.unregisterIgnore(oldEl)
    if (el) rootMenuContext.registerIgnore(el)
  }
})

const handleMouseEnter = () => {
  context?.cancelClose()
}

const handleMouseLeave = () => {
  context?.scheduleClose(300)
}
</script>

<style>
/* Reusing styles from MenuContent via global class or duplicating if scoped */
/* .tiptap-menu-content-wrapper is defined in global scope or MenuContent styles if not scoped */
/* Assuming MenuContent styles are global (not scoped in MenuContent.vue) */
/* If MenuContent.vue styles were not scoped, they are global. */
/* Let's ensure consistency */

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
