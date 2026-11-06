<template>
  <div class="conflict-banner" v-if="conflict">
    <div class="conflict-message">
      <AlertTriangle :size="16" class="icon" />
      <span class="conflict-title">{{ t('sync.conflict.title', { path: conflict.filePath }) }}</span>
      <span class="time">({{ new Date(conflict.timestamp).toLocaleTimeString() }})</span>
    </div>
    <div class="conflict-actions">
      <button class="btn btn-save-copy" @click="$emit('resolve', 'save-copy')" :title="t('sync.conflict.saveConflictCopyHint')">
        {{ t('sync.conflict.saveConflictCopy') }}
      </button>
      <button class="btn btn-remote" @click="$emit('resolve', 'remote')" :title="t('sync.conflict.desc')">
        {{ t('sync.conflict.keepRemote') }}
      </button>
      <button class="btn btn-local" @click="$emit('resolve', 'local')" :title="t('sync.conflict.desc')">
        {{ t('sync.conflict.keepLocal') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ConflictData } from '@/stores/sync'
import { AlertTriangle } from 'lucide-vue-next'

defineProps<{
  conflict: ConflictData
}>()

defineEmits<{
  (e: 'resolve', choice: 'local' | 'remote' | 'save-copy'): void
}>()

const { t } = useI18n()
</script>

<style scoped>
.conflict-banner {
  background-color: color-mix(in srgb, var(--app-warning-soft) 74%, var(--app-surface));
  border-bottom: 1px solid color-mix(in srgb, var(--app-warning) 22%, var(--app-border-soft));
  color: var(--app-warning);
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  font-size: var(--app-font-base);
  animation: slideDown 0.3s ease;
  flex-wrap: wrap;
}

.conflict-message {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
  flex-wrap: wrap;
}

.icon {
  color: currentColor;
  flex-shrink: 0;
}

.conflict-title {
  color: var(--app-text-primary);
  font-weight: 600;
}

.time {
  opacity: 0.7;
  font-size: var(--app-font-sm);
}

.conflict-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.btn {
  padding: 6px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  cursor: pointer;
  font-size: var(--app-font-sm);
  font-weight: 600;
  transition: all var(--app-motion-base);
  background: var(--app-surface);
  color: var(--app-text-secondary);
}

.btn-remote {
  border-color: var(--app-border);
}

.btn-remote:hover {
  background-color: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.btn-local {
  background-color: color-mix(in srgb, var(--app-danger-soft) 66%, var(--app-surface));
  color: var(--app-danger);
  border-color: color-mix(in srgb, var(--app-danger) 18%, var(--app-border-soft));
}

.btn-local:hover {
  background-color: color-mix(in srgb, var(--app-danger-soft) 82%, var(--app-surface));
}

.btn-save-copy {
  background-color: color-mix(in srgb, var(--app-info-soft) 72%, var(--app-surface));
  color: var(--app-info);
  border-color: color-mix(in srgb, var(--app-info) 18%, var(--app-border-soft));
}

.btn-save-copy:hover {
  background-color: color-mix(in srgb, var(--app-info-soft) 84%, var(--app-surface));
}

@media (max-width: 900px) {
  .conflict-banner {
    align-items: stretch;
  }

  .conflict-actions {
    width: 100%;
  }
}

@keyframes slideDown {
  from { transform: translateY(-100%); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
</style>
