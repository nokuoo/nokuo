<template>
  <div class="dashboard-page">
    <!-- 团队模式仪表盘 -->
    <div v-if="teamWorkspace.isTeamScopeActive" class="dashboard-content">
      <TeamWelcome
        v-if="!accountStore.isAuthenticated || !teamWorkspace.context || ['awaiting-approval', 'revoked', 'error'].includes(teamWorkspace.status) || (teamWorkspace.status === 'offline' && !teamWorkspace.context)"
        @open-create="openTeamEvent('nokuo-open-team-create')"
        @open-join="openTeamEvent('nokuo-open-team-join')"
        @open-recovery="openTeamWorkspace"
        @open-account="openAccountSettings"
      />
      <template v-else>
        <header class="dashboard-header">
          <div class="dashboard-header-copy">
            <h1>{{ teamsStore.selectedTeam?.name || t('consoleSidebar.dashboard') }}</h1>
            <p>{{ t('devWorkspace.dashboard.headerSubtitle', { projectCount: teamStats.totalProjects, configCount: teamStats.totalConfigs }) }}</p>
          </div>
          <div class="dashboard-header-actions">
            <button v-if="teamWorkspace.canManage" type="button" class="dash-btn dash-btn--secondary" @click="openTeamEvent('nokuo-open-team-members')">
              <UsersRound :size="14" />
              <span>{{ t('team.membersTitle') }}</span>
            </button>
            <button type="button" class="dash-btn dash-btn--primary" @click="openTeamWorkspace">
              <Briefcase :size="14" />
              <span>{{ t('devWorkspace.dashboard.panels.configOverview') }}</span>
            </button>
          </div>
        </header>

        <section class="kpi-grid">
          <button type="button" class="kpi-card" @click="openTeamWorkspace">
            <div class="kpi-card-head">
              <span>{{ t('team.dashboardProjects') }}</span>
              <Briefcase :size="14" class="kpi-card-icon" />
            </div>
            <div class="kpi-card-value">
              <strong>{{ teamStats.totalProjects }}</strong>
              <small>{{ t('team.publicZone') }}</small>
            </div>
          </button>

          <button type="button" class="kpi-card" @click="openTeamWorkspace">
            <div class="kpi-card-head">
              <span>{{ t('team.dashboardConfigs') }}</span>
              <Settings2 :size="14" class="kpi-card-icon" />
            </div>
            <div class="kpi-card-value">
              <strong>{{ teamStats.totalConfigs }}</strong>
              <small>{{ t('devWorkspace.dashboard.panels.configOverview') }}</small>
            </div>
          </button>

          <button type="button" class="kpi-card" @click="openTeamEvent('nokuo-open-team-members')">
            <div class="kpi-card-head">
              <span>{{ t('team.dashboardMembers') }}</span>
              <UsersRound :size="14" class="kpi-card-icon" />
            </div>
            <div class="kpi-card-value">
              <strong>{{ teamsStore.members.length }}</strong>
              <small v-if="teamsStore.pendingJoinRequestCount > 0" class="tone-warning">
                {{ t('team.dashboardPendingApprovals') }}: {{ teamsStore.pendingJoinRequestCount }}
              </small>
              <small v-else>{{ t('devWorkspace.dashboard.stats.healthy') }}</small>
            </div>
          </button>

          <button type="button" class="kpi-card" @click="openTeamWorkspace">
            <div class="kpi-card-head">
              <span>{{ t('team.dashboardExpiring') }}</span>
              <span class="kpi-status-dot" :class="(teamStats.expiringSoon + teamStats.rotationDue) > 0 ? 'tone-warning' : 'tone-success'" />
            </div>
            <div class="kpi-card-value">
              <strong :class="{ 'has-pending': (teamStats.expiringSoon + teamStats.rotationDue) > 0 }">
                {{ teamStats.expiringSoon + teamStats.rotationDue }}
              </strong>
              <small :class="(teamStats.expiringSoon + teamStats.rotationDue) > 0 ? 'tone-warning' : 'tone-success'">
                {{ (teamStats.expiringSoon + teamStats.rotationDue) > 0 ? t('devWorkspace.dashboard.stats.needsAttention') : t('devWorkspace.dashboard.stats.healthy') }}
              </small>
            </div>
          </button>
        </section>

        <section class="dashboard-bento">
          <div class="bento-main">
            <article class="dashboard-panel">
              <header class="panel-header">
                <h2>{{ t('team.dashboardProjects') }}</h2>
                <button type="button" class="panel-link" @click="openTeamProject(null)">
                  <span>{{ t('team.publicZone') }}</span>
                  <ArrowRight :size="13" />
                </button>
              </header>
              <div v-if="teamActiveProjects.length > 0" class="project-cards-grid">
                <button
                  v-for="(project, index) in teamActiveProjects.slice(0, 6)"
                  :key="project.id"
                  type="button"
                  class="project-card"
                  @click="openTeamProject(project.id)"
                >
                  <span class="project-avatar" :class="{ 'is-primary': index === 0 }">{{ getProjectInitial(project.name) }}</span>
                  <span class="project-card-body">
                    <strong>{{ project.name }}</strong>
                    <small>{{ project.affiliation || project.notes || t('team.publicZone') }}</small>
                  </span>
                  <span class="project-count-pill">{{ teamProjectItemCount(project.id) }}</span>
                </button>
              </div>
              <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.recentProjects') }}</p>
            </article>

            <article class="dashboard-panel">
              <header class="panel-header">
                <h2>{{ t('team.dashboardRecent') }}</h2>
                <button type="button" class="panel-link" @click="openTeamWorkspace">
                  <span>{{ t('devWorkspace.dashboard.panels.configOverview') }}</span>
                  <ArrowRight :size="13" />
                </button>
              </header>
              <div v-if="teamStats.recentItems.length > 0" class="config-list">
                <button
                  v-for="item in teamStats.recentItems"
                  :key="item.id"
                  type="button"
                  class="config-row"
                  @click="openTeamConfig(item)"
                >
                  <span class="config-row-icon">
                    <component :is="getCategoryIcon(item.categoryId)" :size="14" />
                  </span>
                  <span class="config-row-main">
                    <strong>{{ item.name }}</strong>
                    <small>{{ getConfigTemplate(item.templateId)?.name || getConfigTypeLabel(item.type) }} · {{ teamItemOwnerLabel(item) }}</small>
                  </span>
                  <span class="config-row-time">{{ formatTime(getConfigLastActivityAt(item)) }}</span>
                </button>
              </div>
              <p v-else class="panel-empty">{{ t('team.noConfigsTitle') }}</p>
            </article>
          </div>

          <div class="bento-side">
            <article class="dashboard-panel">
              <header class="panel-header">
                <h2>{{ t('team.auditTitle') }}</h2>
                <button v-if="teamWorkspace.canManage" type="button" class="panel-link" @click="openTeamEvent('nokuo-open-team-members')">
                  <span>{{ t('team.viewMembers') }}</span>
                  <ArrowRight :size="13" />
                </button>
              </header>
              <div v-if="teamAuditLogs.length > 0" class="config-list">
                <div v-for="log in teamAuditLogs" :key="log.id" class="config-row config-row--static">
                  <span class="config-row-main">
                    <strong>{{ formatTeamAuditAction(log) }}</strong>
                    <small>{{ log.actorEmail || '—' }}</small>
                  </span>
                  <span class="config-row-time">{{ formatTime(new Date(log.createdAt).getTime()) }}</span>
                </div>
              </div>
              <p v-else class="panel-empty">{{ t('team.auditEmpty') }}</p>
            </article>
          </div>
        </section>
      </template>
    </div>

    <!-- 个人 / 项目工作台仪表盘 -->
    <div v-else class="dashboard-content">
      <header class="dashboard-header">
        <div class="dashboard-header-copy">
          <h1>{{ t('consoleSidebar.dashboard') }}</h1>
          <p>{{ t('devWorkspace.dashboard.headerSubtitle', { projectCount, configCount }) }}</p>
        </div>
        <div class="dashboard-header-actions">
          <button type="button" class="dash-btn dash-btn--secondary" @click="handleImportConfig">
            <Download :size="14" />
            <span>{{ t('devWorkspace.dashboard.quickActions.importConfigTitle') }}</span>
          </button>
          <button type="button" class="dash-btn dash-btn--secondary" @click="openProjectCreate">
            <FolderOpen :size="14" />
            <span>{{ t('devWorkspace.dashboard.quickActions.newProjectTitle') }}</span>
          </button>
          <button type="button" class="dash-btn dash-btn--primary" @click="openWorkspaceAction('add')">
            <Plus :size="14" />
            <span>{{ t('devWorkspace.dashboard.quickActions.addConfigTitle') }}</span>
          </button>
        </div>
      </header>

      <section class="kpi-grid">
        <button type="button" class="kpi-card" @click="router.push('/projects')">
          <div class="kpi-card-head">
            <span>{{ t('devWorkspace.dashboard.stats.projects') }}</span>
            <Briefcase :size="14" class="kpi-card-icon" />
          </div>
          <div class="kpi-card-value">
            <strong>{{ projectCount }}</strong>
            <small v-if="projectSummaryText">{{ projectSummaryText }}</small>
          </div>
        </button>

        <button type="button" class="kpi-card" @click="openProjectWorkspace">
          <div class="kpi-card-head">
            <span>{{ t('devWorkspace.dashboard.stats.configs') }}</span>
            <Settings2 :size="14" class="kpi-card-icon" />
          </div>
          <div class="kpi-card-value">
            <strong>{{ configCount }}</strong>
            <small>{{ t('devWorkspace.dashboard.stats.personalCount', { count: personalConfigCount }) }}</small>
          </div>
        </button>

        <button type="button" class="kpi-card" @click="handlePendingKpiClick">
          <div class="kpi-card-head">
            <span>{{ t('devWorkspace.dashboard.stats.pending') }}</span>
            <span class="kpi-status-dot" :class="pendingCount > 0 ? 'tone-warning' : 'tone-success'" />
          </div>
          <div class="kpi-card-value">
            <strong :class="{ 'has-pending': pendingCount > 0 }">{{ pendingCount }}</strong>
            <small :class="pendingCount > 0 ? 'tone-warning' : 'tone-success'">
              {{ pendingCount > 0 ? t('devWorkspace.dashboard.stats.needsAttention') : t('devWorkspace.dashboard.stats.healthy') }}
            </small>
          </div>
        </button>

        <button type="button" class="kpi-card" @click="openProjectWorkspace">
          <div class="kpi-card-head">
            <span>{{ t('devWorkspace.dashboard.stats.recentUpdated') }}</span>
            <Activity :size="14" class="kpi-card-icon" />
          </div>
          <div class="kpi-card-value">
            <strong>{{ recent7DaysCount }}</strong>
            <small>{{ t('devWorkspace.dashboard.stats.todayAdded', { count: todayUpdatedCount }) }}</small>
          </div>
        </button>
      </section>

      <section class="dashboard-bento">
        <!-- 左主栏（65%） -->
        <div class="bento-main">
          <article class="dashboard-panel">
            <header class="panel-header">
              <h2>{{ t('devWorkspace.dashboard.panels.recentProjects') }}</h2>
              <button type="button" class="panel-link" @click="router.push('/projects')">
                <span>{{ t('devWorkspace.dashboard.allProjects') }}</span>
                <ArrowRight :size="13" />
              </button>
            </header>
            <div v-if="recentProjects.length > 0" class="project-cards-grid">
              <button
                v-for="(project, index) in recentProjects"
                :key="project.id"
                type="button"
                class="project-card"
                @click="openProject(project.id)"
              >
                <span class="project-avatar" :class="{ 'is-primary': project.id === devWorkspaceStore.currentProjectId || (index === 0 && !devWorkspaceStore.currentProjectId) }">
                  {{ getProjectInitial(project.name) }}
                </span>
                <span class="project-card-body">
                  <strong>{{ project.name }}</strong>
                  <small>{{ getProjectMeta(project) }}</small>
                </span>
                <span class="project-count-pill" :title="t('devWorkspace.dashboard.projectItemConfigCount', { configCount: getProjectItemCount(project.id) })">
                  {{ getProjectItemCount(project.id) }}
                </span>
              </button>
            </div>
            <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.recentProjects') }}</p>
          </article>

          <article class="dashboard-panel">
            <header class="panel-header">
              <h2>{{ t('devWorkspace.dashboard.panels.recentConfigs') }}</h2>
              <button type="button" class="panel-link" @click="router.push('/dev-workspace')">
                <span>{{ t('devWorkspace.dashboard.panels.configOverview') }}</span>
                <ArrowRight :size="13" />
              </button>
            </header>
            <div v-if="recentConfigEntries.length > 0" class="config-list">
              <button
                v-for="entry in recentConfigEntries"
                :key="entry.item.id"
                type="button"
                class="config-row"
                @click="openConfig(entry.item)"
              >
                <span class="config-row-icon">
                  <component :is="getCategoryIcon(entry.item.categoryId)" :size="14" />
                </span>
                <span class="config-row-main">
                  <strong>{{ entry.item.name }}</strong>
                  <small>{{ getConfigTemplate(entry.item.templateId)?.name || getConfigTypeLabel(entry.item.type) }} · {{ entry.ownerLabel }}</small>
                </span>
                <span class="config-row-time">{{ formatTime(getConfigLastActivityAt(entry.item)) }}</span>
              </button>
            </div>
            <p v-else class="panel-empty">{{ t('devWorkspace.dashboard.empty.recentConfigs') }}</p>
          </article>
        </div>

        <!-- 右辅栏（35%） -->
        <div class="bento-side">
          <!-- 待处理：0 项时自动折叠为紧凑状态卡，彻底消除空白面板 -->
          <article v-if="riskItems.length === 0" class="health-card">
            <span class="health-card-icon">
              <CheckCircle2 :size="16" />
            </span>
            <div class="health-card-copy">
              <strong>{{ t('devWorkspace.dashboard.healthyTitle') }}</strong>
              <small>{{ t('devWorkspace.dashboard.healthyHint') }}</small>
            </div>
          </article>

          <article v-else class="dashboard-panel">
            <header class="panel-header">
              <h2 class="panel-title-with-badge">
                <span>{{ t('devWorkspace.dashboard.panels.pending') }}</span>
                <span class="pending-badge">{{ riskItems.length }}</span>
              </h2>
              <button type="button" class="panel-link" @click="openProjectWorkspace">
                <span>{{ t('devWorkspace.dashboard.panels.projectStatus') }}</span>
                <ArrowRight :size="13" />
              </button>
            </header>
            <div class="risk-list">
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
          </article>

          <!-- 配置分类分布：水平进度条，支持一键跳转 -->
          <article v-if="configCategoryStats.length > 0" class="dashboard-panel">
            <header class="panel-header">
              <h2>{{ t('devWorkspace.dashboard.panels.configDistribution') }}</h2>
              <span class="panel-meta">{{ t('devWorkspace.dashboard.totalCount', { count: configCount }) }}</span>
            </header>
            <div class="dist-list">
              <button
                v-for="item in configCategoryStats"
                :key="item.id"
                type="button"
                class="dist-row"
                @click="openCategory(item.id)"
              >
                <div class="dist-row-head">
                  <span class="dist-row-label">{{ item.label }}</span>
                  <strong class="dist-row-count">{{ item.count }}</strong>
                </div>
                <div class="dist-bar-track">
                  <div class="dist-bar-fill" :style="{ width: `${item.percent}%` }" />
                </div>
              </button>
            </div>
          </article>

          <!-- 项目类型分布：轻量标签摘要 -->
          <article v-if="projectTypeStats.length > 0" class="dashboard-panel">
            <header class="panel-header">
              <h2>{{ t('devWorkspace.dashboard.panels.projectDistribution') }}</h2>
              <span class="panel-meta">{{ t('devWorkspace.dashboard.totalCount', { count: projectCount }) }}</span>
            </header>
            <div class="type-pill-list">
              <div v-for="item in projectTypeStats" :key="item.label" class="type-pill">
                <span>{{ item.label }}</span>
                <strong>{{ item.count }}</strong>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  Activity,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Download,
  FolderOpen,
  Plus,
  Settings2,
  UsersRound,
} from 'lucide-vue-next'
import {
  getConfigLastActivityAt,
  getConfigTypeLabel,
} from '@/components/features/dev-workspace/devWorkspaceSchema'
import { MODULE_PICKER_CATEGORY_ICONS } from '@/components/features/dev-workspace/module-picker-config'
import { getConfigCategories, getConfigTemplate } from '@/components/features/dev-workspace/templates'
import TeamWelcome from '@/components/features/team/TeamWelcome.vue'
import { teamWorkspaceService } from '@/services/team-workspace-service'
import { useAccountStore } from '@/stores/account'
import { useDevWorkspaceStore, type ConfigItem, type Project, type ProjectModuleView, type ProjectType } from '@/stores/devWorkspace'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { useVaultStore } from '@/stores/vault'

