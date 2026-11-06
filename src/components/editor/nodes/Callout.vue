<template>
  <node-view-wrapper class="callout-wrapper" :class="[`color-${node.attrs.color}`, { 'is-selected': selected }]">
    <div class="callout-container">
      <div class="callout-icon" contenteditable="false">
        <component :is="currentIcon" :size="20" />
      </div>
      <div class="callout-content">
        <node-view-content />
      </div>
      
      <!-- Color Picker Tooltip -->
      <div class="callout-controls" contenteditable="false">
        <div class="color-options">
          <button 
            v-for="(config, colorKey) in colors" 
            :key="colorKey"
            class="color-btn"
            :class="{ active: node.attrs.color === colorKey }"
            :style="{ backgroundColor: config.main }"
            @click="setColor(colorKey)"
            :title="config.label"
          ></button>
          <div class="divider"></div>
          <button class="delete-btn" @click="deleteNode" :title="t('editor.callout.delete')">
            <Trash2 :size="14" />
          </button>
        </div>
      </div>
    </div>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, NodeViewContent, nodeViewProps } from '@tiptap/vue-3'
import { Info, CheckCircle2, AlertTriangle, XCircle, FileText, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

const props = defineProps(nodeViewProps)
const { t } = useI18n()

const colors = computed(() => ({
  blue: { main: 'var(--app-info)', bg: 'var(--app-info-soft)', border: 'color-mix(in srgb, var(--app-info) 16%, var(--app-border-soft))', label: t('editor.callout.info'), icon: Info },
  green: { main: 'var(--app-success)', bg: 'var(--app-success-soft)', border: 'color-mix(in srgb, var(--app-success) 16%, var(--app-border-soft))', label: t('editor.callout.success'), icon: CheckCircle2 },
  yellow: { main: 'var(--app-warning)', bg: 'var(--app-warning-soft)', border: 'color-mix(in srgb, var(--app-warning) 16%, var(--app-border-soft))', label: t('editor.callout.warning'), icon: AlertTriangle },
  red: { main: 'var(--app-danger)', bg: 'var(--app-danger-soft)', border: 'color-mix(in srgb, var(--app-danger) 16%, var(--app-border-soft))', label: t('editor.callout.error'), icon: XCircle },
  gray: { main: 'var(--app-text-muted)', bg: 'var(--app-surface-subtle)', border: 'var(--app-border-soft)', label: t('editor.callout.note'), icon: FileText }
}))

const currentIcon = computed(() => {
  const color = props.node.attrs.color || 'blue'
  return colors.value[color as keyof typeof colors.value]?.icon || Info
})

const setColor = (color: string) => {
  props.updateAttributes({ color })
}

const deleteNode = () => {
  props.deleteNode()
}
</script>

<style scoped>
.callout-wrapper {
  margin: 1rem 0;
  position: relative;
}

.callout-container {
  display: flex;
  padding: 14px 14px 14px 12px;
  border-radius: 10px;
  position: relative;
  transition: all 0.2s ease;
  border: 1px solid var(--app-border-soft);
}

.callout-icon {
  margin-right: 12px;
  display: flex;
  align-items: flex-start;
  padding-top: 2px;
  user-select: none;
}

.callout-content {
  flex: 1;
  min-width: 0;
}

/* Controls - shown on hover/select */
.callout-controls {
  position: absolute;
  top: -30px;
  right: 0;
  background: var(--app-surface-elevated);
  border-radius: 8px;
  box-shadow: var(--app-shadow-popover);
  padding: 4px;
  display: none;
  z-index: 10;
  border: 1px solid var(--app-border);
}

.callout-wrapper:hover .callout-controls,
.callout-wrapper.is-selected .callout-controls {
  display: block;
}

.color-options {
  display: flex;
  gap: 4px;
  align-items: center;
}

.color-btn {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: transform 0.1s;
  padding: 0;
}

.color-btn:hover {
  transform: scale(1.1);
}

.color-btn.active {
  border-color: var(--app-text-primary);
}

.divider {
  width: 1px;
  height: 16px;
  background: var(--app-border-soft);
  margin: 0 4px;
}

.delete-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border: none;
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  border-radius: 4px;
}

.delete-btn:hover {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

/* Color Variants */
.callout-wrapper.color-blue .callout-container {
  background-color: color-mix(in srgb, var(--app-info-soft) 60%, var(--app-surface));
  border-color: color-mix(in srgb, var(--app-info) 18%, var(--app-border-soft));
}
.callout-wrapper.color-blue .callout-icon { color: var(--app-info); }

.callout-wrapper.color-green .callout-container {
  background-color: color-mix(in srgb, var(--app-success-soft) 60%, var(--app-surface));
  border-color: color-mix(in srgb, var(--app-success) 18%, var(--app-border-soft));
}
.callout-wrapper.color-green .callout-icon { color: var(--app-success); }

.callout-wrapper.color-yellow .callout-container {
  background-color: color-mix(in srgb, var(--app-warning-soft) 60%, var(--app-surface));
  border-color: color-mix(in srgb, var(--app-warning) 18%, var(--app-border-soft));
}
.callout-wrapper.color-yellow .callout-icon { color: var(--app-warning); }

.callout-wrapper.color-red .callout-container {
  background-color: color-mix(in srgb, var(--app-danger-soft) 60%, var(--app-surface));
  border-color: color-mix(in srgb, var(--app-danger) 18%, var(--app-border-soft));
}
.callout-wrapper.color-red .callout-icon { color: var(--app-danger); }

.callout-wrapper.color-gray .callout-container {
  background-color: color-mix(in srgb, var(--app-surface-subtle) 64%, var(--app-surface));
  border-color: var(--app-border-soft);
}
.callout-wrapper.color-gray .callout-icon { color: var(--app-text-muted); }

/* Override default paragraph margins inside callout */
:deep(.callout-content p) {
  margin: 0;
}
:deep(.callout-content p + p) {
  margin-top: 0.5em;
}
</style>
