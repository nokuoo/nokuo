<template>
  <Teleport to="body" :disabled="!portal">
    <div
      v-if="context?.open.value"
      ref="contentRef"
      :style="[context.floatingStyles.value, style]"
      class="tiptap-tooltip"
      v-bind="$attrs"
    >
      <slot />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, inject, onMounted, type Ref, type CSSProperties } from 'vue'

interface TooltipContentProps {
  portal?: boolean
  style?: CSSProperties
}

withDefaults(defineProps<TooltipContentProps>(), {
  portal: true,
})

const contentRef = ref<HTMLElement | null>(null)

const context = inject<{
  open: Ref<boolean>
  floating: Ref<HTMLElement | null>
  floatingStyles: Ref<CSSProperties>
}>('tooltipContext')

onMounted(() => {
  if (contentRef.value && context) {
    context.floating.value = contentRef.value
  }
})
</script>