const router = useRouter()
const accountStore = useAccountStore()
const devWorkspaceStore = useDevWorkspaceStore()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()
const vaultStore = useVaultStore()
const { t } = useI18n()
const OPEN_PROJECT_CREATE_EVENT = 'nokuo-open-project-manager-create'

const teamStats = computed(() => teamWorkspace.stats)
const teamActiveProjects = computed(() => teamWorkspace.data.projects.filter((project) => !project.archived))
const teamAuditLogs = ref<Array<{ id: string; action: string; target: string | null; actorEmail: string | null; metadata: Record<string, unknown> | null; createdAt: string }>>([])

async function loadTeamAuditSummary() {
  const teamId = teamWorkspace.context?.teamId
  if (!teamWorkspace.isTeamScopeActive || !teamId || !teamWorkspace.canManage) {
    teamAuditLogs.value = []
    return
  }
  try {
    const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
    if (!token) return
    const result = await teamWorkspaceService.listAuditLogs(token, teamId, 8)
    teamAuditLogs.value = result.auditLogs
  } catch {
    teamAuditLogs.value = []
  }
}

watch(
  [() => teamWorkspace.isTeamScopeActive, () => teamWorkspace.context?.teamId, () => teamWorkspace.canManage],
  () => { void loadTeamAuditSummary() },
  { immediate: true },
)

