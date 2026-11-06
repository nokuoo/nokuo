<template>
  <Menu :open="isOpen" @update:open="setIsOpen">
    <MenuButton
      class="tiptap-toolbar-button"
      :class="{ 'is-active': isOpen, 'is-disabled': !canInsert }"
      :aria-label="t('tableMenu.insertTable')"
      :disabled="!canInsert"
    >
      <component :is="Icon" class="tiptap-toolbar-icon" />
    </MenuButton>
    
    <MenuContent>
      <TableGridSelector
        :hovered-cell="hoveredCell"
        @cell-hover="handleCellHover"
        @cell-click="handleCellClick"
        @mouse-leave="resetHoveredCell"
      />
    </MenuContent>
  </Menu>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { t } from '@/i18n'
import { Menu, MenuButton, MenuContent } from '@/components/ui/menu'
import TableGridSelector from './TableGridSelector.vue'
import { useTableTriggerButton } from './use-table-trigger'

const props = defineProps<{
  editor: Editor
}>()

const {
  isVisible,
  canInsert,
  isOpen,
  setIsOpen,
  hoveredCell,
  handleCellHover,
  handleCellClick,
  resetHoveredCell,
  Icon
} = useTableTriggerButton({ editor: props.editor })

</script>

<style scoped>
.tiptap-toolbar-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  color: var(--app-text-muted);
  transition: all 0.2s;
}

.tiptap-toolbar-button:hover,
.tiptap-toolbar-button.is-active {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.tiptap-toolbar-icon {
  width: 18px;
  height: 18px;
}

.tiptap-toolbar-button.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
