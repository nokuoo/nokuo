<template>
  <div class="emoji-suggestion-menu" :style="style" ref="menuRef">
    <div class="emoji-list">
      <template v-if="items.length">
        <button
          v-for="(item, index) in items"
          :key="index"
          class="emoji-item"
          :class="{ 'is-selected': index === selectedIndex }"
          @click="selectItem(index)"
          @mouseenter="selectedIndex = index"
        >
          <img
            v-if="item.fallbackImage"
            :src="item.fallbackImage"
            class="emoji-img"
            loading="lazy"
          />
          <span v-else class="emoji-char">{{ item.emoji }}</span>
          <span class="emoji-name">:{{ item.name }}:</span>
        </button>
      </template>
      <div v-else class="no-results">
        {{ t('editor.emoji.noResults') }}
      </div>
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
    props.command(item)
  }
}

defineExpose({
  onKeyDown,
})
</script>

<style scoped>
.emoji-suggestion-menu {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 8px;
  box-shadow: var(--app-shadow-popover);
  overflow: hidden;
  max-height: 240px;
  width: 200px;
  padding: 4px;
}

.emoji-list {
  background: var(--app-surface-elevated);
  border-radius: 0.5rem;
  box-shadow: var(--app-shadow-popover);
  border: 1px solid var(--app-border);
  padding: 0.5rem;
  width: 18rem;
  max-height: 20rem;
  overflow-y: auto;
  z-index: 9999;
}

.emoji-item {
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

.emoji-item.is-selected, .emoji-item:hover {
  background: var(--app-surface-hover);
}

.emoji-char {
  font-size: 18px;
  line-height: 1;
}

.emoji-img {
  width: 18px;
  height: 18px;
  object-fit: contain;
}

.emoji-name {
  font-size: 13px;
  color: var(--app-text-secondary);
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
