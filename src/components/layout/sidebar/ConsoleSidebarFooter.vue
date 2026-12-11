<template>
  <div class="sidebar-footer">
    <button
      type="button"
      class="sidebar-settings-button"
      :aria-label="t('sidebar.settings')"
      :title="t('sidebar.settings')"
      @click="emit('open-settings')"
    >
      <Settings :size="16" />
      <span v-if="!props.collapsed">{{ t('sidebar.settings') }}</span>
    </button>
    <div class="sidebar-settings-action">
      <AccountMenu
        :collapsed="props.collapsed"
        :show-lock-action="false"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Settings } from 'lucide-vue-next'
import AccountMenu from '../AccountMenu.vue'

const props = withDefaults(defineProps<{
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const emit = defineEmits<{
  (e: 'open-settings'): void
}>()

const { t } = useI18n()
</script>

<style scoped>
.sidebar-footer {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--app-space-1);
  padding: var(--app-space-3);
  border-top: 1px solid var(--app-border-soft);
  flex-shrink: 0;
}

/* 设置独立常驻一行：未登录时没有账号弹层，也必须能直接进入设置 */
.sidebar-settings-button {
  width: 100%;
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: var(--app-space-2);
  padding: 0 10px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-base);
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.sidebar-settings-button:hover {
  background: var(--app-surface-selected);
  color: var(--app-text-primary);
}

.sidebar-settings-button:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 2px;
}

.sidebar-settings-action {
  min-width: 0;
  flex: 1 1 auto;
}

:global(.console-sidebar.collapsed) .sidebar-settings-action {
  width: 100%;
}

:global(.console-sidebar.collapsed) .sidebar-footer {
  padding: var(--app-space-3) var(--app-space-2);
}

:global(.console-sidebar.collapsed) .sidebar-settings-button {
  justify-content: center;
  padding: 0;
}
</style>
