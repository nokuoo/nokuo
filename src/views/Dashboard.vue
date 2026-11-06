<template>
  <div class="dashboard-page">
    <div class="dashboard-content">
    <section class="stats-strip">
      <div class="stat-chip">
        <Briefcase :size="15" class="stat-chip-icon" />
        <span>{{ t('devWorkspace.dashboard.stats.projects') }}</span>
        <strong>{{ projectCount }}</strong>
      </div>
      <div class="stat-chip">
        <Settings2 :size="15" class="stat-chip-icon" />
        <span>{{ t('devWorkspace.dashboard.stats.configs') }}</span>
        <strong>{{ configCount }}</strong>
      </div>
      <div class="stat-chip">
        <FileText :size="15" class="stat-chip-icon" />
        <span>{{ t('devWorkspace.dashboard.stats.documents') }}</span>
        <strong>{{ documentCount }}</strong>
      </div>
      <div class="stat-chip">
        <AlertCircle :size="15" class="stat-chip-icon" />
        <span>{{ t('devWorkspace.dashboard.stats.pending') }}</span>
        <strong :class="{ 'has-pending': pendingCount > 0 }">{{ pendingCount }}</strong>
      </div>
      <div class="stat-chip">
        <RefreshCw :size="15" class="stat-chip-icon" :class="{ 'spin': syncStore.isSyncing }" />
        <span>{{ t('devWorkspace.dashboard.stats.sync') }}</span>
        <strong :class="`tone-${syncStatusInfo.tone}`">{{ syncStatusInfo.label }}</strong>
      </div>
    </section>

    <section class="quick-actions">
      <button type="button" class="quick-action-card" @click="router.push('/dev-workspace')">
        <span class="quick-action-icon quick-action-icon--blue">
          <Plus :size="18" />
        </span>
        <span class="quick-action-text">
          <strong>{{ t('devWorkspace.dashboard.quickActions.addConfigTitle') }}</strong>
          <small>{{ t('devWorkspace.dashboard.quickActions.addConfigHint') }}</small>
        </span>
      </button>
      <button type="button" class="quick-action-card" @click="createKnowledgeDoc">
        <span class="quick-action-icon quick-action-icon--green">
          <FilePlus :size="18" />
        </span>
        <span class="quick-action-text">
          <strong>{{ t('devWorkspace.dashboard.quickActions.newDocumentTitle') }}</strong>
          <small>{{ t('devWorkspace.dashboard.quickActions.newDocumentHint') }}</small>
        </span>
      </button>
      <button type="button" class="quick-action-card" @click="handleImportConfig">
        <span class="quick-action-icon quick-action-icon--orange">
          <Download :size="18" />
        </span>
        <span class="quick-action-text">
          <strong>{{ t('devWorkspace.dashboard.quickActions.importConfigTitle') }}</strong>
          <small>{{ t('devWorkspace.dashboard.quickActions.importConfigHint') }}</small>
        </span>
      </button>
      <button type="button" class="quick-action-card" @click="openProjectCreate">
        <span class="quick-action-icon quick-action-icon--purple">
          <FolderOpen :size="18" />
        </span>
        <span class="quick-action-text">
          <strong>{{ t('devWorkspace.dashboard.quickActions.newProjectTitle') }}</strong>
          <small>{{ t('devWorkspace.dashboard.quickActions.newProjectHint') }}</small>
        </span>
      </button>
    </section>

    <section class="dashboard-grid">
        <article class="dashboard-panel">
          <header class="panel-header">
            <h2>{{ t('devWorkspace.dashboard.panels.recentProjects') }}</h2>
            <button type="button" @click="openProjectWorkspace">{{ t('devWorkspace.dashboard.panels.configOverview') }}</button>
          </header>
          <div v-if="recentProjects.length > 0" class="item-list">
            <button
              v-for="project in recentProjects"
              :key="project.id"
              type="button"
              class="work-row"
              @click="openProject(project.id)"
            >
              <span class="row-main">
                <strong>{{ project.name }}</strong>
                <small>{{ getProjectMeta(project) }}</small>
              </span>
              <span class="row-metrics">{{ t('devWorkspace.dashboard.projectItemDocCount', { configCount: getProjectItemCount(project.id), docCount: getProjectDocCount(project.id) }) }}</span>
            </button>
          </div>
          <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.recentProjects') }}</p>
        </article>

        <article class="dashboard-panel">
          <header class="panel-header">
            <h2>{{ t('devWorkspace.dashboard.panels.pending') }}</h2>
            <button type="button" @click="openProjectWorkspace">{{ t('devWorkspace.dashboard.panels.projectStatus') }}</button>
          </header>
          <div v-if="riskItems.length > 0" class="risk-list">
            <button
              v-for="risk in riskItems"
              :key="risk.id"
              type="button"
              class="risk-row"
              :class="`risk-row--${risk.tone}`"
              @click="risk.action"
            >
              <span>{{ risk.title }}</span>
              <small>{{ risk.description }}</small>
            </button>
          </div>
          <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.pending') }}</p>
        </article>

        <article class="dashboard-panel">
          <header class="panel-header">
            <h2>{{ t('devWorkspace.dashboard.panels.recentConfigs') }}</h2>
            <button type="button" @click="router.push('/dev-workspace')">{{ t('devWorkspace.dashboard.panels.configOverview') }}</button>
          </header>
          <div v-if="recentConfigEntries.length > 0" class="item-list">
            <button
              v-for="entry in recentConfigEntries"
              :key="entry.item.id"
              type="button"
              class="work-row"
              @click="openConfig(entry.item)"
            >
              <span class="row-main">
                <strong>{{ entry.item.name }}</strong>
                <small>{{ getConfigTypeLabel(entry.item.type) }} · {{ entry.ownerLabel }}</small>
              </span>
              <span class="row-metrics">{{ formatTime(getConfigLastActivityAt(entry.item)) }}</span>
            </button>
          </div>
          <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.recentConfigs') }}</p>
        </article>

        <article class="dashboard-panel">
          <header class="panel-header">
            <h2>{{ t('devWorkspace.dashboard.panels.recentDocuments') }}</h2>
            <button type="button" @click="router.push('/docs/notes')">{{ t('devWorkspace.dashboard.panels.knowledgeCenter') }}</button>
          </header>
          <div v-if="recentDocuments.length > 0" class="item-list">
            <button
              v-for="file in recentDocuments"
              :key="file.id"
              type="button"
              class="work-row"
              @click="openDocument(file)"
            >
              <span class="row-main">
                <strong>{{ file.name }}</strong>
                <small>{{ getDocumentCategoryLabel(file) }}</small>
              </span>
              <span class="row-metrics">{{ formatTime(file.updatedAt.getTime()) }}</span>
            </button>
          </div>
          <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.recentDocuments') }}</p>
        </article>
      </section>

    <section class="summary-grid">
      <article class="summary-panel">
        <h2>{{ t('devWorkspace.dashboard.panels.projectDistribution') }}</h2>
        <div class="stat-list">
          <div v-for="item in projectTypeStats" :key="item.label" class="stat-row">
            <span>{{ item.label }}</span>
            <strong>{{ item.count }}</strong>
          </div>
        </div>
      </article>

      <article class="summary-panel">
        <h2>{{ t('devWorkspace.dashboard.panels.configDistribution') }}</h2>
        <div class="stat-list">
          <div v-for="item in configTypeStats" :key="item.label" class="stat-row">
            <span>{{ item.label }}</span>
            <strong>{{ item.count }}</strong>
          </div>
        </div>
      </article>
    </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  getConfigLastActivityAt,
  getConfigTypeLabel,
  getConfigTypeOptions,
} from '@/components/features/dev-workspace/devWorkspaceSchema'
import { ROOT_CATEGORIES, SPECIAL_CATEGORIES, type FileNode, useFilesStore } from '@/stores/files'
import { useDevWorkspaceStore, type ConfigItem, type Project, type ProjectType } from '@/stores/devWorkspace'
import { useSettingsStore } from '@/stores/settings'
import { useSyncStore } from '@/stores/sync'
import { useVaultStore } from '@/stores/vault'
import {
  Briefcase,
  FileText,
  Settings2,
  AlertCircle,
  RefreshCw,
  Plus,
  FilePlus,
  Download,
  FolderOpen,
} from 'lucide-vue-next'

