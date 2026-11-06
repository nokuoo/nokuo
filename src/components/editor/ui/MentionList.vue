<template>
  <div class="mention-list" :style="style" ref="menuRef">
    <template v-if="items.length">
      <button
        v-for="(item, index) in items"
        :key="index"
        class="mention-item"
        :class="{ 'is-selected': index === selectedIndex }"
        @click="selectItem(index)"
        @mouseenter="selectedIndex = index"
      >
        <span class="mention-avatar">
          {{ item.label.charAt(0).toUpperCase() }}
        </span>
        <span class="mention-label">{{ item.label }}</span>
      </button>
    </template>
    <div v-else class="no-results">
      {{ t('editor.mention.noResults') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFloatingElement } from '@/hooks/use-floating-element'

const props = defineProps<{
  items: any[]
  command: (item: any) => void
  clientRect: (() => DOMRect | null) | null
}>()

const { t } = useI18n()
const selectedIndex = ref(0)

const { style, ref: menuRef } = useFloatingElement(
  true,
  toRef(props, 'clientRect'),
  {
    placement: 'bottom-start',
    offset: 0,
    zIndex: 9999,
  }
)

watch(() => props.items, () => {
  selectedIndex.value = 0
})

const onKeyDown = ({ event }: { event: KeyboardEvent }) => {
  if (event.key === 'ArrowUp') {
    upHandler()
    return true
  }

  if (event.key === 'ArrowDown') {
    downHandler()
    return true
  }

  if (event.key === 'Enter') {
    enterHandler()
    return true
  }

  return false
}

const upHandler = () => {
  selectedIndex.value = ((selectedIndex.value + props.items.length) - 1) % props.items.length
}

const downHandler = () => {
  selectedIndex.value = (selectedIndex.value + 1) % props.items.length
}

const enterHandler = () => {
  selectItem(selectedIndex.value)
}

const selectItem = (index: number) => {
  const item = props.items[index]
  if (item) {
    props.command({ id: item.id, label: item.label })
  }
}

defineExpose({
  onKeyDown,
})
</script>

<style scoped>
.mention-list {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 8px;
  box-shadow: var(--app-shadow-popover);
  overflow: hidden;
  max-height: 240px;
  width: 200px;
  padding: 4px;
  z-index: 9999;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  cursor: pointer;
  border-radius: 4px;
  color: var(--app-text-primary);
}

.mention-item.is-selected, .mention-item:hover {
  background: var(--app-surface-hover);
}

.mention-avatar {
  width: 20px;
  height: 20px;
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
}

.mention-label {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.no-results {
  padding: 8px;
  text-align: center;
  font-size: 13px;
  color: var(--app-text-muted);
}
</style>
