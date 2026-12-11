<template>
  <Teleport to="body">
    <div v-if="modelValue" class="notes-drawer-layer" @click.self="close">
      <aside class="notes-drawer" role="dialog" aria-modal="true" :aria-label="title">
        <header class="notes-drawer-header">
          <div class="notes-drawer-heading">
            <span v-if="kicker" class="notes-drawer-kicker">{{ kicker }}</span>
            <h2 class="notes-drawer-title">{{ title }}</h2>
          </div>
          <button
            class="notes-drawer-close"
            type="button"
            :title="t('devWorkspace.notes.close')"
            :aria-label="t('devWorkspace.notes.close')"
            @click="close"
          >
            <X :size="16" />
          </button>
        </header>

        <div class="notes-drawer-body">
          <NotesEditor
            :key="docId"
            :model-value="notes"
            :doc-id="docId"
            :persist="persist"
            :placeholder="placeholder"
          />
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import NotesEditor from './NotesEditor.vue'

withDefaults(defineProps<{
  modelValue: boolean
  title: string
  kicker?: string
  docId: string
  /** 说明内容（Tiptap JSON） */
  notes: string
  persist: (value: string) => Promise<void> | void
  placeholder?: string
}>(), {
  kicker: '',
  placeholder: '',
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const { t } = useI18n()

function close() {
  emit('update:modelValue', false)
}
</script>

<style scoped>
.notes-drawer-layer {
  position: fixed;
  inset: 0;
  z-index: 1970;
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--app-overlay) 46%, transparent);
}

.notes-drawer {
  width: min(880px, calc(100vw - 48px));
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--app-border);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-modal);
  color: var(--app-text-primary);
}

.notes-drawer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: var(--app-space-4) var(--app-space-5) 14px;
  border-bottom: 1px solid var(--app-border-soft);
}

.notes-drawer-heading {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.notes-drawer-kicker {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.notes-drawer-title {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  font-weight: 700;
  line-height: 1.25;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.notes-drawer-close {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.notes-drawer-close:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
  border-color: var(--app-border);
}

.notes-drawer-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: var(--app-space-4) var(--app-space-5) var(--app-space-5);
  overflow: hidden;
}

.notes-drawer-body :deep(.notes-editor) {
  flex: 1;
  min-height: 0;
  grid-template-rows: auto 1fr;
}

.notes-drawer-body :deep(.notes-editor-content) {
  min-height: 0;
  overflow-y: auto;
}

@media (max-width: 680px) {
  .notes-drawer {
    width: 100vw;
  }
}
</style>
