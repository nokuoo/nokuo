<template>
  <component
    :is="as"
    :ref="setRef"
    class="tiptap-dropdown-menu-trigger"
    @click="context?.toggle()"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { DROPDOWN_MENU_CONTEXT_KEY } from '../utils'

interface DropdownMenuTriggerProps {
  as?: string | object
}

withDefaults(defineProps<DropdownMenuTriggerProps>(), {
  as: 'div'
})

const context = inject(DROPDOWN_MENU_CONTEXT_KEY)

const setRef = (el: any) => {
  if (context) {
    context.reference.value = el?.$el || el
  }
}
</script>

<style scoped>
.tiptap-dropdown-menu-trigger {
  display: inline-block;
  cursor: pointer;
}
</style>
