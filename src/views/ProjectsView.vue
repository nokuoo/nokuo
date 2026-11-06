<template>
  <div class="projects-page">
    <header class="projects-header">
      <div class="projects-meta">
        <span class="projects-summary__count">
          {{ t('devWorkspace.projectsPage.count', { count: filteredProjects.length }) }}
        </span>
        <span v-if="searchQuery.trim()" class="projects-summary__hint">
          {{ t('devWorkspace.projectsPage.searching') }}
        </span>
      </div>

      <div class="projects-toolbar">
        <div class="projects-search">
          <Search :size="14" class="projects-search-icon" />
          <Input
            v-model="searchQuery"
            :placeholder="t('devWorkspace.projectsPage.searchPlaceholder')"
          />
        </div>
        <AppButton variant="primary" @click="openCreate">
          {{ t('devWorkspace.projectsPage.addProject') }}
        </AppButton>
      </div>
    </header>

    <AppEmptyState
      v-if="filteredProjects.length === 0"
      :description="emptyText"
      class="projects-empty"
    />

    <section v-else class="projects-workspace">
      <div class="projects-grid">
        <article
          v-for="project in filteredProjects"
          :key="project.id"
          class="project-card"
          :class="{ active: selectedProject?.id === project.id, archived: project.archived }"
          role="button"
          tabindex="0"
          @click="selectProject(project.id)"
          @keydown.enter.prevent="selectProject(project.id)"
          @keydown.space.prevent="selectProject(project.id)"
        >
          <div class="project-card__head">
            <div class="project-card__title-row">
              <strong class="project-card__title">{{ project.name }}</strong>
              <span v-if="project.id === store.currentProjectId" class="project-card__badge">
                {{ t('devWorkspace.projectManager.switcher.current') }}
              </span>
              <span v-if="project.archived" class="project-card__badge muted">
                {{ t('devWorkspace.projectManager.switcher.archived') }}
              </span>
            </div>
          </div>

          <div class="project-card__meta">
            <span>{{ getProjectTypeLabel(project.projectType) }}</span>
            <span v-if="project.affiliation">{{ project.affiliation }}</span>
          </div>

          <p class="project-card__desc">
            {{ project.description || t('devWorkspace.projectManager.projectDescriptionPlaceholder') }}
          </p>

          <footer class="project-card__footer">
            <span class="project-card__stats">
              {{ t('devWorkspace.projectManager.list.projectStats', {
                configCount: getProjectItemCount(project.id),
                docCount: getProjectDocCount(project.id),
              }) }}
            </span>
            <button
              type="button"
              class="project-card__edit"
              @click.stop="openEdit(project)"
            >
              {{ t('common.edit') }}
            </button>
          </footer>
        </article>
      </div>

      <ProjectDetailPanel
        :project="selectedProject"
        :empty-description="t('devWorkspace.projectManager.empty.selectProject')"
        :description-placeholder="t('devWorkspace.projectManager.projectDescriptionPlaceholder')"
        :owner-label="projectOwnerLabel"
        :project-type-label="selectedProject ? getProjectTypeLabel(selectedProject.projectType) : '-'"
        :config-count="selectedProjectItems.length"
        :related-doc-count="relatedDocs.length"
        :secret-item-count="secretItemCount"
        :module-stats="moduleStats"
        :related-docs="relatedDocs"
        :stats-labels="{
          configs: t('devWorkspace.projectManager.stats.configs'),
          relatedDocs: t('devWorkspace.projectManager.stats.relatedDocs'),
          secrets: t('devWorkspace.projectManager.stats.secrets'),
          projectType: t('devWorkspace.projectManager.stats.projectType'),
        }"
        :panel-labels="{
          quickActions: t('devWorkspace.projectManager.panels.quickActions'),
          relatedDocs: t('devWorkspace.projectManager.panels.relatedDocs'),
          manage: t('devWorkspace.projectManager.panels.manage'),
        }"
        :action-labels="{
          configOverview: t('devWorkspace.projectManager.buttons.configOverview'),
          knowledgeCenter: t('devWorkspace.projectManager.buttons.knowledgeCenter'),
          unlink: t('devWorkspace.projectManager.buttons.unlink'),
          archive: t('devWorkspace.projectManager.actions.archive'),
          restore: t('devWorkspace.projectManager.actions.restore'),
          delete: t('devWorkspace.projectManager.actions.delete'),
        }"
        :empty-labels="{
          projectNoConfigs: t('devWorkspace.projectManager.empty.projectNoConfigs'),
          noRelatedDocs: t('devWorkspace.projectManager.empty.noRelatedDocs'),
        }"
        :relation-labels="{
          ...relationLabels,
          projectLinked: t('devWorkspace.projectManager.relations.projectLinked'),
        }"
        :common-labels="{ edit: t('common.edit') }"
        @open-config-overview="openConfigOverview"
        @open-module="openModule"
        @open-knowledge-center="goKnowledgeCenter"
        @open-document="openDocument"
        @unlink-doc="handleUnlinkDoc"
        @edit-project="openEdit"
        @toggle-archive="toggleArchive"
        @delete-project="deleteProject"
      />
    </section>

    <CreateWorkspaceEntryModal
      v-model="entryVisible"
      :mode="entryMode"
      :initial-name="editingProject?.name"
      :initial-affiliation="editingProject?.affiliation"
      :initial-description="editingProject?.description"
      @create-project="handleCreateProject"
      @rename-project="handleRenameProject"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import { Input } from '@/components/ui/input'
