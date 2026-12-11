<template>
  <component
    :is="as"
    class="tiptap-label"
    v-bind="$attrs"
    @mousedown="handleMouseDown"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import './label.scss'

interface LabelProps {
  as?: 'label' | 'div'
}

const props = withDefaults(defineProps<LabelProps>(), {
  as: 'div',
})

const handleMouseDown = (event: MouseEvent) => {
  if (props.as === 'label') {
    const target = event.target as HTMLElement
    if (target.closest('button, input, select, textarea')) return
    // prevent text selection when double clicking label
    if (!event.defaultPrevented && event.detail > 1) event.preventDefault()
  }
}
</script>
