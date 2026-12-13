<template>
  <div class="ps-panel" data-window-drag-ignore="true" @mousedown.stop>
    <div class="ps-head">
      <strong>{{ t('projectManager.switcher.dialogTitle') }}</strong>
      <button
        type="button"
        class="ps-close"
        :aria-label="t('common.close')"
        :title="t('common.close')"
        @click="emit('close')"
      >
        <X :size="14" />
      </button>
    </div>

    <div class="ps-search">
      <Search :size="14" class="ps-search-icon" />
      <Input v-model="searchQuery" :placeholder="t('projectManager.switcher.searchPlaceholder')" />
    </div>

    <AppEmptyState
      v-if="filteredProjects.length === 0"
      :description="emptyText"
      class="ps-empty"
    />

    <div v-else class="ps-content">
      <section v-if="recentProjects.length > 0" class="ps-section">
        <div class="ps-section-title">{{ t('projectManager.switcher.recentProjects') }}</div>
        <div class="ps-list">
          <button
            v-for="project in recentProjects"
            :key="project.id"
            class="ps-item"
            type="button"
            :disabled="project.archived || project.id === currentProjectId"
            :class="{
              current: project.id === currentProjectId,
              archived: project.archived,
            }"
            @click="selectProject(project.id)"
          >
            <BriefcaseBusiness :size="14" class="ps-item-icon" />
            <span class="ps-item-name">{{ project.name }}</span>
            <span v-if="project.id === currentProjectId" class="ps-current-badge">
              {{ t('projectManager.switcher.current') }}
            </span>
            <span
              class="ps-meta__count"
              :title="t('projectManager.switcher.itemCount', { count: getProjectItemCount(project.id) })"
              :aria-label="t('projectManager.switcher.itemCount', { count: getProjectItemCount(project.id) })"
            >{{ getProjectItemCount(project.id) }}</span>
          </button>
        </div>
      </section>

      <section v-if="allProjects.length > 0" class="ps-section">
        <div class="ps-section-head">
          <span class="ps-section-title">{{ t('projectManager.switcher.allProjects') }}</span>
          <button type="button" class="ps-sort-button">
            {{ t('projectManager.switcher.sortByName') }}
            <ChevronDown :size="12" />
          </button>
        </div>
        <div class="ps-list">
          <button
            v-for="project in allProjects"
            :key="project.id"
            class="ps-item"
            type="button"
            :disabled="project.archived || project.id === currentProjectId"
            :class="{
              current: project.id === currentProjectId,
              archived: project.archived,
            }"
            @click="selectProject(project.id)"
          >
            <BriefcaseBusiness :size="14" class="ps-item-icon" />
            <span class="ps-item-name">{{ project.name }}</span>
            <span
              v-if="project.archived"
              class="ps-archived-badge"
            >
              {{ t('projectManager.switcher.archived') }}
            </span>
            <span v-if="project.id === currentProjectId" class="ps-current-badge">
              {{ t('projectManager.switcher.current') }}
            </span>
            <span
              class="ps-meta__count"
              :title="t('projectManager.switcher.itemCount', { count: getProjectItemCount(project.id) })"
              :aria-label="t('projectManager.switcher.itemCount', { count: getProjectItemCount(project.id) })"
            >{{ getProjectItemCount(project.id) }}</span>
          </button>
        </div>
      </section>
    </div>

    <div class="ps-footer">
      <AppButton type="button" variant="ghost" size="sm" @click="openProjectManager">
        <Settings2 :size="14" />
        <span>{{ t('projectManager.switcher.manageProjects') }}</span>
      </AppButton>
      <AppButton type="button" variant="secondary" size="sm" class="ps-add-btn" @click="openProjectManagerCreate">
        <Plus :size="14" />
        <span>{{ t('projectManager.switcher.addProject') }}</span>
      </AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BriefcaseBusiness, ChevronDown, Plus, Search, Settings2, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import { Input } from '@/components/ui/input'
import { useDevWorkspaceStore, type Project } from '@/stores/devWorkspace'

const emit = defineEmits<{
  (e: 'close'): void
}>()

const store = useDevWorkspaceStore()
const router = useRouter()
const OPEN_PROJECT_MANAGER_CREATE_EVENT = 'nokuo-open-project-manager-create'
const { t } = useI18n()

const searchQuery = ref('')