import CreateWorkspaceEntryModal from '@/components/features/dev-workspace/CreateWorkspaceEntryModal.vue'
import { getProjectModuleLabels, hasSecretContent } from '@/components/features/dev-workspace/devWorkspaceSchema'
import ProjectDetailPanel from '@/components/features/projects/ProjectDetailPanel.vue'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { notificationService } from '@/services/notification-service'
import { useFilesStore, type FileNode } from '@/stores/files'
import {
  useDevWorkspaceStore,
  type ConfigType,
  type Project,
  type ProjectDocumentRelationType,
  type ProjectType,
} from '@/stores/devWorkspace'

const store = useDevWorkspaceStore()
const filesStore = useFilesStore()
const router = useRouter()
const { t } = useI18n()

const searchQuery = ref('')
const entryVisible = ref(false)
const entryMode = ref<'project' | 'rename-project'>('project')
const editingProjectId = ref<string | null>(null)
const selectedProjectId = ref<string | null>(store.currentProjectId || null)

const projectTypeLabels = computed<Record<ProjectType, string>>(() => ({
  personal: t('devWorkspace.projectManager.projectTypes.personal'),
  client: t('devWorkspace.projectManager.projectTypes.client'),
  learning: t('devWorkspace.projectManager.projectTypes.learning'),
  internal: t('devWorkspace.projectManager.projectTypes.internal'),
  opensource: t('devWorkspace.projectManager.projectTypes.opensource'),
  other: t('devWorkspace.projectManager.projectTypes.other'),
}))

const filteredProjects = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()

  return [...store.projects]
    .filter((project) => {
      if (!query) return true
      return [project.name, project.affiliation, project.description, ...project.tags]
        .some((value) => value.toLowerCase().includes(query))
    })
    .sort((a, b) => {
      if (a.archived !== b.archived) return a.archived ? 1 : -1
      return a.name.localeCompare(b.name, 'zh-CN')
    })
})