const teamProjectItemCount = (projectId: string) => teamWorkspace.data.projectItems[projectId]?.length || 0
const teamItemOwnerLabel = (item: ConfigItem) => {
  if (!item.projectId) return t('team.publicZone')
  return teamWorkspace.data.projects.find((p) => p.id === item.projectId)?.name || t('team.publicZone')
}
const formatTeamAuditAction = (log: { action: string; target: string | null; metadata: Record<string, unknown> | null }) => {
  const key = `team.auditActions.${log.action}`
  const label = t(key) === key ? log.action : t(key)
  if (!log.target) return label
  const targetName = teamWorkspace.data.projects.find((p) => p.id === log.target)?.name
    || teamWorkspace.findItem(log.target)?.name
    || teamWorkspace.data.customTemplates.find((tpl) => tpl.id === log.target)?.name
    || teamsStore.members.find((m) => m.userId === log.target)?.displayName
    || ''
  return targetName ? `${label} · ${targetName}` : label
}

function openAccountSettings() {
  window.dispatchEvent(new CustomEvent('nokuo-open-account-settings'))
}
async function openTeamWorkspace() {
  await router.push('/dev-workspace')
}
async function openTeamProject(projectId: string | null) {
  teamWorkspace.setCurrentProject(projectId)
  await router.push('/dev-workspace')
}
async function openTeamConfig(item: ConfigItem) {
  teamWorkspace.setCurrentProject(item.projectId ?? null)
  const category = getConfigCategories().find((entry) => entry.id === item.categoryId)?.id || item.type
  teamWorkspace.setCurrentModule(category)
  await router.push(`/dev-workspace/module/${category}`)
}
async function openTeamEvent(eventName: string) {
  await router.push('/dev-workspace')
  await nextTick()
  window.dispatchEvent(new CustomEvent(eventName))
}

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
  .slice(0, 6))

