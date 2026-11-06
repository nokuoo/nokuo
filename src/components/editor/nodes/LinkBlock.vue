<template>
  <node-view-wrapper class="link-block-wrapper" :class="{ 'is-selected': selected }">
    <div class="link-card">
      <div class="link-icon">
        <Link2Icon :size="20" />
      </div>
      <div class="link-content">
        <div v-if="!isEditing" @click="startEditing" class="link-display">
          <div class="link-title">{{ node.attrs.title || $t('toolbar.untitledLink') }}</div>
          <div class="link-url">{{ node.attrs.url || $t('common.clickToSetUrl') }}</div>
          <div v-if="node.attrs.description" class="link-desc">{{ node.attrs.description }}</div>
        </div>
        <div v-else class="link-editor">
          <input 
            v-model="editForm.title" 
            :placeholder="$t('common.title')" 
            class="edit-input title"
            @keydown.enter.prevent="save"
            ref="titleInputRef"
          />
          <input 
            v-model="editForm.url" 
            :placeholder="$t('common.url') + ' (https://...)'" 
            class="edit-input url"
            @keydown.enter.prevent="save"
          />
          <input 
            v-model="editForm.description" 
            :placeholder="$t('common.description')" 
            class="edit-input desc"
            @keydown.enter.prevent="save"
          />
          <div class="edit-actions">
            <button @click="save" class="btn-save">{{ $t('common.save') }}</button>
            <button @click="cancel" class="btn-cancel">{{ $t('common.cancel') }}</button>
          </div>
        </div>
      </div>
      
      <!-- Actions (Visible on Hover/Select) -->
      <div v-if="!isEditing" class="link-actions">
         <button @click="openUrl" class="action-btn" :title="$t('common.openLink')" v-if="node.attrs.url">
           <ExternalLinkIcon :size="14" />
         </button>
         <button @click="startEditing" class="action-btn" :title="$t('common.edit')">
           <Edit2Icon :size="14" />
         </button>
      </div>
    </div>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import { Link2 as Link2Icon, ExternalLink as ExternalLinkIcon, Edit2 as Edit2Icon } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

const props = defineProps(nodeViewProps)
const { t } = useI18n()

const editForm = ref({
  title: '',
  url: '',
  description: ''
})
const isEditing = ref(false)
const titleInputRef = ref<HTMLInputElement | null>(null)

onMounted(() => {
  syncForm()
})

function syncForm() {
  editForm.value = {
    title: props.node.attrs.title ?? '',
    url: props.node.attrs.url ?? '',
    description: props.node.attrs.description ?? ''
  }
}

async function startEditing() {
  syncForm()
  isEditing.value = true
  await nextTick()
  titleInputRef.value?.focus()
}

function save() {
  props.updateAttributes({
    title: editForm.value.title,
    url: editForm.value.url,
    description: editForm.value.description
  })
  isEditing.value = false
}

function cancel() {
  syncForm()
  isEditing.value = false
}

function openUrl() {
  if (props.node.attrs.url) {
    window.open(props.node.attrs.url, '_blank')
  }
}
</script>

<style scoped>
.link-block-wrapper {
  margin: 0.75rem 0;
  user-select: none;
}

.link-card {
  display: flex;
  align-items: center;
  padding: 10px 14px;
  border: 1px solid var(--tt-border-color, #e0e0e0);
  border-radius: 8px;
  background: var(--tt-bg-color, #fff);
  transition: all 0.2s ease;
  width: 100%;
  max-width: 600px;
  gap: 12px;
  position: relative;
}

.link-block-wrapper.is-selected .link-card {
  border-color: var(--app-border-strong);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.link-card:hover {
  background: var(--tt-gray-light-50, #fcfcfc);
  border-color: var(--tt-gray-light-300, #d0d0d0);
}

.link-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: var(--tt-gray-light-100, #f5f5f5);
  border-radius: 6px;
  color: var(--tt-gray-light-500, #666);
  flex-shrink: 0;
}

.link-content {
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.link-display {
  cursor: pointer;
}

.link-title {
  font-weight: 600;
  color: var(--tt-theme-text, #333);
  font-size: 15px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 2px;
}

.link-url {
  font-size: 13px;
  color: var(--tt-gray-light-500, #888);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.link-desc {
  font-size: 13px;
  color: var(--tt-gray-light-600, #666);
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Actions */
.link-actions {
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.2s;
}

.link-card:hover .link-actions,
.link-block-wrapper.is-selected .link-actions {
  opacity: 1;
}

.action-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--tt-gray-light-500, #666);
  cursor: pointer;
}

.action-btn:hover {
  background: var(--tt-gray-light-200, #eee);
  color: var(--tt-theme-text, #333);
}

/* Editor Mode */
.link-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.edit-input {
  display: block;
  width: 100%;
  border: 1px solid var(--tt-border-color, #e0e0e0);
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 14px;
  background: var(--tt-bg-color, #fff);
  color: var(--tt-theme-text);
}

.edit-input:focus {
  border-color: var(--app-border-strong);
  outline: none;
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.edit-input.title { font-weight: 600; }
.edit-input.url { font-family: monospace; font-size: 13px; color: var(--tt-gray-light-600); }

.edit-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.btn-save, .btn-cancel {
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  border: 1px solid transparent;
  font-weight: 500;
}

.btn-save {
  background: var(--tt-theme-text, #333);
  color: #fff;
}

.btn-save:hover {
  background: #000;
}

.btn-cancel {
  background: var(--tt-gray-light-100, #f5f5f5);
  color: var(--tt-gray-light-600, #666);
}

.btn-cancel:hover {
  background: var(--tt-gray-light-200, #e0e0e0);
}
</style>
