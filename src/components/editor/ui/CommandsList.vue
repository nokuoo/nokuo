<template>
  <div class="commands-list">
    <div class="scroll-container" ref="scrollContainerRef">
      <template v-if="orderedItems.length">
        <template v-for="(item, index) in orderedItems" :key="item.title + index">
          <div
            v-if="shouldShowDivider(item, index)"
            class="group-divider"
          ></div>
          <div
            v-if="shouldShowGroupTitle(item, index)"
            class="group-title"
          >{{ $t(item.group) }}</div>
          <button
            class="list-item"
            :class="{ 'is-selected': index === selectedIndex }"
            @click="selectItem(item)"
            @mouseenter="selectedIndex = index"
          >
            <span class="list-icon">
              <component :is="item.badge" v-if="item.badge" :size="15" stroke-width="1.5" />
            </span>
            <div class="list-content">
              <span class="list-label">{{ item.title }}</span>
              <span class="list-desc" v-if="item.subtext">{{ item.subtext }}</span>
            </div>
          </button>
        </template>
      </template>
      <div class="no-result" v-else>
        {{ $t('commands.noResult') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue'

type CommandItem = {
  title: string
  group: string
  badge?: any
  subtext?: string
}

const props = defineProps<{
  items: CommandItem[]
  command: (item: CommandItem) => void
}>()

const selectedIndex = ref(0)

const groupOrder = [
  'commands.groups.basic',
  'commands.groups.text',
  'commands.groups.list',
  'commands.groups.media',
  'commands.groups.advanced',
  'commands.groups.other',
]

const orderedItems = computed(() => {
  const map = new Map<string, CommandItem[]>()
  props.items.forEach(item => {
    const g = item.group || 'commands.groups.other'
    if (!map.has(g)) map.set(g, [])
    map.get(g)!.push(item)
  })

  const result: CommandItem[] = []
  groupOrder.forEach(key => {
    if (map.has(key)) {
      result.push(...map.get(key)!)
      map.delete(key)
    }
  })
  map.forEach(items => result.push(...items))
  return result
})

watch(() => props.items, () => {
  selectedIndex.value = 0
})

const shouldShowGroupTitle = (item: CommandItem, index: number) => {
  if (index === 0) return true
  return orderedItems.value[index - 1].group !== item.group
}

const shouldShowDivider = (item: CommandItem, index: number) => {
  if (index === 0) return false
  return orderedItems.value[index - 1].group !== item.group
}

const onKeyDown = ({ event }: { event: KeyboardEvent }) => {
  if (event.key === 'ArrowUp') {
    selectedIndex.value = (selectedIndex.value - 1 + orderedItems.value.length) % orderedItems.value.length
    return true
  }
  if (event.key === 'ArrowDown') {
    selectedIndex.value = (selectedIndex.value + 1) % orderedItems.value.length
    return true
  }
  if (event.key === 'Enter') {
    const item = orderedItems.value[selectedIndex.value]
    if (item) props.command(item)
    return true
  }
  return false
}

const selectItem = (item: CommandItem) => {
  props.command(item)
}

const scrollContainerRef = ref<HTMLElement | null>(null)

watch(selectedIndex, () => {
  nextTick(() => {
    if (!scrollContainerRef.value) return
    const buttons = scrollContainerRef.value.querySelectorAll('.list-item')
    const button = buttons[selectedIndex.value] as HTMLElement | undefined
    if (!button) return

    const containerRect = scrollContainerRef.value.getBoundingClientRect()
    const buttonRect = button.getBoundingClientRect()

    if (buttonRect.bottom > containerRect.bottom) {
      scrollContainerRef.value.scrollTop += buttonRect.bottom - containerRect.bottom + 4
    } else if (buttonRect.top < containerRect.top) {
      scrollContainerRef.value.scrollTop -= containerRect.top - buttonRect.top + 4
    }
  })
})

defineExpose({ onKeyDown })
</script>

<style scoped>
.commands-list {
  display: flex;
  flex-direction: column;
  background: var(--app-surface-elevated);
  border-radius: 10px;
  box-shadow:
    0 4px 24px rgba(0, 0, 0, 0.08),
    0 1px 4px rgba(0, 0, 0, 0.04);
  width: 280px;
  max-height: 340px;
  overflow: hidden;
  border: 1px solid var(--app-border-soft);
  padding: 4px;
}

.scroll-container {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2px 0;
}

.scroll-container::-webkit-scrollbar {
  width: 4px;
}

.scroll-container::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--app-text-muted) 20%, transparent);
  border-radius: 4px;
}

.scroll-container::-webkit-scrollbar-track {
  background: transparent;
}

.group-title {
  padding: 6px 8px 3px;
  font-size: 10.5px;
  color: var(--app-text-muted);
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  user-select: none;
}

.group-divider {
  height: 1px;
  background: var(--app-border-soft);
  margin: 4px 8px 2px;
  opacity: 0.6;
}

.list-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 5px 6px;
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
  gap: 10px;
  transition: background-color 0.12s ease;
  color: var(--app-text-primary);
  outline: none;
}

.list-item.is-selected {
  background: var(--app-surface-hover);
}

.list-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--app-surface-subtle) 60%, transparent);
  color: var(--app-text-secondary);
  flex-shrink: 0;
}

.list-item.is-selected .list-icon {
  background: color-mix(in srgb, var(--app-accent) 10%, var(--app-surface-subtle));
  color: var(--app-accent);
}

.list-content {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.list-label {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  color: var(--app-text-primary);
}

.list-desc {
  font-size: 11px;
  color: var(--app-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
}

.no-result {
  padding: 16px 12px;
  text-align: center;
  color: var(--app-text-muted);
  font-size: 13px;
}
</style>