const editingProject = computed<Project | null>(() => {
  if (!editingProjectId.value) return null
  return store.projects.find((project) => project.id === editingProjectId.value) || null
})
const selectedProject = computed<Project | null>(() => {
  if (!selectedProjectId.value) return null
  return store.projects.find((project) => project.id === selectedProjectId.value) || null
})
const selectedProjectItems = computed(() => (
  selectedProject.value ? store.workspaceData?.projectItems[selectedProject.value.id] || [] : []
))
const projectOwnerLabel = computed(() => {
  if (!selectedProject.value) return ''
  return selectedProject.value.affiliation || getProjectTypeLabel(selectedProject.value.projectType)
})
const secretItemCount = computed(() => selectedProjectItems.value.filter(hasSecretContent).length)
const moduleStats = computed(() => {
  const counts = selectedProjectItems.value.reduce<Record<string, number>>((acc, item) => {
    acc[item.type] = (acc[item.type] || 0) + 1
    return acc
  }, {})

  return Object.entries(getProjectModuleLabels())
    .map(([type, label]) => ({
      type: type as ConfigType,
      label: t(`devWorkspace.projectManager.modules.${type}` as any) || label,
      count: counts[type] || 0,
    }))
    .filter((item) => item.count > 0)
})
const relationLabels = computed<Record<ProjectDocumentRelationType, string>>(() => ({
  spec: t('devWorkspace.projectManager.relations.spec'),
  api: t('devWorkspace.projectManager.relations.api'),
  deploy: t('devWorkspace.projectManager.relations.deploy'),
  note: t('devWorkspace.projectManager.relations.note'),
  meeting: t('devWorkspace.projectManager.relations.meeting'),
  other: t('devWorkspace.projectManager.relations.other'),
}))
const relatedDocs = computed(() => {
  if (!selectedProject.value) return []
  return store.getProjectDocumentLinks(selectedProject.value.id)
    .map((link) => {
      const file = filesStore.getNodeById(link.documentId)
      if (!file || file.type !== 'file' || file.deletedAt) return null
      return { link, file }
    })
    .filter((entry): entry is { link: NonNullable<typeof entry>['link']; file: FileNode } => !!entry)
})

const emptyText = computed(() => {
  if (searchQuery.value.trim()) return t('devWorkspace.projectsPage.noMatch')
  return t('devWorkspace.projectsPage.empty')
})

watch(filteredProjects, (projects) => {
  if (selectedProject.value) return
  selectedProjectId.value = projects[0]?.id || null
}, { immediate: true })

function getProjectTypeLabel(projectType: ProjectType) {
  return projectTypeLabels.value[projectType] || t('devWorkspace.projectManager.projectTypes.uncategorized')
}

function getProjectItemCount(projectId: string) {
  return store.workspaceData?.projectItems[projectId]?.length || 0
}

function getProjectDocCount(projectId: string) {
  return store.getProjectDocumentLinks(projectId).length
}

function selectProject(projectId: string) {
  selectedProjectId.value = projectId
}

function openCreate() {
  editingProjectId.value = null
  entryMode.value = 'project'
  entryVisible.value = true
}

function openEdit(project: Project) {
  editingProjectId.value = project.id
  entryMode.value = 'rename-project'
  entryVisible.value = true
}

async function handleCreateProject(payload: { name: string; affiliation: string; description?: string }) {
  const project = await store.addProject(crypto.randomUUID(), payload.name, {
    affiliation: payload.affiliation,
    description: payload.description || '',
  })
  if (project?.id) {
    selectedProjectId.value = project.id
    await store.setCurrentProject(project.id)
  }
}

async function handleRenameProject(payload: { name: string; affiliation: string; description?: string }) {
  if (!editingProject.value) return
  await store.updateProject(editingProject.value.id, {
    name: payload.name,
    affiliation: payload.affiliation,
    description: payload.description || '',
  })
}

async function openConfigOverview() {
  if (!selectedProject.value) return
  await store.setCurrentProject(selectedProject.value.id)
  store.setCurrentProjectModule('all')
  void router.push('/dev-workspace')
}

async function openModule(type: ConfigType) {
  if (!selectedProject.value) return
  await store.setCurrentProject(selectedProject.value.id)
  store.setCurrentProjectModule(type)
  void router.push(`/dev-workspace/module/${type}`)
}

function goKnowledgeCenter() {
  void router.push('/docs/notes')
}

async function openDocument(file: FileNode) {
  await filesStore.setCurrentFile(file)
  void router.push('/docs/notes')
}

async function handleUnlinkDoc(linkId: string) {
  await store.deleteProjectDocumentLink(linkId)
}

