<template>
  <div class="pl-panel" @mousedown.stop>
    <div class="pl-toolbar">
      <div class="pl-search">
        <Search :size="14" class="pl-search-icon" />
        <Input v-model="searchQuery" :placeholder="t('projectManager.linker.searchPlaceholder')" />
      </div>
    </div>

    <AppEmptyState
      v-if="filteredProjects.length === 0"
      :description="emptyText"
      class="pl-empty"
    />

    <div v-else class="pl-list">
      <button
        v-for="project in filteredProjects"
        :key="project.id"
        class="pl-item"
        :class="{ linked: isLinked(project.id) }"
        type="button"
        @click="handleClick(project.id)"
      >
        <div class="pl-item-main">
          <strong>{{ project.name }}</strong>
          <span class="pl-item-meta">
            <span v-if="getProjectAffiliation(project)" class="pl-meta-pill">{{ getProjectAffiliation(project) }}</span>
          <span class="pl-meta-type">{{ typeLabels[project.projectType] || t('projectManager.projectTypes.uncategorized') }}</span>
        </span>
      </div>
      <span v-if="isLinked(project.id)" class="pl-linked-badge">
          {{ t('projectManager.linker.linked') }}
          <span class="pl-unlink" @click.stop="handleUnlink(project.id)">
            <X :size="12" />
          </span>
      </span>
        <span v-else class="pl-link-hint">{{ t('projectManager.linker.link') }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import { Input } from '@/components/ui/input'
import { useDevWorkspaceStore, type Project } from '@/stores/devWorkspace'

const props = defineProps<{
  documentId: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const store = useDevWorkspaceStore()
const { t } = useI18n()

const searchQuery = ref('')

const typeLabels: Record<string, string> = {
  personal: t('projectManager.projectTypes.personal'),
  client: t('projectManager.projectTypes.client'),
  learning: t('projectManager.projectTypes.learning'),
  internal: t('projectManager.projectTypes.internal'),
  opensource: t('projectManager.projectTypes.opensource'),
  other: t('projectManager.projectTypes.other'),
}

const linkedMap = computed(() => {
  const map = new Map<string, string>() // projectId -> linkId
  if (!store.workspaceData) return map
  for (const link of store.workspaceData.projectDocumentLinks) {
    if (link.documentId === props.documentId) {
      map.set(link.projectId, link.id)
    }
  }
  return map
})

const filteredProjects = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return store.projects
    .filter((p) => !p.archived)
    .filter((p) => !query || [p.name, p.affiliation, ...p.tags].some((value) => value.toLowerCase().includes(query)))
    .sort((a, b) => {
      // 已关联的排前面
      const aLinked = linkedMap.value.has(a.id)
      const bLinked = linkedMap.value.has(b.id)
      if (aLinked !== bLinked) return aLinked ? -1 : 1
      return a.name.localeCompare(b.name, 'zh-CN')
    })
})

const emptyText = computed(() => {
  if (searchQuery.value.trim()) return t('projectManager.linker.noMatchedProject')
  if (store.projects.length === 0) return t('projectManager.linker.noProjects')
  return t('projectManager.linker.noVisibleProject')
})

function isLinked(projectId: string) {
  return linkedMap.value.has(projectId)
}

function getProjectAffiliation(project: Project) {
  return project.affiliation
}

async function handleClick(projectId: string) {
  if (isLinked(projectId)) return
  await store.addProjectDocumentLink({
    projectId,
    documentId: props.documentId,
    relationType: 'note',
  })
}

async function handleUnlink(projectId: string) {
  const linkId = linkedMap.value.get(projectId)
  if (linkId) {
    await store.deleteProjectDocumentLink(linkId)
  }
}
</script>

<style scoped>
.pl-panel {
  width: min(340px, calc(100vw - 24px));
  display: grid;
  gap: var(--app-space-15);
  padding: var(--app-space-2);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover);
}

.pl-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pl-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
}

.pl-search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--app-text-muted);
  pointer-events: none;
}

.pl-search :deep(.app-input-shell) {
  width: 100%;
}

.pl-search :deep(.app-input) {
  min-height: var(--app-control-md);
  font-size: var(--app-font-sm);
}

.pl-search :deep(input) {
  padding-left: 28px;
}

.pl-list {
  display: grid;
  gap: 3px;
  max-height: min(40vh, 300px);
  overflow-y: auto;
}

.pl-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: 7px var(--app-space-2);
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
  transition: border-color var(--app-motion-fast), background var(--app-motion-fast);
}

.pl-item:hover {
  background: var(--app-surface-hover);
}

.pl-item-main {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: var(--app-space-05);
}

.pl-item-main strong {
  overflow: hidden;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-item-meta {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  overflow: hidden;
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  white-space: nowrap;
}

.pl-meta-pill {
  display: inline-flex;
  align-items: center;
  min-height: 16px;
  padding: 0 var(--app-space-15);
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-text-muted) 7%, var(--app-surface));
  color: var(--app-text-secondary);
  font-size: var(--app-font-2xs);
  font-weight: 500;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pl-meta-type {
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
}

.pl-linked-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  padding: var(--app-space-05) var(--app-space-2);
  border-radius: var(--app-radius-xs);
  background: color-mix(in srgb, var(--app-accent, #2563eb) 10%, transparent);
  color: var(--app-accent, #2563eb);
  font-size: var(--app-font-2xs);
  font-weight: 650;
  white-space: nowrap;
  flex-shrink: 0;
}

.pl-unlink {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 3px;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
}

.pl-unlink:hover {
  background: color-mix(in srgb, var(--app-danger, #dc2626) 12%, transparent);
  color: var(--app-danger, #dc2626);
}

.pl-link-hint {
  color: var(--app-accent, #2563eb);
  font-size: var(--app-font-xs);
  font-weight: 600;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity 0.12s;
}

.pl-item:hover .pl-link-hint {
  opacity: 1;
}

.pl-empty {
  margin: 2px 0 0;
}

@media (max-width: 720px) {
  .pl-panel {
    width: min(92vw, 380px);
  }
}
</style>
