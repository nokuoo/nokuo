<template>
  <div class="table-grid-wrapper" @mouseleave="onMouseLeave">
    <div class="tiptap-table-grid" style="--tt-table-columns: 10">
      <div
        v-for="index in 100"
        :key="index"
        class="tiptap-button tiptap-table-grid-cell"
        data-size="small"
        :class="{ selected: isSelected(getRow(index), getCol(index)) }"
        @mouseover="onCellHover(getRow(index), getCol(index))"
        @click="onCellClick(getRow(index), getCol(index))"
      />
    </div>
    
    <div class="tiptap-table-size-indicator">
      <div class="tiptap-table-size-indicator-item">
        <TableColumnIcon class="tiptap-table-column-icon" />
        <span class="tiptap-table-size-indicator-text">{{ cols }}</span>
      </div>
      
      <span class="tiptap-table-size-indicator-delimiter">x</span>
      
      <div class="tiptap-table-size-indicator-item">
        <TableRowIcon class="tiptap-table-row-icon" />
        <span class="tiptap-table-size-indicator-text">{{ rows }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { 
  Table as TableRowIcon, // Usually rows are horizontal lines, looks like Table icon
  Columns as TableColumnIcon 
} from 'lucide-vue-next'
import './table-grid-selector.scss'

const props = defineProps<{
  hoveredCell: { row: number; col: number } | null
}>()

const emit = defineEmits<{
  (e: 'cell-hover', row: number, col: number): void
  (e: 'cell-click', row: number, col: number): void
  (e: 'mouse-leave'): void
}>()

const rows = computed(() => (props.hoveredCell?.row ?? -1) + 1)
const cols = computed(() => (props.hoveredCell?.col ?? -1) + 1)

const getRow = (index: number) => Math.floor((index - 1) / 10)
const getCol = (index: number) => (index - 1) % 10

const isSelected = (row: number, col: number) => {
  if (!props.hoveredCell) return false
  return row <= props.hoveredCell.row && col <= props.hoveredCell.col
}

const onCellHover = (row: number, col: number) => {
  emit('cell-hover', row, col)
}

const onCellClick = (row: number, col: number) => {
  emit('cell-click', row, col)
}

const onMouseLeave = () => {
  emit('mouse-leave')
}
</script>

<style scoped>
.table-grid-wrapper {
  padding: 8px;
}
</style>