async function toggleArchive(project: Project) {
  const willArchive = !project.archived
  await store.updateProject(project.id, { archived: willArchive })
  notificationService.success(willArchive
    ? t('devWorkspace.projectManager.notifications.projectArchived')
    : t('devWorkspace.projectManager.notifications.projectRestored'))
}

async function deleteProject(project: Project) {
  const confirmed = await confirmDialogService.confirm({
    title: t('devWorkspace.projectManager.confirm.deleteProjectTitle'),
    message: t('devWorkspace.projectManager.confirm.deleteProjectMessage', { name: project.name }),
    tone: 'danger',
    confirmLabel: t('devWorkspace.projectManager.actions.delete'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return

  await store.deleteProject(project.id)
  selectedProjectId.value = store.currentProjectId || filteredProjects.value[0]?.id || null
  notificationService.success(t('devWorkspace.projectManager.notifications.projectDeleted'))
}
</script>

<style scoped>
.projects-page {
  width: 100%;
  min-width: 0;
  min-height: 100%;
  display: grid;
  align-content: start;
  gap: 14px;
  padding: 14px;
  background: var(--app-bg);
}

.projects-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 16px 18px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
  box-shadow: none;
}

.projects-meta {
  min-width: 0;
  display: grid;
  gap: 4px;
}

.projects-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  margin-left: auto;
}

.projects-search {
  position: relative;
  width: min(420px, 46vw);
  display: flex;
  align-items: center;
}

.projects-search-icon {
  position: absolute;
  left: 11px;
  z-index: 1;
  color: var(--app-text-muted);
  pointer-events: none;
}

.projects-search :deep(.app-input) {
  width: 100%;
}

.projects-search :deep(input) {
  padding-left: 30px;
}

.projects-summary__count {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 700;
}

.projects-summary__hint {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.projects-workspace {
  display: grid;
  grid-template-columns: minmax(360px, 1fr) minmax(340px, 420px);
  align-items: start;
  gap: var(--app-space-3);
}

.projects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  align-items: stretch;
  gap: var(--app-space-3);
}

.project-card {
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  gap: var(--app-space-2);
  min-height: 188px;
  padding: var(--app-space-3);
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
  box-shadow: none;
  cursor: pointer;
  transition: transform var(--app-motion-fast), border-color var(--app-motion-fast), box-shadow var(--app-motion-fast);
}

.project-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--app-accent) 22%, var(--app-border-soft));
  box-shadow: var(--app-shadow-sm);
}

.project-card.active {
  border-color: color-mix(in srgb, var(--app-accent) 42%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-accent-soft) 28%, var(--app-surface));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--app-accent) 14%, transparent);
}

.project-card.archived {
  opacity: 0.68;
}

.project-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.project-card__title-row {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.project-card__title {
  min-width: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 700;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-card__badge {
  display: inline-flex;
  align-items: center;
  min-height: 18px;
  padding: 0 7px;
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-accent) 12%, var(--app-surface));
  color: var(--app-accent);
  font-size: var(--app-font-2xs);
  font-weight: 700;
  line-height: 1;
}

.project-card__badge.muted {
  background: color-mix(in srgb, var(--app-text-muted) 10%, var(--app-surface));
  color: var(--app-text-muted);
}

.project-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.project-card__meta span + span::before {
  content: '·';
  margin-right: 8px;
  color: var(--app-text-placeholder);
}

.project-card__desc {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  line-height: 1.5;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.project-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.project-card__stats {
  min-width: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-card__edit {
  border: 0;
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface) 84%, var(--app-accent-soft));
  color: var(--app-accent);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 700;
  padding: 7px 12px;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
}

.project-card__edit:hover {
  background: var(--app-accent);
  color: var(--app-text-inverse);
}

@media (max-width: 720px) {
  .projects-page {
    padding: 16px;
  }

  .projects-header,
  .projects-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .projects-search {
    width: 100%;
  }

  .projects-workspace,
  .projects-grid {
    grid-template-columns: 1fr;
  }
}
</style>
