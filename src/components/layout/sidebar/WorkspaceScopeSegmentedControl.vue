<template>
  <div
    class="workspace-scope-segmented"
    :class="{ 'is-collapsed': collapsed }"
    role="group"
    :aria-label="t('consoleSidebar.scopeGroupLabel')"
  >
    <span
      v-if="!collapsed"
      class="workspace-scope-segmented__thumb"
      :class="{ 'is-personal': modelValue === 'personal' }"
      aria-hidden="true"
    />
    <button
      type="button"
      class="workspace-scope-segmented__option"
      :class="{ active: modelValue === 'project' }"
      :aria-pressed="modelValue === 'project'"
      :aria-label="collapsed ? t('consoleSidebar.projectSpace') : undefined"
      :title="t('consoleSidebar.switchToProjectSpace')"
      @click="emitChange('project')"
    >
      <BriefcaseBusiness :size="collapsed ? 16 : 14" />
      <span v-if="!collapsed">{{ t('consoleSidebar.projectSpace') }}</span>
    </button>
    <button
      type="button"
      class="workspace-scope-segmented__option"
      :class="{ active: modelValue === 'personal' }"
      :aria-pressed="modelValue === 'personal'"
      :aria-label="collapsed ? t('consoleSidebar.personalSpace') : undefined"
      :title="t('consoleSidebar.switchToPersonalSpace')"
      @click="emitChange('personal')"
    >
      <UserRound :size="collapsed ? 16 : 14" />
      <span v-if="!collapsed">{{ t('consoleSidebar.personalSpace') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { BriefcaseBusiness, UserRound } from 'lucide-vue-next'
import type { WorkspaceScope } from '@/stores/devWorkspace'

const props = withDefaults(defineProps<{
  modelValue: WorkspaceScope
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const emit = defineEmits<{
  (e: 'change', scope: WorkspaceScope): void
}>()

const { t } = useI18n()

function emitChange(scope: WorkspaceScope) {
  if (props.modelValue === scope) return
  emit('change', scope)
}
</script>

<style scoped>
.workspace-scope-segmented {
  position: relative;
  width: 100%;
  min-height: 36px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  padding: 3px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 82%, transparent);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-muted);
}

.workspace-scope-segmented__thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: calc((100% - 6px) / 2);
  height: calc(100% - 6px);
  border-radius: calc(var(--app-radius-lg) - 3px);
  background: var(--app-accent);
  transition: transform var(--app-motion-fast);
}

.workspace-scope-segmented__thumb.is-personal {
  transform: translateX(100%);
}

.workspace-scope-segmented__option {
  position: relative;
  z-index: 1;
  min-width: 0;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 8px;
  border: 0;
  border-radius: calc(var(--app-radius-lg) - 4px);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  transition: color var(--app-motion-fast), background var(--app-motion-fast);
}

.workspace-scope-segmented__option.active {
  color: var(--app-text-inverse);
}

.workspace-scope-segmented__option:hover:not(:disabled):not(.active) {
  background: color-mix(in srgb, var(--app-surface-hover) 70%, transparent);
  color: var(--app-text-primary);
}

.workspace-scope-segmented__option:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.workspace-scope-segmented__option:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 2px;
}

.workspace-scope-segmented.is-collapsed {
  min-height: 72px;
  grid-template-columns: 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-muted);
}

.workspace-scope-segmented.is-collapsed .workspace-scope-segmented__option {
  width: 100%;
  height: 30px;
  padding: 0;
}

.workspace-scope-segmented.is-collapsed .workspace-scope-segmented__option.active {
  background: var(--app-accent);
}
</style>