const currentProjectId = computed(() => store.currentProjectId)
const filteredProjects = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()

  return [...store.projects]
    .filter((project) => !query || [project.name, project.affiliation, ...project.tags].some((value) => value.toLowerCase().includes(query)))
    .sort((a, b) => {
      if (a.id === currentProjectId.value) return -1
      if (b.id === currentProjectId.value) return 1
      if (a.archived !== b.archived) return a.archived ? 1 : -1
      return a.name.localeCompare(b.name, 'zh-CN')
    })
})

const recentProjects = computed(() => {
  if (searchQuery.value.trim()) return []
  const projectsById = new Map(store.projects.map((project) => [project.id, project]))
  return store.recentProjectIds
    .map((id) => projectsById.get(id))
    .filter((project): project is Project => !!project)
    .slice(0, 3)
})

// 「最近项目」分组已经展示过的项目不再在「全部项目」里重复出现
const allProjects = computed(() => {
  const recentIds = new Set(recentProjects.value.map((project) => project.id))
  return filteredProjects.value.filter((project) => !recentIds.has(project.id))
})

const emptyText = computed(() => {
  if (searchQuery.value.trim()) return t('projectManager.switcher.noMatchedProject')
  if (store.projects.length === 0) return t('projectManager.switcher.noProjects')
  return t('projectManager.switcher.noVisibleProject')
})

watch(
  () => store.currentProjectId,
  () => {
    searchQuery.value = ''
  },
)

function getProjectItemCount(projectId: string) {
  return store.workspaceData?.projectItems[projectId]?.length || 0
}

async function selectProject(projectId: string) {
  searchQuery.value = ''
  emit('close')

  if (projectId === store.currentProjectId) {
    return
  }

  try {
    await store.setCurrentProject(projectId)
    await router.push('/dev-workspace')
  } catch (error) {
    console.error(t('projectManager.switcher.switchFailed'), error)
  }
}

function openProjectManagerCreate() {
  searchQuery.value = ''
  emit('close')
  window.dispatchEvent(new CustomEvent(OPEN_PROJECT_MANAGER_CREATE_EVENT))
}

function openProjectManager() {
  searchQuery.value = ''
  emit('close')
  void router.push('/projects')
}
</script>

<style scoped>
.ps-panel {
  width: min(292px, calc(100vw - 24px));
  display: grid;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover);
}

.ps-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
}

.ps-head strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 700;
}

.ps-close {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.ps-close:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.ps-search {
  position: relative;
  display: flex;
  align-items: center;
}

.ps-search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--app-text-muted);
  pointer-events: none;
}

.ps-search :deep(.app-input-shell) {
  width: 100%;
}

.ps-search :deep(.app-input) {
  min-height: 30px;
  font-size: var(--app-font-sm);
}

.ps-search :deep(input) {
  padding-left: 30px;
}

.ps-content {
  display: grid;
  gap: var(--app-space-3);
  max-height: min(48vh, 380px);
  overflow-y: auto;
  padding-right: 2px;
}

.ps-section {
  display: grid;
  gap: var(--app-space-15);
}

.ps-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}

.ps-section-title {
  color: var(--app-text-primary);
  font-size: var(--app-font-xs);
  font-weight: 700;
}

.ps-sort-button {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-xs);
}

.ps-list {
  display: grid;
  gap: 1px;
}

.ps-item {
  width: 100%;
  min-height: 34px;
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--app-space-2);
  padding: 0 9px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-secondary);
  text-align: left;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
  cursor: pointer;
}

.ps-item:hover:not(:disabled),
.ps-item.current {
  background: color-mix(in srgb, var(--app-accent-soft) 72%, transparent);
  color: var(--app-text-primary);
}

.ps-item:disabled {
  cursor: default;
}

.ps-item.archived {
  opacity: 0.68;
}

.ps-item-icon {
  color: currentColor;
}

.ps-item-name {
  min-width: 0;
  overflow: hidden;
  color: inherit;
  font-size: var(--app-font-sm);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ps-current-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--app-radius-sm);
  background: var(--app-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-2xs);
  font-weight: 700;
  white-space: nowrap;
}

.ps-archived-badge {
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  white-space: nowrap;
}

.ps-meta__count {
  justify-self: end;
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ps-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border-soft);
}

.ps-footer .app-button {
  gap: 5px;
  font-size: var(--app-font-sm);
}

.ps-add-btn {
  flex-shrink: 0;
}

.ps-empty {
  margin: 2px 0 0;
}

@media (max-width: 720px) {
  .ps-panel {
    width: min(92vw, 360px);
  }
}
</style>