const router = useRouter()
const devWorkspaceStore = useDevWorkspaceStore()
const filesStore = useFilesStore()
const settingsStore = useSettingsStore()
const syncStore = useSyncStore()
const vaultStore = useVaultStore()
const { t } = useI18n()
const OPEN_PROJECT_CREATE_EVENT = 'nokuo-open-project-manager-create'

const currentProject = computed(() => devWorkspaceStore.projects.find((project) => project.id === devWorkspaceStore.currentProjectId) || null)
const recentProjects = computed(() => {
  const projects = devWorkspaceStore.projects.filter((project) => !project.archived)
  const recent = devWorkspaceStore.recentProjectIds
    .map((id) => projects.find((project) => project.id === id))
    .filter((project): project is Project => !!project)

  return recent.length > 0 ? recent.slice(0, 6) : projects.slice(0, 6)
})

const allConfigEntries = computed(() => {
  const data = devWorkspaceStore.workspaceData
  if (!data) return []
  const entries: Array<{ item: ConfigItem; ownerLabel: string; projectId: string | null }> = []

  for (const item of data.personalItems) {
    entries.push({ item, ownerLabel: t('devWorkspace.dashboard.ownerLabels.personalConfig'), projectId: null })
  }

  for (const project of data.projects) {
    const ownerLabel = project.name
    for (const item of data.projectItems[project.id] || []) {
      entries.push({ item, ownerLabel, projectId: project.id })
    }
  }

  return entries
})

