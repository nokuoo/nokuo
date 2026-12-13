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
      :style="thumbStyle"
      aria-hidden="true"
    />
    <button
      type="button"
      class="workspace-scope-segmented__option"
      :class="{ active: modelValue === 'project' }"
      :aria-pressed="modelValue === 'project'"
      :aria-label="t('consoleSidebar.projectSpace')"
      :title="t('consoleSidebar.switchToProjectSpace')"
      @click="emitChange('project')"
    >
      <BriefcaseBusiness v-if="collapsed" :size="16" />
      <span v-else>{{ t('consoleSidebar.projectTab') }}</span>
    </button>
    <button
      type="button"
      class="workspace-scope-segmented__option"
      :class="{ active: modelValue === 'personal' }"
      :aria-pressed="modelValue === 'personal'"
      :aria-label="t('consoleSidebar.personalSpace')"
      :title="t('consoleSidebar.switchToPersonalSpace')"
      @click="emitChange('personal')"
    >
      <UserRound v-if="collapsed" :size="16" />
      <span v-else>{{ t('consoleSidebar.personalTab') }}</span>
    </button>
    <button
      type="button"
      class="workspace-scope-segmented__option"
      :class="{ active: modelValue === 'team' }"
      :aria-pressed="modelValue === 'team'"
      :aria-label="collapsed ? t('consoleSidebar.teamSpace') : undefined"
      :title="t('consoleSidebar.switchToTeamSpace')"
      @click="emitChange('team')"
    >
      <UsersRound v-if="collapsed" :size="16" />
      <span v-if="!collapsed">{{ t('consoleSidebar.teamSpace') }}</span>
      <Lock v-if="!collapsed" :size="10" class="workspace-scope-segmented__lock" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BriefcaseBusiness, Lock, UserRound, UsersRound } from 'lucide-vue-next'
import type { WorkspaceUiScope } from '@/types/team-workspace'

const props = withDefaults(defineProps<{
  modelValue: WorkspaceUiScope
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const emit = defineEmits<{
  (e: 'change', scope: WorkspaceUiScope): void
}>()

const { t } = useI18n()

const SCOPE_ORDER: WorkspaceUiScope[] = ['project', 'personal', 'team']
const thumbStyle = computed(() => ({
  transform: `translateX(${SCOPE_ORDER.indexOf(props.modelValue) * 100}%)`,
}))

function emitChange(scope: WorkspaceUiScope) {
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
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
  padding: 3px;
  border: 1px solid var(--workspace-line);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.workspace-scope-segmented__thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  height: calc(100% - 6px);
  border-radius: var(--app-radius-sm);
  background: var(--workspace-action);
  transition: transform var(--app-motion-fast);
}

.workspace-scope-segmented__option {
  position: relative;
  z-index: 1;
  min-width: 0;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 2px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  transition: color var(--app-motion-fast), background var(--app-motion-fast);
}

.workspace-scope-segmented__lock {
  opacity: 0.55;
}

.workspace-scope-segmented__option.active {
  color: #fff;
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
  outline: 2px solid var(--workspace-accent-ink);
  outline-offset: 2px;
}

.workspace-scope-segmented.is-collapsed {
  min-height: 104px;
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
  background: var(--workspace-action);
}
</style>
