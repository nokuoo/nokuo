<template>
  <template v-if="!tooltip || !showTooltip">
    <component
      :is="component"
      ref="elementRef"
      class="tiptap-button"
      :aria-label="ariaLabel"
      :data-size="size"
      :data-appearance="appearance"
      :data-active-state="activeState"
      v-bind="$attrs"
    >
      <slot />
    </component>
  </template>

  <Tooltip v-else :delay="200">
    <TooltipTrigger
      :as="component"
      ref="elementRef"
      class="tiptap-button"
      :aria-label="ariaLabel"
      :data-size="size"
      :data-appearance="appearance"
      :data-active-state="activeState"
      v-bind="$attrs"
    >
      <slot />
    </TooltipTrigger>
    <TooltipContent>
      <div class="tiptap-button-tooltip-content">
        <span>{{ tooltip }}</span>
        <div v-if="shortcuts.length > 0" class="tiptap-shortcut-display">
          <template v-for="(key, index) in shortcuts" :key="index">
            <span v-if="index > 0">+</span>
            <kbd>{{ key }}</kbd>
          </template>
        </div>
      </div>
    </TooltipContent>
  </Tooltip>
</template>

<script setup lang="ts">
import { computed, inject, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { TOOLBAR_CONTEXT_KEY } from '@/components/ui/utils'
import { parseShortcutKeys } from '@/lib/tiptap-utils'
import './button.scss'
import './button-colors.scss'
import './button-group.scss'

defineOptions({ inheritAttrs: false })

interface ButtonProps {
  tooltip?: string
  showTooltip?: boolean
  shortcutKeys?: string | string[]
  ariaLabel?: string
  size?: 'small' | 'medium' | 'large'
  appearance?: 'default' | 'emphasized' | 'subdued'
  isActive?: boolean
  component?: string | object
}

const props = withDefaults(defineProps<ButtonProps>(), {
  showTooltip: true,
  component: 'button',
  shortcutKeys: () => []
})

const elementRef = ref<any>(null)
const toolbarContext = inject(TOOLBAR_CONTEXT_KEY, null)

const activeState = computed(() => props.isActive ? 'on' : 'off')

const shortcuts = computed(() => {
  return parseShortcutKeys({ shortcutKeys: props.shortcutKeys })
})

const getElement = () => {
  if (!elementRef.value) return null
  // If using TooltipTrigger (which exposes 'el'), use that.
  // Otherwise elementRef is the element itself.
  return elementRef.value.el || elementRef.value
}

const register = () => {
  const el = getElement()
  if (el && toolbarContext) {
    toolbarContext.registerItem(el)
  }
}

const unregister = () => {
  const el = getElement()
  if (el && toolbarContext) {
    toolbarContext.unregisterItem(el)
  }
}

onMounted(register)
onBeforeUnmount(unregister)

watch(elementRef, (newVal, oldVal) => {
  if (oldVal) {
    const el = oldVal.el || oldVal
    if (toolbarContext && el) toolbarContext.unregisterItem(el)
  }
  if (newVal) register()
})

defineExpose({
  el: computed(() => getElement())
})
</script>

<style scoped>
.tiptap-button-tooltip-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.tiptap-shortcut-display {
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 10px;
  color: var(--tt-gray-light-a-400);
}
.tiptap-shortcut-display kbd {
  background: var(--tt-gray-light-a-100);
  padding: 0 4px;
  border-radius: 3px;
  font-family: inherit;
}
</style>
