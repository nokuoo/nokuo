<template>
  <component
    :is="as"
    :ref="setRef"
    class="tiptap-menu-button"
    @click="handleClick"
    v-bind="$attrs"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { MENU_CONTEXT_KEY } from '../utils'

interface MenuButtonProps {
  as?: string | object
}

withDefaults(defineProps<MenuButtonProps>(), {
  as: 'button'
})

const context = inject(MENU_CONTEXT_KEY)

const setRef = (el: any) => {
  if (context) {
    context.reference.value = el?.$el || el
  }
}

const handleClick = () => {
  context?.toggle()
}
</script>
