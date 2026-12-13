<template>
  <section class="sidebar-section" :class="{ collapsed: props.collapsed }">
    <div v-if="!props.collapsed" class="sidebar-label-row">
      <div class="sidebar-label">{{ t('consoleSidebar.configGroup') }}</div>
    </div>
    <button
      type="button"
      class="sidebar-item sidebar-button"
      :class="{ active: (route.path === '/dev-workspace' || route.path === '/dev-workspace-preview') && activeModule === 'all' }"
      :disabled="configFeatureDisabled"
      :title="configFeatureDisabled ? configFeatureDisabledTitle : t('consoleSidebar.allConfigs')"
      @click="openProjectModule('all')"
    >
      <BriefcaseBusiness :size="16" class="sidebar-item-icon" />
      <span v-if="!props.collapsed" class="sidebar-item-label">{{ t('consoleSidebar.allConfigs') }}</span>
      <span v-if="!props.collapsed && totalConfigCount > 0" class="sidebar-count-badge">
        {{ totalConfigCount }}
      </span>
    </button>
    <button
      v-for="item in configFeatureItems"
      :key="item.id"
      type="button"
      class="sidebar-item sidebar-button"
      :class="{ active: (route.path.startsWith('/dev-workspace/module') || route.path === '/dev-workspace-preview') && activeModule === item.module }"
      :disabled="configFeatureDisabled"
      :title="configFeatureDisabled ? configFeatureDisabledTitle : item.label"
      @click="openProjectModule(item.module)"
    >
      <component :is="item.icon" :size="16" class="sidebar-item-icon" />
      <span v-if="!props.collapsed" class="sidebar-item-label">{{ item.label }}</span>
      <span v-if="!props.collapsed && getConfigModuleCount(item.module) > 0" class="sidebar-count-badge">
        {{ getConfigModuleCount(item.module) }}
      </span>
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { BriefcaseBusiness } from 'lucide-vue-next'
import { useDevWorkspaceStore, type ProjectModuleView } from '@/stores/devWorkspace'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { getConfigCategories } from '@/components/features/dev-workspace/templates'
import { MODULE_PICKER_CATEGORY_ICONS } from '@/components/features/dev-workspace/module-picker-config'

const props = withDefaults(defineProps<{
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const route = useRoute()
const router = useRouter()
const store = useDevWorkspaceStore()
const teamWorkspace = useTeamWorkspaceStore()
const { t } = useI18n()

const isTeamScope = computed(() => teamWorkspace.isTeamScopeActive)
const activeModule = computed(() => isTeamScope.value ? teamWorkspace.currentModule : store.currentProjectModule)
const configFeatureDisabled = computed(() =>
  isTeamScope.value
    ? !teamWorkspace.context
    : store.currentWorkspaceScope === 'project' && !store.currentProjectId)
const configFeatureDisabledTitle = computed(() => {
  if (isTeamScope.value) return t('team.selectTeamFirst')
  return store.currentWorkspaceScope === 'project' ? t('consoleSidebar.selectProjectFirst') : ''
})
const currentConfigItems = computed(() => {
  if (isTeamScope.value) {
    if (teamWorkspace.currentProjectId === null) return teamWorkspace.data.sharedItems
    return teamWorkspace.data.projectItems[teamWorkspace.currentProjectId] || []
  }

  if (store.currentWorkspaceScope === 'personal') {
    return store.workspaceData?.personalItems || []
  }

  if (!store.currentProjectId) {
    return []
  }

  return store.workspaceData?.projectItems[store.currentProjectId] || []
})
const configModuleCounts = computed(() => currentConfigItems.value.reduce<Record<string, number>>((acc, item) => {
  acc[item.categoryId] = (acc[item.categoryId] || 0) + 1
  return acc
}, {}))
const totalConfigCount = computed(() => currentConfigItems.value.length)

const configFeatureItems = computed(() => getConfigCategories().map((category) => ({
  id: category.id,
  label: category.name,
  module: category.id as ProjectModuleView,
  icon: MODULE_PICKER_CATEGORY_ICONS[category.id],
})))

function openProjectModule(module: ProjectModuleView) {
  if (configFeatureDisabled.value) return
  if (isTeamScope.value) {
    teamWorkspace.setCurrentModule(module)
    void router.push(module === 'all' ? '/dev-workspace' : `/dev-workspace/module/${module}`)
    return
  }
  store.setCurrentProjectModule(module)
  if (store.isMemoryPreview) {
    void router.push({ path: '/dev-workspace-preview', query: module === 'all' ? {} : { module } })
  } else {
    void router.push(module === 'all' ? '/dev-workspace' : `/dev-workspace/module/${module}`)
  }
}

function getConfigModuleCount(module: ProjectModuleView) {
  return configModuleCounts.value[module] || 0
}
</script>

<style scoped>
.sidebar-section {
  display: grid;
  gap: 2px;
  padding: 8px 0;
  border-bottom: 1px solid var(--app-border-soft);
}

.sidebar-section.collapsed .sidebar-item {
  justify-content: center;
  padding-left: 0;
  padding-right: 0;
}

.sidebar-label-row {
  display: flex;
  align-items: center;
  min-width: 0;
  padding: 2px 10px 6px;
}

.sidebar-label {
  padding: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 650;
  letter-spacing: 0.01em;
}

.sidebar-item {
  min-height: 33px;
  display: flex;
  align-items: center;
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
  text-align: left;
  text-decoration: none;
  transition: background var(--app-motion-fast), color var(--app-motion-fast), box-shadow var(--app-motion-fast);
}

.sidebar-item-icon {
  flex-shrink: 0;
  color: currentColor;
}

.sidebar-button {
  width: 100%;
}

.sidebar-item:hover:not(:disabled) {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.sidebar-item.active:not(:disabled) {
  background: var(--app-surface);
  color: var(--app-text-primary);
  font-weight: 600;
  box-shadow: var(--app-shadow-card), inset 0 0 0 1px var(--app-border-soft);
}

.sidebar-item.active:not(:disabled) .sidebar-item-icon {
  color: var(--workspace-accent-ink);
}

:global([data-theme="dark"]) .sidebar-item.active:not(:disabled) {
  background: var(--app-surface-hover);
  box-shadow: inset 0 0 0 1px var(--app-border);
}

.sidebar-item:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: -2px;
}

.sidebar-item:disabled {
  cursor: not-allowed;
  opacity: 0.46;
}

.sidebar-item-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-count-badge {
  min-width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  padding: 0 5px;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;
}

.sidebar-item:hover:not(:disabled) .sidebar-count-badge {
  color: var(--app-text-secondary);
}

.sidebar-item.active .sidebar-count-badge {
  color: var(--workspace-accent-ink);
}
</style>
