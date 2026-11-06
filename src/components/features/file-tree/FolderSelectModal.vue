<template>
  <div v-if="visible" class="modal-mask" @click="handleMaskClick">
    <div class="modal-container" @click.stop>
      <div class="modal-header">
        <h3>{{ title }}</h3>
        <button class="close-btn" @click="close">×</button>
      </div>
      
      <div class="modal-body">
        <div class="folder-tree">
          <!-- 根目录选项 -->
          <div 
            class="tree-node root-node" 
            :class="{ 'is-selected': !selectedId }"
            @click="selectFolder(undefined)"
          >
            <Home class="node-icon" :size="16" />
            <span class="node-name">{{ $t('fileTree.folderSelect.root') }}</span>
          </div>

          <!-- 递归渲染文件夹树 -->
          <FolderTreeItem
            v-for="folder in rootFolders"
            :key="folder.id"
            :node="folder"
            :selected-id="selectedId"
            :disabled-ids="disabledIds"
            :expanded-folders="expandedFolders"
            @select="selectFolder"
            @toggle="toggleFolder"
          />
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="btn btn-default" @click="close">{{ $t('fileTree.folderSelect.cancel') }}</button>
        <button class="btn btn-primary" @click="confirm" :disabled="isConfirmDisabled">{{ $t('fileTree.folderSelect.confirm') }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useFilesStore, type FileNode } from '@/stores/files'
import { useI18n } from 'vue-i18n'
import FolderTreeItem from './FolderTreeItem.vue'
import { Home } from 'lucide-vue-next'

const props = defineProps<{
  visible: boolean
  title: string
  sourceNodeId?: string // 当前操作的源节点ID（用于禁用移动到自己或子节点）
  currentParentId?: string // 当前所在的父节点ID
}>()

const { t } = useI18n()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'confirm', targetId: string | undefined): void
}>()

const filesStore = useFilesStore()
const selectedId = ref<string | undefined>(undefined)
const expandedFolders = ref<Set<string>>(new Set())

// 计算所有根文件夹
const rootFolders = computed(() => {
  return filesStore.fileTree.filter(node => node.type === 'folder')
})

// 计算禁用的ID集合（移动时，不能选自己和子孙节点）
const disabledIds = computed(() => {
  const ids = new Set<string>()
  if (props.sourceNodeId) {
    const addDisabled = (id: string) => {
      ids.add(id)
      const children = filesStore.files.filter(f => f.parentId === id && f.type === 'folder')
      children.forEach(c => addDisabled(c.id))
    }
    addDisabled(props.sourceNodeId)
  }
  return ids
})

// 监听 visible 变化，初始化状态
watch(() => props.visible, (newVal) => {
  if (newVal) {
    selectedId.value = props.currentParentId
    // 自动展开选中的文件夹路径
    if (props.currentParentId) {
      let current = filesStore.getNodeById(props.currentParentId)
      while (current) {
        expandedFolders.value.add(current.id)
        if (current.parentId) {
          current = filesStore.getNodeById(current.parentId)
        } else {
          break
        }
      }
    }
  }
})

const isConfirmDisabled = computed(() => {
  if (props.sourceNodeId) {
    // 移动模式下，如果选中的是当前父节点，也可以认为是“没变”，但允许点确定（不做操作或提示）
    // 如果选中的是自己或子节点（已在 disabledIds 中处理 UI，这里再校验）
    if (selectedId.value && disabledIds.value.has(selectedId.value)) return true
    // 如果选中的就是当前的父目录，虽然移动无效，但通常允许点击确定然后关闭
  }
  return false
})

const selectFolder = (id: string | undefined) => {
  if (id && disabledIds.value.has(id)) return
  selectedId.value = id
}

const toggleFolder = (id: string) => {
  if (expandedFolders.value.has(id)) {
    expandedFolders.value.delete(id)
  } else {
    expandedFolders.value.add(id)
  }
}

const handleMaskClick = () => {
  close()
}

const close = () => {
  emit('update:visible', false)
}

const confirm = () => {
  if (isConfirmDisabled.value) return
  emit('confirm', selectedId.value)
  close()
}
</script>

<style scoped>
.modal-mask {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background-color: var(--app-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.modal-container {
  background: var(--app-surface);
  width: 500px;
  max-width: 90vw;
  max-height: 80vh;
  border-radius: var(--app-radius-lg);
  box-shadow: var(--app-shadow-modal);
  display: flex;
  flex-direction: column;
}

.modal-header {
  padding: 16px 24px;
  border-bottom: 1px solid var(--app-border-soft);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h3 {
  margin: 0;
  font-size: 16px;
  color: var(--app-text-primary);
  font-weight: 500;
}

.close-btn {
  border: none;
  background: none;
  font-size: 20px;
  color: var(--app-text-muted);
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.close-btn:hover {
  color: var(--app-text-primary);
}

.modal-body {
  padding: 16px 24px;
  flex: 1;
  overflow-y: auto;
  min-height: 300px;
}

.modal-footer {
  padding: 16px 24px;
  border-top: 1px solid var(--app-border-soft);
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.btn {
  padding: 6px 16px;
  border-radius: var(--app-radius-md);
  font-size: 14px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.2s;
}

.btn-default {
  background: var(--app-surface);
  border-color: var(--app-border);
  color: var(--app-text-secondary);
}

.btn-default:hover {
  border-color: var(--app-accent);
  color: var(--app-accent);
}

.btn-primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
}

.btn-primary:hover {
  background: var(--app-accent-strong);
}

.btn-primary:disabled {
  background: var(--app-border);
  color: var(--app-text-placeholder);
  cursor: not-allowed;
}

.folder-tree {
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  padding: 8px 0;
}

.tree-node {
  display: flex;
  align-items: center;
  padding: 6px 12px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.tree-node:hover {
  background-color: var(--app-surface-subtle);
}

.tree-node.is-selected {
  background-color: color-mix(in srgb, var(--app-accent-soft) 55%, var(--app-surface-subtle));
  color: var(--app-accent);
}

.node-icon {
  margin-right: 8px;
  color: var(--app-text-muted);
  flex-shrink: 0;
}
</style>