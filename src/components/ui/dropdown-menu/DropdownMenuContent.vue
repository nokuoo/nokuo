<template>
  <Teleport to="body">
    <div
      v-if="context?.open.value"
      :ref="setRef"
      class="tiptap-dropdown-menu-content-wrapper"
      :style="context.floatingStyles.value"
    >
      <div class="tiptap-dropdown-menu" :class="contentClass">
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { DROPDOWN_MENU_CONTEXT_KEY } from '../utils'

defineProps<{
  contentClass?: string | (string | Record<string, boolean>)[] | Record<string, boolean>
}>()

const context = inject(DROPDOWN_MENU_CONTEXT_KEY)

const setRef = (el: any) => {
  if (context) {
    context.floating.value = el
  }
}
</script>

<style>
.tiptap-dropdown-menu-content-wrapper {
  z-index: 9999;
  position: absolute; /* Essential for floating-ui positioning */
  top: 0;
  left: 0;
  width: max-content;
}
</style>