const recentConfigEntries = computed(() => [...allConfigEntries.value]
  .sort((a, b) => getConfigLastActivityAt(b.item) - getConfigLastActivityAt(a.item))
  .slice(0, 8))
const recentDocuments = computed(() => filesStore.recentFiles.slice(0, 8))
const currentProjectItems = computed(() => (
  currentProject.value ? devWorkspaceStore.workspaceData?.projectItems[currentProject.value.id] || [] : []
))
const currentProjectDocLinks = computed(() => (
  currentProject.value ? devWorkspaceStore.getProjectDocumentLinks(currentProject.value.id) : []
))
const missingRelatedDocCount = computed(() => {
  const existingDocIds = new Set(filesStore.files.filter((file) => file.type === 'file' && !file.deletedAt).map((file) => file.id))
  return allConfigEntries.value.reduce((count, entry) => {
    return count + (entry.item.relatedDocIds || []).filter((docId) => !existingDocIds.has(docId)).length
  }, 0)
})
const workspaceSyncStatuses = computed(() => [
  vaultStore.getRemoteSyncStatusForPath('dev-workspace/meta.json'),
  vaultStore.getRemoteSyncStatusForPath('dev-workspace/workspace.enc'),
])
const hasS3RequiredFields = computed(() => Boolean(
  settingsStore.s3Config.endpoint?.trim()
  && settingsStore.s3Config.region?.trim()
  && settingsStore.s3Config.accessKeyId?.trim()
  && settingsStore.s3Config.secretAccessKey?.trim()
  && settingsStore.s3Config.bucket?.trim(),
))
const workspaceCloudSyncEnabled = computed(() => (
  settingsStore.s3Config.enabled
  && settingsStore.s3Config.syncEnabled
  && hasS3RequiredFields.value
  && !!vaultStore.state.vaultConfig
))
const workspaceSyncState = computed(() => {
  if (!workspaceCloudSyncEnabled.value) return 'disabled'
  if (workspaceSyncStatuses.value.some((status) => status.state === 'error')) return 'error'
  if (workspaceSyncStatuses.value.some((status) => status.state === 'syncing')) return 'syncing'
  if (workspaceSyncStatuses.value.some((status) => status.state === 'pending')) return 'pending'
  return 'synced'
})
const riskItems = computed(() => {
  const items: Array<{ id: string; title: string; description: string; tone: 'warning' | 'danger' | 'info'; action: () => void }> = []

  if (!currentProject.value) {
    items.push({
      id: 'no-project',
      title: t('devWorkspace.dashboard.risk.noProjectTitle'),
      description: t('devWorkspace.dashboard.risk.noProjectDescription'),
      tone: 'warning',
      action: () => openProjectCreate(),
    })
  }

  if (currentProject.value && currentProjectItems.value.length === 0) {
    items.push({
      id: 'empty-project-config',
      title: t('devWorkspace.dashboard.risk.emptyProjectConfigTitle'),
      description: t('devWorkspace.dashboard.risk.emptyProjectConfigDescription'),
      tone: 'info',
      action: () => void router.push('/dev-workspace'),
    })
  }

  if (currentProject.value && currentProjectDocLinks.value.length === 0) {
    items.push({
      id: 'no-linked-docs',
      title: t('devWorkspace.dashboard.risk.noLinkedDocsTitle'),
      description: t('devWorkspace.dashboard.risk.noLinkedDocsDescription'),
      tone: 'info',
      action: () => void router.push('/docs/notes'),
    })
  }

  if (missingRelatedDocCount.value > 0) {
    items.push({
      id: 'missing-related-docs',
      title: t('devWorkspace.dashboard.risk.missingRelatedDocsTitle', { count: missingRelatedDocCount.value }),
      description: t('devWorkspace.dashboard.risk.missingRelatedDocsDescription'),
      tone: 'danger',
      action: () => void router.push('/dev-workspace'),
    })
  }

  if (workspaceSyncState.value === 'disabled') {
    items.push({
      id: 'sync-disabled',
      title: t('devWorkspace.dashboard.risk.syncDisabledTitle'),
      description: t('devWorkspace.dashboard.risk.syncDisabledDescription'),
      tone: 'warning',
      action: () => void router.push('/dev-workspace'),
    })
  }

  if (workspaceSyncState.value === 'error') {
    items.push({
      id: 'sync-error',
      title: t('devWorkspace.dashboard.risk.syncErrorTitle'),
      description: t('devWorkspace.dashboard.risk.syncErrorDescription'),
      tone: 'danger',
      action: () => void router.push('/dev-workspace'),
    })
  }

  return items.slice(0, 6)
})
const projectTypeStats = computed(() => {
  const counts = devWorkspaceStore.projects.reduce<Record<string, number>>((acc, project) => {
    acc[project.projectType] = (acc[project.projectType] || 0) + 1
    return acc
  }, {})

  return (['personal', 'client', 'learning', 'internal', 'opensource', 'other'] as ProjectType[])
    .map((type) => ({ label: t(`devWorkspace.dashboard.projectTypeLabels.${type}`), count: counts[type] || 0 }))
    .filter((item) => item.count > 0)
})
const configTypeStats = computed(() => {
  const counts = allConfigEntries.value.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.item.type] = (acc[entry.item.type] || 0) + 1
    return acc
  }, {})

  return getConfigTypeOptions()
    .map((option) => ({ label: option.label, count: counts[option.value] || 0 }))
    .filter((item) => item.count > 0)
    .slice(0, 8)
})