const personalConfigCount = computed(() => devWorkspaceStore.workspaceData?.personalItems.length || 0)

const recent7DaysCount = computed(() => {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
  return allConfigEntries.value.filter((entry) => getConfigLastActivityAt(entry.item) >= cutoff).length
})

const todayUpdatedCount = computed(() => {
  const now = new Date()
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return allConfigEntries.value.filter((entry) => getConfigLastActivityAt(entry.item) >= startOfDay).length
})

const currentProjectItems = computed(() => (
  currentProject.value ? devWorkspaceStore.workspaceData?.projectItems[currentProject.value.id] || [] : []
))
const workspaceSyncStatuses = computed(() => [
  vaultStore.getRemoteSyncStatusForPath('dev-workspace/meta.json'),
  vaultStore.getRemoteSyncStatusForPath('dev-workspace/workspace.enc'),
])
const workspaceCloudSyncEnabled = computed(() => vaultStore.isRemoteSyncActive())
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

  if (workspaceSyncState.value === 'disabled') {
    items.push({
      id: 'sync-disabled',
      title: t('devWorkspace.dashboard.risk.syncDisabledTitle'),
      description: t('devWorkspace.dashboard.risk.syncDisabledDescription'),
      tone: 'warning',
      action: () => window.dispatchEvent(new CustomEvent('nokuo-open-sync-settings')),
    })
  }

  if (workspaceSyncState.value === 'error') {
    items.push({
      id: 'sync-error',
      title: t('devWorkspace.dashboard.risk.syncErrorTitle'),
      description: t('devWorkspace.dashboard.risk.syncErrorDescription'),
      tone: 'danger',
      action: () => window.dispatchEvent(new CustomEvent('nokuo-open-sync-settings')),
    })
  }

  return items.slice(0, 6)
})

