<template>
  <component
    :is="as"
    ref="triggerRef"
    class="tiptap-menu-sub-trigger tiptap-menu-item"
    :class="{ 'is-active': context?.open.value }"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
    @click="handleClick"
    aria-haspopup="menu"
    :aria-expanded="context?.open.value"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import { inject, ref, onMounted, watch } from 'vue'
import { MENU_SUB_CONTEXT_KEY } from '../utils'

interface MenuSubTriggerProps {
  as?: string | object
}

withDefaults(defineProps<MenuSubTriggerProps>(), {
  as: 'div'
})

const context = inject(MENU_SUB_CONTEXT_KEY)
const triggerRef = ref<HTMLElement | null>(null)
let timeoutId: any = null

onMounted(() => {
  if (context && triggerRef.value) {
    context.triggerRef.value = (triggerRef.value as any).$el || triggerRef.value
  }
})

watch(triggerRef, (el) => {
  if (context) {
    context.triggerRef.value = (el as any).$el || el
  }
})

const handleMouseEnter = () => {
  context?.cancelClose()
  
  if (timeoutId) clearTimeout(timeoutId)
  timeoutId = setTimeout(() => {
    context?.openMenu()
  }, 100)
}

const handleMouseLeave = (e: MouseEvent) => {
  if (timeoutId) clearTimeout(timeoutId)
  context?.scheduleClose(300)
}

const handleClick = () => {
  context?.toggle()
}
</script>

<style scoped>
.tiptap-menu-sub-trigger {
  cursor: default;
  user-select: none;
  display: flex;
  align-items: center;
  outline: none;
}
</style>
