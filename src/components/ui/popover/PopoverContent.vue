<template>
  <Teleport to="body" :disabled="!portal">
    <div
      v-if="context?.open.value"
      :ref="setRef"
      :style="[context.floatingStyles.value, style]"
      class="tiptap-popover"
      v-bind="$attrs"
    >
      <slot />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { inject, type CSSProperties } from 'vue'
import { POPOVER_CONTEXT_KEY } from '../utils'

defineOptions({
  inheritAttrs: false
})

interface PopoverContentProps {
  portal?: boolean
  style?: CSSProperties
}

withDefaults(defineProps<PopoverContentProps>(), {
  portal: true,
})

const context = inject(POPOVER_CONTEXT_KEY)

const setRef = (el: any) => {
  if (context) {
    context.floating.value = el
  }
}
</script>
