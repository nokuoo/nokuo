<template>
  <component
    :is="as"
    ref="triggerRef"
    v-bind="$attrs"
    :data-tooltip-state="context?.open.value ? 'open' : 'closed'"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
    @focus="handleFocus"
    @blur="handleBlur"
    class="tiptap-tooltip-trigger"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import { ref, inject, onMounted, type Ref } from 'vue'

interface TooltipTriggerProps {
  as?: string | object
}

withDefaults(defineProps<TooltipTriggerProps>(), {
  as: 'div'
})

const triggerRef = ref<HTMLElement | null>(null)

const context = inject<{
  open: Ref<boolean>
  setOpen: (val: boolean) => void
  reference: Ref<HTMLElement | null>
  delay: number
  closeDelay: number
}>('tooltipContext')

let openTimer: number | null = null
let closeTimer: number | null = null

const handleMouseEnter = () => {
  if (closeTimer) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
  openTimer = window.setTimeout(() => {
    context?.setOpen(true)
  }, context?.delay ?? 600)
}

const handleMouseLeave = () => {
  if (openTimer) {
    window.clearTimeout(openTimer)
    openTimer = null
  }
  closeTimer = window.setTimeout(() => {
    context?.setOpen(false)
  }, context?.closeDelay ?? 0)
}

const handleFocus = () => {
  context?.setOpen(true)
}

const handleBlur = () => {
  context?.setOpen(false)
}

onMounted(() => {
  if (triggerRef.value && context) {
    context.reference.value = triggerRef.value
  }
})

defineExpose({
  el: triggerRef
})
</script>

<style scoped>
.tiptap-tooltip-trigger {
  display: inline-block;
  cursor: default;
}
</style>