const projectCount = computed(() => devWorkspaceStore.projects.filter((p) => !p.archived).length)
const configCount = computed(() => allConfigEntries.value.length)
const documentCount = computed(() => filesStore.files.filter((f) => f.type === 'file' && !f.deletedAt).length)
const pendingCount = computed(() => riskItems.value.length)
const conflictCount = computed(() => syncStore.conflicts.size)

const syncStatusInfo = computed(() => {
  if (!workspaceCloudSyncEnabled.value) return { label: t('devWorkspace.dashboard.syncStatus.disabled'), tone: 'muted' as const }
  if (syncStore.isSyncing) return { label: t('devWorkspace.dashboard.syncStatus.syncing'), tone: 'info' as const }
  if (syncStore.syncError) return { label: t('devWorkspace.dashboard.syncStatus.error'), tone: 'danger' as const }
  if (conflictCount.value > 0) return { label: t('devWorkspace.dashboard.syncStatus.conflict', { count: conflictCount.value }), tone: 'warning' as const }
  return { label: t('devWorkspace.dashboard.syncStatus.synced'), tone: 'success' as const }
})

function handleImportConfig() {
  void router.push('/dev-workspace')
}

function getProjectItemCount(projectId: string) {
  return devWorkspaceStore.workspaceData?.projectItems[projectId]?.length || 0
}

