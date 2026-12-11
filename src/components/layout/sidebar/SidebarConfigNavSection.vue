<template>
  <section class="sidebar-section">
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
      <BriefcaseBusiness :size="17" />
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
      <component :is="item.icon" :size="17" />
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
const { t } = useI18n()

const activeModule = computed(() => store.currentProjectModule)
const configFeatureDisabled = computed(() => store.currentWorkspaceScope === 'project' && !store.currentProjectId)
const configFeatureDisabledTitle = computed(() => (
  store.currentWorkspaceScope === 'project' ? t('consoleSidebar.selectProjectFirst') : ''
))
const currentConfigItems = computed(() => {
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
  gap: var(--app-space-05);
  padding: var(--app-space-15) 0;
  border-bottom: 1px solid color-mix(in srgb, var(--app-border-soft) 68%, transparent);
}

.sidebar-label {
  padding: 0 10px var(--app-space-1);
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
}

.sidebar-label-row {
  display: flex;
  align-items: center;
  min-width: 0;
  padding: 0 10px var(--app-space-1);
}

.sidebar-label-row .sidebar-label {
  padding: 0;
}

.sidebar-item {
  min-height: 32px;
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
  text-align: left;
  text-decoration: none;
}

.sidebar-button {
  width: 100%;
}

.sidebar-item:hover:not(:disabled),
.sidebar-item.active {
  background: var(--app-surface-selected);
  color: var(--app-text-primary);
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
  min-width: 20px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  padding: 0 6px;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface) 66%, transparent);
  color: var(--app-text-muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--app-surface) 46%, transparent);
}

.sidebar-item:hover:not(:disabled) .sidebar-count-badge {
  border-color: color-mix(in srgb, var(--app-accent) 28%, var(--app-border-strong));
  color: var(--app-text-secondary);
}

.sidebar-item.active .sidebar-count-badge {
  border-color: transparent;
  background: var(--app-accent-strong);
  color: var(--app-text-inverse);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--app-accent-strong) 22%, transparent);
}
</style>
