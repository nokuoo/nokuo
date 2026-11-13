<template>
  <Teleport to="body">
    <div v-if="modelValue" class="workspace-preview-layer" @click.self="close">
      <aside class="workspace-preview-drawer" role="dialog" aria-modal="true" :aria-label="drawerTitle">
        <header class="drawer-header">
          <div class="drawer-title-block">
            <span class="drawer-kicker">{{ drawerKicker }}</span>
            <h2>{{ drawerTitle }}</h2>
            <p v-if="drawerSubtitle">{{ drawerSubtitle }}</p>
          </div>
          <button class="drawer-close" type="button" :title="t('devWorkspace.previewDrawer.close')" :aria-label="t('devWorkspace.previewDrawer.close')" @click="close">
            <X :size="16" />
          </button>
        </header>

        <div class="drawer-body">
          <template v-if="mode === 'document' && documentFile">
            <div class="drawer-action-row">
              <div class="drawer-meta">
                <FileText :size="15" />
                <span>{{ documentFile.path || documentFile.name }}</span>
              </div>
              <AppButton variant="secondary" size="sm" @click="emit('open-document', documentFile)">
                <ExternalLink :size="14" />
                {{ t('devWorkspace.previewDrawer.openInEditor') }}
              </AppButton>
            </div>

            <div v-if="loading" class="drawer-loading">{{ t('devWorkspace.previewDrawer.loadingDocument') }}</div>
            <TiptapEditor
              v-else
              :model-value="documentContent || ''"
              :editable="false"
              :hide-toolbar="true"
              :vault-adapter="editorVaultAdapter"
              class="drawer-document-preview"
            />
          </template>

          <template v-else-if="mode === 'config' && configItem">
            <ConfigCard
              :item="configItem"
              layout="grid"
              readonly
              default-expanded
              :show-related-docs="false"
              @open-doc="emit('open-related-doc', $event)"
            />
          </template>

          <div v-else class="drawer-empty">{{ t('devWorkspace.previewDrawer.noPreview') }}</div>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink, FileText, X } from 'lucide-vue-next'
import type { FileNode } from '@/stores/files'
import type { ConfigItem } from '@/stores/devWorkspace'
import AppButton from '@/components/ui/button/AppButton.vue'
import { TiptapEditor } from '@nokuo/editor'
import '@nokuo/editor/style.css'
import { createEditorVaultAdapter } from '@/services/editor-vault-adapter'
import ConfigCard from './ConfigCard.vue'
import { getConfigTypeLabel } from './devWorkspaceSchema'

const props = withDefaults(defineProps<{
  modelValue: boolean
  mode: 'document' | 'config' | null
  documentFile?: FileNode | null
  documentContent?: string
  configItem?: ConfigItem | null
  loading?: boolean
  syncStatus?: {
    state: string
    label: string
    title: string
    icon: any
  } | null
}>(), {
  documentFile: null,
  documentContent: '',
  configItem: null,
  loading: false,
  syncStatus: null,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'open-document', file: FileNode): void
  (e: 'open-related-doc', docId: string): void
}>()

const { t } = useI18n()
const editorVaultAdapter = createEditorVaultAdapter(() => props.documentFile?.id || null)
const drawerKicker = computed(() => {
  return props.mode === 'config' ? t('devWorkspace.previewDrawer.relatedConfig') : t('devWorkspace.previewDrawer.relatedDocument')
})
const drawerTitle = computed(() => {
  if (props.mode === 'config') return props.configItem?.name || t('devWorkspace.previewDrawer.configPreview')
  return props.documentFile?.name || t('devWorkspace.previewDrawer.documentPreview')
})
const drawerSubtitle = computed(() => {
  if (props.mode === 'config') return props.configItem?.type ? getConfigTypeLabel(props.configItem.type) : ''
  return props.documentFile?.path || ''
})

function close() {
  emit('update:modelValue', false)
}
</script>

<style scoped>
.workspace-preview-layer {
  position: fixed;
  inset: 0;
  z-index: 1900;
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--app-overlay) 42%, transparent);
}

.workspace-preview-drawer {
  width: min(560px, calc(100vw - 48px));
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--app-border);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-modal);
  color: var(--app-text-primary);
}

.drawer-header {
  min-height: 74px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--app-border-soft);
}

.drawer-title-block {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.drawer-kicker {
  color: var(--app-text-muted);
  font-size: 11px;
  font-weight: 650;
}

.drawer-title-block h2 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: 15px;
  line-height: 1.35;
  font-weight: 650;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-title-block p {
  margin: 0;
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-close {
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.drawer-close:hover {
  border-color: var(--app-border-soft);
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.drawer-body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  display: grid;
  align-content: start;
  gap: 12px;
}

.drawer-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--app-border-soft);
}

.drawer-meta {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--app-text-muted);
  font-size: 12px;
}

.drawer-meta span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-loading,
.drawer-empty {
  padding: 24px;
  border: 1px dashed var(--app-border);
  border-radius: var(--app-radius-lg);
  color: var(--app-text-muted);
  text-align: center;
  font-size: 13px;
}

.drawer-document-preview {
  min-height: 560px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  overflow: hidden;
}

:deep(.drawer-document-preview .editor-scroll-container) {
  background: var(--app-surface);
}

:deep(.drawer-document-preview .editor-layout-wrapper) {
  padding: 18px 0 24px;
}

@media (max-width: 680px) {
  .workspace-preview-drawer {
    width: 100vw;
  }
}
</style>