const projectTypeStats = computed(() => {
  const counts = devWorkspaceStore.projects
    .filter((project) => !project.archived)
    .reduce<Record<string, number>>((acc, project) => {
      acc[project.projectType] = (acc[project.projectType] || 0) + 1
      return acc
    }, {})

  return (['personal', 'client', 'learning', 'internal', 'opensource', 'other'] as ProjectType[])
    .map((type) => ({ label: t(`devWorkspace.dashboard.projectTypeLabels.${type}`), count: counts[type] || 0 }))
    .filter((item) => item.count > 0)
})

const projectSummaryText = computed(() =>
  projectTypeStats.value.slice(0, 2).map((item) => `${item.label} ${item.count}`).join(' · '),
)

const configCategoryStats = computed(() => {
  const counts = allConfigEntries.value.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.item.categoryId] = (acc[entry.item.categoryId] || 0) + 1
    return acc
  }, {})

  const list = getConfigCategories()
    .map((category) => ({ id: category.id, label: category.name, count: counts[category.id] || 0 }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)

  const maxCount = list[0]?.count || 1
  return list.map((item) => ({
    ...item,
    percent: Math.max(8, Math.round((item.count / maxCount) * 100)),
  }))
})

const projectCount = computed(() => devWorkspaceStore.projects.filter((p) => !p.archived).length)
const configCount = computed(() => allConfigEntries.value.length)
const pendingCount = computed(() => riskItems.value.length)

