<template>
  <div>
    <div
      ref="listRef"
      class="workspace-card-list"
      :class="[`workspace-card-list--${layout}`, { 'workspace-card-list--virtual': virtualized }]"
      :style="virtualized ? { height: `${virtualizer.getTotalSize()}px` } : undefined"
    >
      <div
        v-for="{ row, index, top } in renderedRows"
        :key="row.key"
        :ref="virtualized ? measureRow : undefined"
        class="workspace-card-row"
        :class="{ 'workspace-card-row--section-start': row.sectionStart }"
        :data-index="index"
        :style="top === null ? undefined : { top: `${top}px` }"
        @focusin="focusedRowKey = row.key"
        @focusout="handleFocusOut($event, row.key)"
      >
        <slot v-for="item in row.items" :key="item.id" :item="item" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/vue-virtual'
import type { ConfigItem } from '@/stores/devWorkspace'

const props = defineProps<{
  groups: ConfigItem[][]
  layout: 'grid' | 'list'
  scrollElement: HTMLElement | null
  precedingElements: (HTMLElement | null)[]
}>()

interface CardRow {
  key: string
  items: ConfigItem[]
  sectionStart: boolean
}

const listRef = ref<HTMLElement | null>(null)
const columnCount = ref(1)
const rowGap = ref(6)
const scrollMargin = ref(0)
const focusedRowKey = ref<string | null>(null)

const rows = computed(() => {
  const result: CardRow[] = []
  const columns = props.layout === 'grid' ? columnCount.value : 1
  for (const items of props.groups) {
    for (let start = 0; start < items.length; start += columns) {
      const rowItems = items.slice(start, start + columns)
      result.push({
        key: JSON.stringify([props.layout, ...rowItems.map((item) => item.id)]),
        items: rowItems,
        sectionStart: start === 0 && result.length > 0,
      })
    }
  }
  return result
})

const virtualized = computed(() => rows.value.length > 16)
const virtualizer = useVirtualizer<HTMLElement, HTMLElement>(computed(() => {
  const currentRows = rows.value
  const focusedIndex = focusedRowKey.value === null
    ? -1
    : currentRows.findIndex((row) => row.key === focusedRowKey.value)
  const estimatedHeight = props.layout === 'grid' ? 180 : 48

  return {
    count: currentRows.length,
    enabled: virtualized.value,
    getScrollElement: () => props.scrollElement,
    getItemKey: (index) => currentRows[index].key,
    estimateSize: (index) => estimatedHeight + (currentRows[index].sectionStart ? 8 : 0),
    gap: rowGap.value,
    scrollMargin: scrollMargin.value,
    initialRect: { width: 0, height: 600 },
    overscan: 4,
    rangeExtractor: (range) => {
      const visible = defaultRangeExtractor(range)
      // 保留键盘正在操作的卡片，即使它被滚出视口。
      if (focusedIndex !== -1 && !visible.includes(focusedIndex)) {
        visible.push(focusedIndex)
        visible.sort((a, b) => a - b)
      }
      return visible
    },
  }
}))

const renderedRows = computed(() => {
  const currentRows = rows.value
  if (!virtualized.value) return currentRows.map((row, index) => ({ row, index, top: null }))

  return virtualizer.value.getVirtualItems().map(({ index, start }) => ({
    row: currentRows[index],
    index,
    top: start - scrollMargin.value,
  }))
})

function measureRow(element: Element | ComponentPublicInstance | null) {
  virtualizer.value.measureElement(element instanceof HTMLElement ? element : null)
}

function handleFocusOut(event: FocusEvent, key: string) {
  const target = event.relatedTarget
  if (focusedRowKey.value === key && !(target instanceof Node && (event.currentTarget as HTMLElement).contains(target))) {
    focusedRowKey.value = null
  }
}

watch([listRef, () => props.scrollElement, () => props.precedingElements, () => props.layout], ([list, scroll, preceding], _, onCleanup) => {
  if (!list || !scroll) return

  const updateGeometry = () => {
    const style = getComputedStyle(list)
    const listRect = list.getBoundingClientRect()
    const gap = Number.parseFloat(style.rowGap) || 0
    const minWidth = style.getPropertyValue('--workspace-card-column-width').trim()
    rowGap.value = gap
    columnCount.value = minWidth.endsWith('px')
      ? Math.max(1, Math.floor((listRect.width + gap) / (Number.parseFloat(minWidth) + gap)))
      : 1
    scrollMargin.value = Math.round(listRect.top - scroll.getBoundingClientRect().top + scroll.scrollTop - scroll.clientTop)
  }

  updateGeometry()
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateGeometry) : null
  observer?.observe(scroll)
  for (const element of preceding) {
    if (element) observer?.observe(element)
  }
  window.addEventListener('resize', updateGeometry)
  onCleanup(() => {
    observer?.disconnect()
    window.removeEventListener('resize', updateGeometry)
  })
}, { flush: 'post' })
</script>

<style scoped>
.workspace-card-list {
  position: relative;
  display: flex;
  flex-direction: column;
  row-gap: var(--app-space-15);
}

.workspace-card-list--grid {
  --workspace-card-column-width: 280px;
  row-gap: var(--app-space-3);
}

.workspace-card-list--grid .workspace-card-row {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--workspace-card-column-width)), 1fr));
  column-gap: var(--app-space-3);
  align-items: stretch;
}

.workspace-card-row--section-start {
  padding-top: calc(14px - var(--app-space-15));
}

.workspace-card-list--virtual {
  overflow-anchor: none;
}

.workspace-card-list--virtual .workspace-card-row {
  position: absolute;
  inset-inline: 0;
}

@container workspace (max-width: 1380px) {
  .workspace-card-list--grid {
    --workspace-card-column-width: 260px;
  }
}

@container workspace (max-width: 620px) {
  .workspace-card-list--grid {
    --workspace-card-column-width: 244px;
  }
}
</style>