function getProjectDocCount(projectId: string) {
  return devWorkspaceStore.getProjectDocumentLinks(projectId).length
}

function getProjectMeta(project: Project) {
  return [t(`devWorkspace.dashboard.projectTypeLabels.${project.projectType}`), project.affiliation].filter(Boolean).join(' / ') || t('devWorkspace.dashboard.ownerLabels.uncategorized')
}

function openProjectCreate() {
  window.dispatchEvent(new CustomEvent(OPEN_PROJECT_CREATE_EVENT))
}

function getCategoryForFile(file: FileNode | null) {
  let node: FileNode | undefined | null = file

  while (node?.parentId) {
    if (Object.values(ROOT_CATEGORIES).includes(node.parentId as typeof ROOT_CATEGORIES[keyof typeof ROOT_CATEGORIES])) {
      return node.parentId
    }
    node = filesStore.getNodeById(node.parentId)
  }

  return null
}

function getRouteForCategory(category: string | null) {
  if (category === SPECIAL_CATEGORIES.RECENT) return '/recent'
  if (category === SPECIAL_CATEGORIES.FAVORITES) return '/favorites'
  if (category === ROOT_CATEGORIES.SNIPPETS) return '/docs/snippets'
  if (category === ROOT_CATEGORIES.DIARIES) return '/docs/diaries'
  if (category === ROOT_CATEGORIES.TRASH) return '/trash'
  return '/docs/notes'
}

function getDocumentCategoryLabel(file: FileNode) {
  const category = getCategoryForFile(file)
  if (category === ROOT_CATEGORIES.SNIPPETS) return t('devWorkspace.dashboard.documentCategoryLabels.snippets')
  if (category === ROOT_CATEGORIES.DIARIES) return t('devWorkspace.dashboard.documentCategoryLabels.diaries')
  return devWorkspaceStore.getDocumentProjectLinks(file.id).length > 0
    ? t('devWorkspace.dashboard.documentCategoryLabels.projectLinked')
    : t('devWorkspace.dashboard.documentCategoryLabels.document')
}

function formatTime(timestamp: number) {
  if (!timestamp) return '-'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp))
}

async function openProject(projectId: string) {
  await devWorkspaceStore.setCurrentProject(projectId)
  await router.push('/dev-workspace')
}

function openProjectWorkspace() {
  void router.push('/dev-workspace')
}

async function openConfig(item: ConfigItem) {
  if (item.projectId) {
    await devWorkspaceStore.setCurrentProject(item.projectId)
  } else {
    await devWorkspaceStore.setWorkspaceScope('personal')
  }
  devWorkspaceStore.setCurrentProjectModule(item.type)
  void devWorkspaceStore.touchItem(item.id)
  await router.push(`/dev-workspace/module/${item.type}`)
}

async function openDocument(file: FileNode) {
  await filesStore.setCurrentFile(file)
  await router.push(getRouteForCategory(getCategoryForFile(file)))
}

async function createKnowledgeDoc() {
  const file = await filesStore.createFile(t('devWorkspace.dashboard.newDocumentName'), ROOT_CATEGORIES.NOTES)
  await filesStore.setCurrentFile(file)
  await router.push('/docs/notes')
}
</script>

