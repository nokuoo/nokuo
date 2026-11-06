<template>
  <div 
    class="tiptap-combobox-item"
    :class="{ 'is-active': active, 'is-selected': selected }"
    role="option"
    :aria-selected="selected"
    @click="handleClick"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  active?: boolean
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'select'): void
}>()

const handleClick = () => {
  emit('select')
}
</script>

<style scoped>
.tiptap-combobox-item {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: var(--app-control-sm);
  padding: 0 10px;
  font-size: 13px;
  line-height: 1.25rem;
  color: var(--tt-text-color, var(--app-text-secondary));
  border-radius: var(--app-radius-sm);
  cursor: default;
  user-select: none;
  outline: none;
  transition: background-color var(--app-motion-base), color var(--app-motion-base);
}

.tiptap-combobox-item.is-active,
.tiptap-combobox-item:hover {
  background-color: var(--tt-accent-color, var(--app-surface-subtle));
  color: var(--tt-accent-text-color, var(--app-text-primary));
}

.tiptap-combobox-item.is-selected {
  background-color: var(--tt-accent-color, var(--app-accent-soft));
  color: var(--tt-accent-text-color, var(--app-text-primary));
}
</style>
