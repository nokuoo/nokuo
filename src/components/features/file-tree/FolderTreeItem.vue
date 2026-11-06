<template>
  <div class="folder-tree-item">
    <div 
      class="tree-node"
      :class="{ 
        'is-selected': isSelected,
        'is-disabled': isDisabled
      }"
      :style="{ paddingLeft: level * 20 + 12 + 'px' }"
      @click="handleClick"
    >
      <span 
        class="toggle-icon" 
        @click.stop="handleToggle"
        :class="{ 'is-hidden': !hasChildren }"
      >
        <ChevronRight v-if="!isExpanded" :size="14" />
        <ChevronDown v-else :size="14" />
      </span>
      <FolderOpen v-if="isExpanded" class="node-icon" :size="16" />
      <Folder v-else class="node-icon" :size="16" />
      <span class="node-name">{{ node.name }}</span>
    </div>
    
    <div v-if="isExpanded && hasChildren" class="children-container">
      <FolderTreeItem
        v-for="child in childFolders"
        :key="child.id"
        :node="child"
        :level="level + 1"
        :selected-id="selectedId"
        :disabled-ids="disabledIds"
        :expanded-folders="expandedFolders"
        @select="$emit('select', $event)"
        @toggle="$emit('toggle', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { FileNode } from '@/stores/files'
import { ChevronRight, ChevronDown, Folder, FolderOpen } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  node: FileNode
  level?: number
  selectedId?: string
  disabledIds: Set<string>
  expandedFolders: Set<string>
}>(), {
  level: 0
})

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'toggle', id: string): void
}>()

const hasChildren = computed(() => {
  return props.node.children && props.node.children.some(c => c.type === 'folder')
})

const childFolders = computed(() => {
  return props.node.children ? props.node.children.filter(c => c.type === 'folder') : []
})

const isSelected = computed(() => props.node.id === props.selectedId)
const isDisabled = computed(() => props.disabledIds.has(props.node.id))
const isExpanded = computed(() => props.expandedFolders.has(props.node.id))

const handleClick = () => {
  if (isDisabled.value) return
  emit('select', props.node.id)
}

const handleToggle = () => {
  if (hasChildren.value) {
    emit('toggle', props.node.id)
  }
}
</script>

<style scoped>
.tree-node {
  display: flex;
  align-items: center;
  padding: 6px 12px;
  cursor: pointer;
  transition: background-color 0.2s;
  height: var(--tree-row-height);
}

.tree-node:hover {
  background-color: var(--app-surface-subtle);
}

.tree-node.is-selected {
  background-color: color-mix(in srgb, var(--app-accent-soft) 55%, var(--app-surface-subtle));
  color: var(--app-accent);
}

.tree-node.is-disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background-color: transparent;
  color: inherit;
}

.toggle-icon {
  width: var(--tree-row-action-size);
  height: var(--tree-row-action-size);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--app-text-muted);
  margin-right: 4px;
  cursor: pointer;
  flex-shrink: 0;
}

.toggle-icon:hover {
  color: var(--app-text-primary);
}

.toggle-icon.is-hidden {
  visibility: hidden;
}

.node-icon {
  margin-right: 8px;
  color: var(--app-text-muted);
  flex-shrink: 0;
}

.node-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>