function getProjectInitial(name: string) {
  return (name || '?').trim().slice(0, 1).toUpperCase()
}

function getCategoryIcon(categoryId: string) {
  return MODULE_PICKER_CATEGORY_ICONS[categoryId as keyof typeof MODULE_PICKER_CATEGORY_ICONS] || Settings2
}

function handleImportConfig() {
  void openWorkspaceAction('import')
}

async function openWorkspaceAction(action: 'add' | 'import') {
  await router.push('/dev-workspace')
  await nextTick()
  window.dispatchEvent(new CustomEvent(`nokuo-open-config-${action}`))
}

function handlePendingKpiClick() {
  if (riskItems.value.length > 0) {
    riskItems.value[0].action()
  } else {
    openProjectWorkspace()
  }
}

function getProjectItemCount(projectId: string) {
  return devWorkspaceStore.workspaceData?.projectItems[projectId]?.length || 0
}

function getProjectMeta(project: Project) {
  return [t(`devWorkspace.dashboard.projectTypeLabels.${project.projectType}`), project.affiliation].filter(Boolean).join(' · ') || t('devWorkspace.dashboard.ownerLabels.uncategorized')
}

function openProjectCreate() {
  window.dispatchEvent(new CustomEvent(OPEN_PROJECT_CREATE_EVENT))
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

async function openCategory(categoryId: string) {
  devWorkspaceStore.setCurrentProjectModule(categoryId as ProjectModuleView)
  await router.push(`/dev-workspace/module/${categoryId}`)
}

async function openConfig(item: ConfigItem) {
  if (item.projectId) {
    await devWorkspaceStore.setCurrentProject(item.projectId)
  } else {
    await devWorkspaceStore.setWorkspaceScope('personal')
  }
  const category = getConfigCategories().find((entry) => entry.id === item.categoryId)?.id || item.type
  devWorkspaceStore.setCurrentProjectModule(category)
  void devWorkspaceStore.touchItem(item.id)
  await router.push(`/dev-workspace/module/${category}`)
}
</script>

<style scoped>
.dashboard-page {
  container: dashboard / inline-size;
  flex: 1;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  overflow-y: auto;
  padding: 20px 24px 28px;
  background: var(--app-bg);
}

.dashboard-content {
  max-width: 1120px;
  margin: 0 auto;
  display: grid;
  gap: 18px;
}

/* 顶部页头与紧凑操作栏 */
.dashboard-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
}

