<template>
  <div
    ref="toolbarRef"
    role="toolbar"
    aria-label="toolbar"
    :data-variant="variant"
    class="tiptap-toolbar"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { ref, provide, watch, type Ref } from 'vue'
import { useMenuNavigation } from '@/hooks/use-menu-navigation'
import { TOOLBAR_CONTEXT_KEY } from '@/components/ui/utils'
import './toolbar.scss'

interface ToolbarProps {
  variant?: 'floating' | 'fixed'
}

const props = withDefaults(defineProps<ToolbarProps>(), {
  variant: 'fixed',
})

const toolbarRef = ref<HTMLDivElement | null>(null)
const items = ref<HTMLElement[]>([])

const registerItem = (el: HTMLElement) => {
  if (!items.value.includes(el)) {
    items.value.push(el)
    // Keep items sorted by DOM order
    items.value.sort((a, b) => {
      return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1
    })
  }
}

const unregisterItem = (el: HTMLElement) => {
  const index = items.value.indexOf(el)
  if (index > -1) {
    items.value.splice(index, 1)
  }
}

provide(TOOLBAR_CONTEXT_KEY, {
  registerItem,
  unregisterItem
})

const { selectedIndex } = useMenuNavigation({
  containerRef: toolbarRef,
  items: items,
  orientation: 'horizontal',
  onSelect: (el) => el.click(),
  autoSelectFirstItem: false,
})

watch(selectedIndex, (newIndex) => {
  if (newIndex !== undefined && items.value[newIndex]) {
    items.value[newIndex].focus()
  }
})
</script>
