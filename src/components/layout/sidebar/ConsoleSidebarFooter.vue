<template>
  <div class="sidebar-footer">
    <div class="sidebar-settings-action">
      <AccountMenu
        :collapsed="props.collapsed"
        :show-lock-action="false"
        @open-settings="emit('open-settings')"
      />
    </div>
    <button
      type="button"
      class="sidebar-lock-button"
      :aria-label="t('sidebar.lockVault')"
      :title="t('sidebar.lockVault')"
      @click="emit('lock-vault')"
    >
      <Lock :size="16" />
      <span v-if="!props.collapsed">{{ t('sidebar.lockVault') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'
import AccountMenu from '../AccountMenu.vue'

const props = withDefaults(defineProps<{
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const emit = defineEmits<{
  (e: 'open-settings'): void
  (e: 'lock-vault'): void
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

.sidebar-settings-action {
  min-width: 0;
  flex: 1 1 auto;
}

.sidebar-lock-button {
  width: 100%;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: var(--app-space-2);
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  /* 低频破坏性操作：默认中性色，悬停才呈现危险色，避免抢占视觉注意力 */
  color: var(--app-text-muted);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-base);
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.sidebar-lock-button:hover {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.sidebar-lock-button:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 2px;
}

:global(.console-sidebar.collapsed) .sidebar-settings-action {
  width: 100%;
}

:global(.console-sidebar.collapsed) .sidebar-footer {
  padding: var(--app-space-3) var(--app-space-2);
}

:global(.console-sidebar.collapsed) .sidebar-lock-button {
  justify-content: center;
  padding: 0;
}
</style>