.dashboard-header-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.dashboard-header-copy h1 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.dashboard-header-copy p {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
}

.dashboard-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dash-btn {
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 12px;
  border-radius: var(--app-radius-md);
  font: inherit;
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--app-motion-fast),
    border-color var(--app-motion-fast),
    color var(--app-motion-fast),
    box-shadow var(--app-motion-fast);
}

.dash-btn--secondary {
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
  box-shadow: var(--app-shadow-card);
}

.dash-btn--secondary:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

.dash-btn--primary {
  border: 1px solid var(--app-accent);
  background: var(--app-accent);
  color: var(--app-text-inverse);
}

.dash-btn--primary:hover {
  border-color: var(--app-accent-strong);
  background: var(--app-accent-strong);
}

.dash-btn:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 2px;
}

/* 4 张轻量 KPI 卡片 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.kpi-card {
  display: grid;
  gap: 8px;
  padding: 13px 15px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-card);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: border-color var(--app-motion-fast), background-color var(--app-motion-fast);
}

.kpi-card:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface);
}

.kpi-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 500;
}

.kpi-card-icon {
  color: var(--app-text-muted);
  flex-shrink: 0;
}

.kpi-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.kpi-status-dot.tone-success {
  background: var(--app-success);
}

.kpi-status-dot.tone-warning {
  background: var(--app-warning);
}

.kpi-card-value {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.kpi-card-value strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-2xl);
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi-card-value strong.has-pending {
  color: var(--app-warning);
}

.kpi-card-value small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.kpi-card-value small.tone-success {
  color: var(--app-success);
}

.kpi-card-value small.tone-warning {
  color: var(--app-warning);
}

/* 65% / 35% 非对称 Bento 布局 */
.dashboard-bento {
  display: grid;
  grid-template-columns: minmax(0, 1.85fr) minmax(260px, 1fr);
  gap: 16px;
  align-items: start;
}

.bento-main,
.bento-side {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.dashboard-panel {
  min-width: 0;
  padding: 15px 16px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-card);
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.panel-header h2 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 700;
}

.panel-title-with-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pending-badge {
  min-width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  border-radius: var(--app-radius-pill);
  background: var(--app-warning-soft);
  color: var(--app-warning);
  font-size: var(--app-font-2xs);
  font-weight: 700;
}

.panel-meta {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-family: var(--app-font-mono);
}

