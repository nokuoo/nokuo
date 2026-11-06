<template>
  <div class="tiptap-slash-dropdown-menu" :style="style" ref="menuRef">
     <!-- This component is intended to be used as part of a Suggestion renderer -->
     <!-- Usually it wraps the list items. For now, it might be a container. -->
     <!-- Since Tiptap Suggestions renders items itself via props to the component it instantiates (CommandsList), 
          this component might actually be a wrapper or replacement for CommandsList. -->
     
     <div v-if="items.length === 0" class="tiptap-slash-menu-empty">
       {{ t('editor.slash.noResults') }}
     </div>
     <div v-else class="tiptap-slash-menu-content">
        <template v-for="(item, index) in items" :key="index">
           <div 
             v-if="item.group && (index === 0 || items[index - 1].group !== item.group)"
             class="tiptap-slash-menu-group-title"
           >
             {{ item.group }}
           </div>
           
           <button
             class="tiptap-slash-menu-item"
             :class="{ 'is-selected': index === selectedIndex }"
             @click="selectItem(index)"
             @mouseenter="selectedIndex = index"
           >
             <component :is="item.badge" v-if="item.badge" class="tiptap-slash-menu-icon" />
             <div class="tiptap-slash-menu-text">
                <div class="tiptap-slash-menu-title">{{ item.title }}</div>
                <div v-if="item.subtext" class="tiptap-slash-menu-subtext">{{ item.subtext }}</div>
             </div>
           </button>
        </template>
     </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, toRef, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFloatingElement } from '@/hooks/use-floating-element'

const props = defineProps<{
  items: any[]
  command: (item: any) => void
  editor: any
  clientRect: (() => DOMRect | null) | null
}>()

const selectedIndex = ref(0)
const { t } = useI18n()

const { style, ref: menuRef } = useFloatingElement(
  true,
  toRef(props, 'clientRect'),
  {
    placement: 'bottom-start',
    offset: 0,
    zIndex: 9999,
  }
)

const selectItem = (index: number) => {
  const item = props.items[index]
  if (item) {
    props.command(item)
  }
}

const scrollToSelected = () => {
  const menu = menuRef.value
  if (!menu) return
  const buttons = menu.querySelectorAll('.tiptap-slash-menu-item')
  const selectedButton = buttons[selectedIndex.value] as HTMLElement
  if (selectedButton) {
    const menuRect = menu.getBoundingClientRect()
    const buttonRect = selectedButton.getBoundingClientRect()

    if (buttonRect.top < menuRect.top) {
      menu.scrollTop -= (menuRect.top - buttonRect.top)
    } else if (buttonRect.bottom > menuRect.bottom) {
      menu.scrollTop += (buttonRect.bottom - menuRect.bottom)
    }
  }
}

const onKeyDown = ({ event }: { event: KeyboardEvent }) => {
  if (event.key === 'ArrowUp') {
    selectedIndex.value = (selectedIndex.value + props.items.length - 1) % props.items.length
    return true
  }
  if (event.key === 'ArrowDown') {
    selectedIndex.value = (selectedIndex.value + 1) % props.items.length
    return true
  }
  if (event.key === 'Enter') {
    selectItem(selectedIndex.value)
    return true
  }
  return false
}

// Watch selection change to scroll

// Expose onKeyDown so the parent renderer (Suggestion) can call it
defineExpose({
  onKeyDown
})

watch(() => props.items, () => {
  selectedIndex.value = 0
  nextTick(() => {
    scrollToSelected()
  })
})

watch(selectedIndex, () => {
  nextTick(() => {
    scrollToSelected()
  })
})
</script>

<style scoped>
.tiptap-slash-dropdown-menu {
  background: var(--app-surface-elevated);
  border-radius: 6px;
  box-shadow: var(--app-shadow-popover);
  border: 1px solid var(--app-border);
  padding: 4px;
  max-height: 300px;
  overflow-y: auto;
  width: 260px;
  z-index: 9999;
}

.tiptap-slash-menu-group-title {
  padding: 8px 12px 4px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--app-text-muted);
  text-transform: uppercase;
}

.tiptap-slash-menu-item {
  display: flex;
  align-items: flex-start;
  width: 100%;
  padding: 8px 12px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
  border-radius: 4px;
  gap: 12px;
}

.tiptap-slash-menu-item.is-selected {
  background-color: var(--app-surface-hover);
}

.tiptap-slash-menu-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--app-text-secondary);
}

.tiptap-slash-menu-text {
  flex: 1;
}

.tiptap-slash-menu-title {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--app-text-primary);
}

.tiptap-slash-menu-subtext {
  font-size: 0.75rem;
  color: var(--app-text-muted);
  margin-top: 1px;
}

.tiptap-slash-menu-empty {
  padding: 8px 12px;
  font-size: 0.875rem;
  color: var(--app-text-muted);
  text-align: center;
}
</style>
