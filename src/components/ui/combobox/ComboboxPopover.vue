<template>
  <div 
    :ref="setRef"
    class="tiptap-combobox-popover"
    :style="style"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { toRef } from 'vue'
import { useFloatingElement } from '@/hooks/use-floating-element'

const props = defineProps<{
  open?: boolean
  reference?: HTMLElement | null
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end' | 'left-start' | 'left-end' | 'right-start' | 'right-end'
  offset?: number
}>()

const { style, ref: floating } = useFloatingElement(
  toRef(props, 'open'),
  toRef(props, 'reference'),
  {
    placement: props.placement || 'bottom-start',
    offset: props.offset || 4,
    zIndex: 9999
  }
)

const setRef = (el: any) => {
  floating.value = el
}
</script>

<style scoped>
.tiptap-combobox-popover {
  z-index: 50;
  min-width: 8rem;
  overflow: hidden;
  border-radius: var(--app-radius-lg);
  border: 1px solid var(--tt-border-color, var(--app-border));
  background-color: var(--tt-bg-color, var(--app-surface-elevated));
  color: var(--app-text-primary);
  box-shadow: var(--app-shadow-popover);
}
</style>
