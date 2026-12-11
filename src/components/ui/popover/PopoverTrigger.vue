<template>
  <component
    :is="as"
    :ref="setRef"
    v-bind="$attrs"
    @click="handleClick"
    class="tiptap-popover-trigger"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import { inject, unref } from 'vue'
import { POPOVER_CONTEXT_KEY } from '../utils'

interface PopoverTriggerProps {
  as?: string | object
}

withDefaults(defineProps<PopoverTriggerProps>(), {
  as: 'div'
})

const context = inject(POPOVER_CONTEXT_KEY)

const handleClick = (e: MouseEvent) => {
  context?.toggle()
}

const setRef = (el: any) => {
  if (context) {
    // 优先使用组件暴露的 el，然后是 $el，最后是元素本身
    const resolved = unref(el?.el) || el?.$el || el
    // 确保是有效的 DOM 元素 (nodeType 1: ELEMENT_NODE)
    if (resolved && resolved.nodeType === 1) {
      context.reference.value = resolved
    }
  }
}
</script>

<style scoped>
.tiptap-popover-trigger {
  display: inline-block;
}
</style>
