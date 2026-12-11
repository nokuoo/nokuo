<template>
  <div :style="computedStyle" v-bind="$attrs" />
</template>

<script setup lang="ts">
import { computed, type CSSProperties } from 'vue'

interface SpacerProps {
  orientation?: 'horizontal' | 'vertical'
  size?: string | number
  style?: CSSProperties
}

const props = withDefaults(defineProps<SpacerProps>(), {
  orientation: 'horizontal',
})

const computedStyle = computed(() => {
  const style: CSSProperties = { ...(props.style || {}) }
  
  if (props.orientation === 'horizontal' && !props.size) {
    style.flex = 1
  }
  
  if (props.size) {
    const sizeStr = typeof props.size === 'number' ? `${props.size}px` : props.size
    if (props.orientation === 'vertical') {
      style.width = '1px'
      style.height = sizeStr
    } else {
      style.width = sizeStr
      style.height = '1px'
    }
  }
  
  return style
})
</script>
