<template>
  <component :is="activeComponent" :color="color" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TEXT_COLORS, HIGHLIGHT_COLORS } from './constants'
import { getColorByValue, type RecentColor } from './use-recent-colors'
import TextColorMenuItem from './TextColorMenuItem.vue'
import HighlightColorMenuItem from './HighlightColorMenuItem.vue'

const props = defineProps<{
  colorObj: RecentColor
}>()

const color = computed(() => {
  const colorSet = props.colorObj.type === 'text' ? TEXT_COLORS : HIGHLIGHT_COLORS
  return getColorByValue(props.colorObj.value, colorSet)
})

const activeComponent = computed(() => {
  return props.colorObj.type === 'text' ? TextColorMenuItem : HighlightColorMenuItem
})
</script>
