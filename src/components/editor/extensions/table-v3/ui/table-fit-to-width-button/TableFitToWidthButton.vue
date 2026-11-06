<template>
  <Button
    v-if="isVisible"
    type="button"
    data-style="ghost"
    role="button"
    tabindex="-1"
    :disabled="!canFitToWidth"
    :data-disabled="!canFitToWidth"
    :aria-label="label"
    :tooltip="label"
    v-bind="$attrs"
    @click="handleClick"
  >
    <slot>
      <component :is="Icon" class="tiptap-button-icon" />
      <span v-if="text" class="tiptap-button-text">{{ text }}</span>
    </slot>
  </Button>
</template>

<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { useTableFitToWidth } from './use-table-fit-to-width'
import type { Editor } from '@tiptap/vue-3'

const props = withDefaults(defineProps<{
  editor: Editor
  text?: string
  hideWhenUnavailable?: boolean
  onWidthAdjusted?: () => void
}>(), {
  hideWhenUnavailable: false
})

const emit = defineEmits(['click'])

const {
  isVisible,
  canFitToWidth,
  handleFitToWidth,
  label,
  Icon,
} = useTableFitToWidth({
  editor: props.editor,
  hideWhenUnavailable: props.hideWhenUnavailable,
  onWidthAdjusted: props.onWidthAdjusted
})

const handleClick = (event: MouseEvent) => {
  emit('click', event)
  if (event.defaultPrevented) return
  handleFitToWidth()
}
</script>