<style scoped>
.dashboard-page {
  flex: 1;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  overflow-y: auto;
  padding: 20px 22px;
  background: var(--app-bg, #f7f8fa);
}

.stats-strip {
  display: flex;
  align-items: center;
  gap: var(--app-space-15);
  padding: 10px 14px;
  margin-bottom: 14px;
  border: 1px solid var(--app-border-soft, #e5e7eb);
  border-radius: var(--app-radius-md);
  background: var(--app-surface, #ffffff);
}

.stat-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  padding: 4px 10px;
  border-radius: var(--app-radius-sm);
  font-size: var(--app-font-base);
  color: var(--app-text-secondary, #475569);
}

.stat-chip + .stat-chip {
  border-left: 1px solid var(--app-border-soft, #e5e7eb);
  margin-left: 2px;
  padding-left: 14px;
}

.stat-chip-icon {
  color: var(--app-text-muted, #64748b);
  flex-shrink: 0;
}

.stat-chip-icon.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.stat-chip strong {
  color: var(--app-text-primary, #0f172a);
  font-size: var(--app-font-md);
  font-weight: 700;
}

.stat-chip strong.has-pending {
  color: var(--app-warning, #b45309);
}

.stat-chip strong.tone-success {
  color: var(--app-success, #047857);
}

.stat-chip strong.tone-warning {
  color: var(--app-warning, #b45309);
}

.stat-chip strong.tone-danger {
  color: var(--app-danger, #dc2626);
}

.stat-chip strong.tone-info {
  color: var(--app-accent, #2563eb);
}

.stat-chip strong.tone-muted {
  color: var(--app-text-muted, #64748b);
}

.dashboard-panel,
.summary-panel {
  border: 1px solid var(--app-border-soft, #e5e7eb);
  border-radius: var(--app-radius-md);
  background: var(--app-surface, #ffffff);
}

.panel-header button {
  min-height: 28px;
  padding: 0 9px;
  border: 1px solid var(--app-border-soft, #dbe3ee);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle, #f8fafc);
  color: var(--app-text-secondary, #475569);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.panel-header button:hover {
  border-color: var(--app-border, #cbd5e1);
  background: var(--app-surface-hover, #f1f5f9);
  color: var(--app-text-primary, #0f172a);
}

.sync-disabled,
.sync-pending {
  color: var(--app-warning, #b45309) !important;
}

.sync-error {
  color: var(--app-danger, #dc2626) !important;
}

.sync-syncing {
  color: var(--app-accent, #2563eb) !important;
}

.sync-synced {
  color: var(--app-success, #047857) !important;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(280px, 1fr));
  gap: 14px;
  margin-bottom: 14px;
}

.quick-actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--app-space-3);
  margin-bottom: 14px;
}

.quick-action-card {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: 14px 16px;
  border: 1px solid var(--app-border-soft, #e5e7eb);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface, #ffffff);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition:
    border-color var(--app-motion-base),
    background-color var(--app-motion-base),
    box-shadow var(--app-motion-base);
}

.quick-action-card:hover {
  border-color: var(--app-border, #cbd5e1);
  background: var(--app-surface-hover, #f8fafc);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.quick-action-icon {
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-lg);
  flex-shrink: 0;
}

.quick-action-icon--blue {
  background: color-mix(in srgb, #3b82f6 12%, transparent);
  color: #3b82f6;
}

.quick-action-icon--green {
  background: color-mix(in srgb, #10b981 12%, transparent);
  color: #10b981;
}

.quick-action-icon--orange {
  background: color-mix(in srgb, #f59e0b 12%, transparent);
  color: #f59e0b;
}

.quick-action-icon--purple {
  background: color-mix(in srgb, #8b5cf6 12%, transparent);
  color: #8b5cf6;
}

.quick-action-text {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-05);
  min-width: 0;
}

.quick-action-text strong {
  color: var(--app-text-primary, #0f172a);
  font-size: var(--app-font-md);
  font-weight: 650;
}

.quick-action-text small {
  color: var(--app-text-muted, #64748b);
  font-size: var(--app-font-sm);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard-panel,
.summary-panel {
  padding: 14px;
  min-width: 0;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  min-height: var(--app-control-sm);
  padding-bottom: 9px;
  margin-bottom: 9px;
  border-bottom: 1px solid var(--app-border-soft, #e2e8f0);
}

.panel-header h2,
.summary-panel h2 {
  margin: 0;
  color: var(--app-text-primary, #0f172a);
  font-size: var(--app-font-md);
  font-weight: 700;
  letter-spacing: 0;
}

.item-list,
.risk-list,
.stat-list {
  display: grid;
  gap: 7px;
}

.work-row,
.risk-row {
  width: 100%;
  min-height: 44px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--app-space-3);
  align-items: center;
  padding: 9px 10px;
  border: 1px solid var(--app-border-soft, #e2e8f0);
  border-radius: var(--app-radius-md);
  background: var(--app-surface, #ffffff);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition:
    border-color var(--app-motion-fast),
    background-color var(--app-motion-fast);
}

.work-row:hover,
.risk-row:hover {
  border-color: var(--app-border, #cbd5e1);
  background: var(--app-surface-hover, #f8fafc);
}

.row-main {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.row-main strong {
  overflow: hidden;
  color: var(--app-text-primary, #0f172a);
  font-size: var(--app-font-base);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-main small,
.row-metrics {
  color: var(--app-text-muted, #64748b);
  font-size: var(--app-font-sm);
}

.row-metrics {
  white-space: nowrap;
}

.risk-row {
  grid-template-columns: 1fr;
  gap: 3px;
}

.risk-row span {
  font-size: var(--app-font-base);
  font-weight: 650;
}

.risk-row small {
  color: var(--app-text-secondary, #475569);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.risk-row--danger {
  border-color: color-mix(in srgb, var(--app-danger, #dc2626) 28%, var(--app-border-soft, #e2e8f0));
  background: color-mix(in srgb, var(--app-danger, #dc2626) 5%, var(--app-surface, #ffffff));
}

.risk-row--warning {
  border-color: color-mix(in srgb, var(--app-warning, #b45309) 28%, var(--app-border-soft, #e2e8f0));
  background: color-mix(in srgb, var(--app-warning, #b45309) 5%, var(--app-surface, #ffffff));
}

.risk-row--info {
  border-color: var(--app-border-soft, #e2e8f0);
  background: var(--app-surface, #ffffff);
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(320px, 1fr));
  gap: 14px;
  margin-top: 14px;
}

.summary-panel h2 {
  margin-bottom: 10px;
}

.stat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  min-height: 36px;
  padding: 0 4px;
  border-bottom: 1px solid var(--app-border-soft, #e2e8f0);
}

.stat-row:last-child {
  border-bottom: 0;
}

.stat-row span {
  color: var(--app-text-secondary, #475569);
  font-size: var(--app-font-base);
}

.stat-row strong {
  min-width: 28px;
  min-height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--app-border-soft, #e2e8f0);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle, #f1f5f9);
  color: var(--app-text-primary, #0f172a);
  font-size: var(--app-font-base);
}

.panel-empty {
  margin: 0;
  min-height: 74px;
  display: grid;
  place-items: center;
  border: 1px dashed var(--app-border-soft, #dbe3ee);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-subtle, #f8fafc);
  color: var(--app-text-muted, #64748b);
  font-size: var(--app-font-base);
  line-height: 1.6;
  text-align: center;
}

@media (max-width: 1080px) {
  .quick-actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-grid,
  .summary-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .dashboard-page {
    padding: 14px;
  }

  .stats-strip {
    flex-wrap: wrap;
  }

  .quick-actions {
    grid-template-columns: 1fr;
  }

  .work-row {
    grid-template-columns: 1fr;
  }

  .row-metrics {
    white-space: normal;
  }
}

</style>