.panel-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 500;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
}

.panel-link:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

/* 最近项目：2 列紧凑网格 */
.project-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.project-card {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-bg);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: border-color var(--app-motion-fast), background-color var(--app-motion-fast);
}

.project-card:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

.project-avatar {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 700;
}

.project-avatar.is-primary {
  background: var(--app-accent-soft);
  color: var(--workspace-accent-ink);
}

.project-card-body {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.project-card-body strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 600;
}

.project-card-body small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.project-count-pill {
  flex-shrink: 0;
  min-width: 24px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  border: 1px solid var(--app-border-soft);
  color: var(--app-text-secondary);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* 最近配置：去边框套娃，极淡分割线 */
.config-list {
  display: grid;
}

.config-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 8px;
  margin: 0 -8px;
  width: calc(100% + 16px);
  border: 0;
  border-bottom: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: background-color var(--app-motion-fast);
}

.config-row:last-child {
  border-bottom: 0;
}

.config-row:hover {
  background: var(--app-surface-hover);
}

.config-row--static {
  cursor: default;
}

.config-row--static:hover {
  background: transparent;
}

.config-row-icon {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
}

.config-row-main {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.config-row-main strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 550;
}

.config-row-main small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.config-row-time {
  flex-shrink: 0;
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* 右栏：折叠态健康卡片 */
.health-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 15px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-card);
}

.health-card-icon {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  background: var(--app-success-soft);
  color: var(--app-success);
}

.health-card-copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.health-card-copy strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 600;
}

.health-card-copy small {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  line-height: 1.4;
}

/* 右栏：有待处理事项时的告警列表 */
.risk-list {
  display: grid;
  gap: 8px;
}

.risk-row {
  width: 100%;
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: border-color var(--app-motion-fast), background-color var(--app-motion-fast);
}

.risk-row span {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 650;
}

.risk-row small {
  color: var(--app-text-secondary);
  font-size: var(--app-font-xs);
  line-height: 1.45;
}

.risk-row--danger {
  border-color: color-mix(in srgb, var(--app-danger) 28%, transparent);
  background: var(--app-danger-soft);
}

.risk-row--danger span {
  color: var(--app-danger);
}

.risk-row--warning {
  border-color: color-mix(in srgb, var(--app-warning) 28%, transparent);
  background: var(--app-warning-soft);
}

.risk-row--warning span {
  color: var(--app-warning);
}

.risk-row--info:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-hover);
}

/* 右栏：配置分布比例进度条 */
.dist-list {
  display: grid;
  gap: 10px;
}

.dist-row {
  width: 100%;
  display: grid;
  gap: 5px;
  padding: 2px 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.dist-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--app-font-sm);
}

.dist-row-label {
  color: var(--app-text-secondary);
}

.dist-row:hover .dist-row-label {
  color: var(--app-text-primary);
}

.dist-row-count {
  color: var(--app-text-primary);
  font-family: var(--app-font-mono);
  font-size: var(--app-font-xs);
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.dist-bar-track {
  height: 6px;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  overflow: hidden;
}

.dist-bar-fill {
  height: 100%;
  border-radius: var(--app-radius-pill);
  background: var(--app-text-secondary);
  transition: width var(--app-motion-base), background-color var(--app-motion-fast);
}

.dist-row:first-child .dist-bar-fill {
  background: var(--app-accent);
}

.dist-row:hover .dist-bar-fill {
  background: var(--app-accent);
}

/* 项目类型分布轻量胶囊 */
.type-pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.type-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-bg);
  font-size: var(--app-font-xs);
}

.type-pill span {
  color: var(--app-text-secondary);
}

.type-pill strong {
  color: var(--app-text-primary);
  font-family: var(--app-font-mono);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.panel-empty {
  margin: 0;
  min-height: 68px;
  display: grid;
  place-items: center;
  border: 1px dashed var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg);
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.5;
  text-align: center;
  padding: 12px;
}

@container dashboard (max-width: 860px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-bento {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container dashboard (max-width: 560px) {
  .dashboard-page {
    padding: 14px;
  }

  .project-cards-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
