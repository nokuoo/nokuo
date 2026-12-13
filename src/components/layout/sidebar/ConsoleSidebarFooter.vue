<template>
  <div class="sidebar-footer">
    <button
      type="button"
      class="sidebar-ai-button"
      :class="{ 'is-ready': canUseAi }"
      :aria-label="t('aiAssistant.sidebarTitle')"
      :title="aiTooltip"
      @click="emit('open-ai-assistant')"
    >
      <span class="sidebar-ai-icon-wrap">
        <Sparkles :size="15" />
        <span class="sidebar-ai-dot" :class="{ 'is-ready': canUseAi }" />
      </span>
      <span v-if="!props.collapsed" class="sidebar-ai-copy">
        <span class="sidebar-ai-label">{{ t('aiAssistant.sidebarTitle') }}</span>
        <span class="sidebar-ai-status" :class="{ 'is-ready': canUseAi }">
          {{ canUseAi ? t('aiAssistant.sidebarReady') : t('aiAssistant.sidebarSetup') }}
        </span>
      </span>
    </button>

    <button
      type="button"
      class="sidebar-settings-button"
      :aria-label="t('sidebar.settings')"
      :title="t('sidebar.settings')"
      @click="emit('open-settings')"
    >
      <Settings :size="15" />
      <span v-if="!props.collapsed">{{ t('sidebar.settings') }}</span>
    </button>

    <div class="sidebar-account-row">
      <div class="sidebar-settings-action">
        <AccountMenu
          :collapsed="props.collapsed"
          :show-lock-action="false"
        />
      </div>
      <button
        v-if="props.showFallbackLock"
        type="button"
        class="sidebar-lock-fallback"
        :aria-label="t('sidebar.lockVault')"
        :title="t('sidebar.lockVault')"
        @click="emit('lock-vault')"
      >
        <Lock :size="14" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock, Settings, Sparkles } from 'lucide-vue-next'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import AccountMenu from '../AccountMenu.vue'

const props = withDefaults(defineProps<{
  collapsed?: boolean
  showFallbackLock?: boolean
}>(), {
  collapsed: false,
  showFallbackLock: false,
})

const emit = defineEmits<{
  (e: 'open-settings'): void
  (e: 'open-ai-assistant'): void
  (e: 'lock-vault'): void
}>()

const { t } = useI18n()
const { canUseAi, defaultProvider } = useAiProviders()

const aiTooltip = computed(() => {
  if (canUseAi.value && defaultProvider.value) {
    return `${t('aiAssistant.sidebarTitle')} · ${defaultProvider.value.name} (${defaultProvider.value.model})`
  }
  return `${t('aiAssistant.sidebarTitle')} · ${t('aiAssistant.sidebarSetup')}`
})
</script>

<style scoped>
.sidebar-footer {
  display: grid;
  grid-template-columns: 1fr;
  gap: 3px;
  padding: 10px;
  border-top: 1px solid var(--app-border-soft);
  flex-shrink: 0;
}

.sidebar-settings-button,
.sidebar-ai-button {
  width: 100%;
  min-height: 33px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 9px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-base);
  font-weight: 500;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.sidebar-settings-button:hover,
.sidebar-ai-button:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.sidebar-settings-button:focus-visible,
.sidebar-ai-button:focus-visible,
.sidebar-lock-fallback:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 1px;
}

.sidebar-ai-button {
  color: var(--app-text-primary);
}

.sidebar-ai-icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--app-text-secondary);
  flex-shrink: 0;
}

.sidebar-ai-dot {
  position: absolute;
  top: -2px;
  right: -3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--app-text-placeholder);
  border: 1px solid var(--app-surface-muted);
}

.sidebar-ai-dot.is-ready {
  background: var(--app-success);
}

.sidebar-ai-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.sidebar-ai-label {
  font-weight: 500;
}

.sidebar-ai-status {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.sidebar-ai-status.is-ready {
  color: var(--app-text-muted);
}

.sidebar-account-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.sidebar-settings-action {
  min-width: 0;
  flex: 1 1 auto;
}

.sidebar-lock-fallback {
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast), border-color var(--app-motion-fast);
}

.sidebar-lock-fallback:hover {
  background: var(--app-danger-soft);
  border-color: color-mix(in srgb, var(--app-danger) 28%, transparent);
  color: var(--app-danger);
}

:global(.console-sidebar.collapsed) .sidebar-account-row {
  flex-direction: column;
}

:global(.console-sidebar.collapsed) .sidebar-settings-action,
:global(.console-sidebar.collapsed) .sidebar-lock-fallback {
  width: 100%;
}

:global(.console-sidebar.collapsed) .sidebar-footer {
  padding: 10px 8px;
}

:global(.console-sidebar.collapsed) .sidebar-settings-button,
:global(.console-sidebar.collapsed) .sidebar-ai-button {
  justify-content: center;
  padding: 0;
}
</style>
