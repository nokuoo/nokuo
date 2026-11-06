<template>
  <Popover v-model:open="isOpen">
    <PopoverTrigger
      class="trigger-btn"
      :class="{ 'is-active': isActive, 'is-open': isOpen, 'is-disabled': disabled }"
      :title="title"
      :disabled="disabled"
    >
      <div class="trigger-icon">
        <slot name="icon"></slot>
      </div>
      <ChevronDown :size="10" class="chevron" />
    </PopoverTrigger>

    <PopoverContent class="dropdown-menu" :class="layout" :portal="true">
      <slot></slot>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { Popover, PopoverTrigger, PopoverContent } from '../../ui/popover'

const props = withDefaults(defineProps<{
  title?: string
  isActive?: boolean
  layout?: 'horizontal' | 'vertical'
  disabled?: boolean
}>(), {
  layout: 'horizontal'
})

const isOpen = ref(false)
</script>

<style scoped>
.trigger-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  height: 28px;
  padding: 0 4px;
  border: none;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  color: var(--app-text-muted);
  transition: all 0.2s;
}

.trigger-btn:hover, .trigger-btn.is-open {
  background-color: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.trigger-btn.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.trigger-btn.is-active {
  background-color: var(--app-surface-selected);
  color: var(--app-text-primary);
}

.chevron {
  opacity: 0.6;
  transition: transform 0.2s;
}

.trigger-btn.is-open .chevron {
  transform: rotate(180deg);
}

.dropdown-menu {
  padding: 4px;
  display: flex;
  gap: 2px;
  min-width: max-content;
}

.dropdown-menu.vertical {
  flex-direction: column;
}

.dropdown-menu.horizontal {
  flex-direction: row;
}
</style>
