<template>
  <aside class="console-sidebar" :class="{ collapsed: props.collapsed }">
    <!-- 左侧 60px 常驻一级空间图标轨 -->
    <div class="sidebar-rail" :aria-label="t('consoleSidebar.scopeGroupLabel')">
      <nav class="rail-nav" :aria-label="t('consoleSidebar.navLabel')">
        <RouterLink
          class="rail-item"
          :class="{ active: isDashboardRoute }"
          to="/dashboard"
          :title="t('consoleSidebar.dashboard')"
          :aria-label="t('consoleSidebar.dashboard')"
        >
          <LayoutDashboard :size="18" class="rail-item-icon" />
          <span class="rail-item-label">{{ t('consoleSidebar.dashboard') }}</span>
        </RouterLink>

        <span class="rail-divider" aria-hidden="true" />

        <button
          type="button"
          class="rail-item"
          :class="{
            active: !isDashboardRoute && workspaceScope === 'project',
            'is-scope': isDashboardRoute && workspaceScope === 'project',
          }"
          :aria-pressed="workspaceScope === 'project'"
          :aria-label="t('consoleSidebar.projectSpace')"
          :title="t('consoleSidebar.switchToProjectSpace')"
          @click="switchWorkspaceScope('project')"
        >
          <FolderKanban :size="18" class="rail-item-icon" />
          <span class="rail-item-label">{{ t('titlebarContext.project') }}</span>
        </button>

        <button
          type="button"
          class="rail-item"
          :class="{
            active: !isDashboardRoute && workspaceScope === 'personal',
            'is-scope': isDashboardRoute && workspaceScope === 'personal',
          }"
          :aria-pressed="workspaceScope === 'personal'"
          :aria-label="t('consoleSidebar.personalSpace')"
          :title="t('consoleSidebar.switchToPersonalSpace')"
          @click="switchWorkspaceScope('personal')"
        >
          <UserRound :size="18" class="rail-item-icon" />
          <span class="rail-item-label">{{ t('titlebarContext.personal') }}</span>
        </button>

        <button
          type="button"
          class="rail-item"
          :class="{
            active: !isDashboardRoute && workspaceScope === 'team',
            'is-scope': isDashboardRoute && workspaceScope === 'team',
          }"
          :aria-pressed="workspaceScope === 'team'"
          :aria-label="t('consoleSidebar.teamSpace')"
          :title="t('consoleSidebar.switchToTeamSpace')"
          @click="switchWorkspaceScope('team')"
        >
          <UsersRound :size="18" class="rail-item-icon" />
          <span class="rail-item-label">{{ t('consoleSidebar.teamSpace') }}</span>
        </button>
      </nav>

      <div class="rail-footer">
        <button
          type="button"
          class="rail-util-btn sidebar-ai-button"
          :class="{ 'is-ready': canUseAi }"
          :aria-pressed="props.assistantOpen"
          :aria-label="t('aiAssistant.sidebarTitle')"
          :title="aiTooltip"
          @click="$emit('open-ai-assistant')"
        >
          <span class="rail-ai-icon-wrap">
            <Sparkles :size="17" />
            <span class="rail-ai-dot" :class="{ 'is-ready': canUseAi }" />
          </span>
          <span class="rail-item-label">AI</span>
        </button>

        <button
          type="button"
          class="rail-util-btn sidebar-settings-button"
          :aria-label="t('sidebar.settings')"
          :title="t('sidebar.settings')"
          @click="$emit('open-settings')"
        >
          <Settings :size="17" />
        </button>

        <button
          v-if="!hasNativeTitlebar"
          type="button"
          class="rail-util-btn sidebar-lock-fallback"
          :aria-label="t('sidebar.lockVault')"
          :title="t('sidebar.lockVault')"
          @click="$emit('lock-vault')"
        >
          <Lock :size="16" />
        </button>

        <div class="rail-account-wrap">
          <AccountMenu
            :collapsed="true"
            :show-lock-action="false"
          />
        </div>
      </div>
    </div>

    <!-- 右侧 198px 纯净二级导航栏（可随侧边栏折叠收起） -->
    <div v-if="!props.collapsed" class="sidebar-panel">
      <div class="panel-header">
        <template v-if="workspaceScope === 'project'">
          <div class="panel-header-top">
            <span class="panel-scope-title">
              {{ t('consoleSidebar.projectSpace') }}
              <span v-if="activeProjectCount > 0" class="panel-scope-count">{{ activeProjectCount }}</span>
            </span>
            <button
              type="button"
              class="panel-header-action"
              :aria-label="t('projectManager.switcher.addProject')"
              :title="t('projectManager.switcher.addProject')"
              @click="openProjectCreate"
            >
              <Plus :size="14" />
            </button>
          </div>
          <SidebarProjectSwitcher :collapsed="false" />
        </template>

        <template v-else-if="workspaceScope === 'personal'">
          <div class="panel-personal-card">
            <strong class="panel-personal-title">{{ t('consoleSidebar.personalSpace') }}</strong>
            <span class="panel-personal-meta">
              {{ t('consoleSidebar.personalHint') }} · {{ t('consoleSidebar.itemCount', { count: personalCount }) }}
            </span>
          </div>
        </template>

        <template v-else>
          <div class="panel-header-top">
            <span class="panel-scope-title">{{ t('consoleSidebar.teamSpace') }}</span>
          </div>
          <div class="panel-team-switchers">
            <TeamSwitcher :collapsed="false" />
            <TeamProjectSwitcher v-if="teamWorkspace.context" :collapsed="false" />
          </div>
        </template>
      </div>

      <nav class="panel-scroll" :aria-label="t('consoleSidebar.configGroup')">
        <SidebarConfigNavSection :collapsed="false" />

        <section v-if="workspaceScope === 'team' && teamWorkspace.context" class="sidebar-section">
          <button
            type="button"
            class="sidebar-item"
            :title="t('team.membersTitle')"
            @click="openTeamMembers"
          >
            <UsersRound :size="16" class="sidebar-item-icon" />
            <span class="sidebar-item-label">{{ t('team.membersTitle') }}</span>
            <span v-if="teamsStore.pendingJoinRequestCount > 0" class="sidebar-count-badge">
              {{ teamsStore.pendingJoinRequestCount }}
            </span>
          </button>
          <button
            type="button"
            class="sidebar-item"
            :title="t('team.teamSettings')"
            @click="openTeamSettings"
          >
            <Settings2 :size="16" class="sidebar-item-icon" />
            <span class="sidebar-item-label">{{ t('team.teamSettings') }}</span>
          </button>
        </section>
      </nav>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  FolderKanban,
  LayoutDashboard,
  Lock,
  Plus,
  Settings,
  Settings2,
  Sparkles,
  UserRound,
  UsersRound,
} from 'lucide-vue-next'
import { host } from '@/platform/host'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import type { WorkspaceUiScope } from '@/types/team-workspace'
import TeamProjectSwitcher from '@/components/features/team/TeamProjectSwitcher.vue'
import TeamSwitcher from '@/components/features/team/TeamSwitcher.vue'
import AccountMenu from './AccountMenu.vue'
import SidebarConfigNavSection from './sidebar/SidebarConfigNavSection.vue'
import SidebarProjectSwitcher from './sidebar/SidebarProjectSwitcher.vue'

defineEmits<{
  (e: 'open-settings'): void
  (e: 'open-ai-assistant'): void
  (e: 'lock-vault'): void
}>()

const props = withDefaults(defineProps<{
  collapsed?: boolean
  assistantOpen?: boolean
}>(), {
  collapsed: false,
})

const route = useRoute()
const router = useRouter()
const store = useDevWorkspaceStore()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()
const { canUseAi, defaultProvider } = useAiProviders()
const { t } = useI18n()

const hasNativeTitlebar = computed(() => host.runtime.hasNativeHost)
const isDashboardRoute = computed(() => route.path === '/dashboard')
const workspaceScope = computed<WorkspaceUiScope>(() =>
  teamWorkspace.isTeamScopeActive ? 'team' : store.currentWorkspaceScope,
)
const activeProjectCount = computed(() => store.projects.filter((project) => !project.archived).length)
const personalCount = computed(() => store.workspaceData?.personalItems.length || 0)

const aiTooltip = computed(() => {
  if (canUseAi.value && defaultProvider.value) {
    return `${t('aiAssistant.sidebarTitle')} · ${defaultProvider.value.name} (${defaultProvider.value.model})`
  }
  return `${t('aiAssistant.sidebarTitle')} · ${t('aiAssistant.sidebarSetup')}`
})

function switchWorkspaceScope(scope: WorkspaceUiScope) {
  if (scope === 'team') {
    void teamWorkspace.enterTeamScope().then(() => {
      void router.push('/dev-workspace')
    })
    return
  }
  teamWorkspace.exitTeamScope()
  void store.setWorkspaceScope(scope).then(() => {
    void router.push(store.isMemoryPreview ? '/dev-workspace-preview' : '/dev-workspace')
  })
}

function openProjectCreate() {
  window.dispatchEvent(new CustomEvent('nokuo-open-project-manager-create'))
}

async function openTeamMembers() {
  if (route.path !== '/dev-workspace') {
    await router.push('/dev-workspace')
    await nextTick()
  }
  window.dispatchEvent(new CustomEvent('nokuo-open-team-members'))
}

function openTeamSettings() {
  window.dispatchEvent(new CustomEvent('nokuo-open-team-settings'))
}
</script>

<style scoped>
.console-sidebar {
  height: 100%;
  display: flex;
  flex-direction: row;
  flex-shrink: 0;
  border-right: 1px solid var(--app-border-soft);
  background: var(--workspace-sidebar);
}

/* 1. 左侧 60px 常驻一级空间轨 */
.sidebar-rail {
  width: 60px;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 10px 6px;
  background: var(--workspace-sidebar);
  border-right: 1px solid var(--app-border-soft);
  flex-shrink: 0;
  user-select: none;
}

.console-sidebar.collapsed .sidebar-rail {
  border-right: 0;
}

.rail-nav {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.rail-divider {
  width: 24px;
  height: 1px;
  margin: 4px 0;
  background: var(--app-border);
}

.rail-item {
  position: relative;
  width: 48px;
  min-height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 5px 2px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  text-decoration: none;
  transition:
    background var(--app-motion-fast),
    color var(--app-motion-fast),
    box-shadow var(--app-motion-fast);
}

.rail-item:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.rail-item.is-scope {
  color: var(--app-text-primary);
}

.rail-item.active {
  background: var(--app-surface);
  color: var(--workspace-accent-ink);
  box-shadow: var(--app-shadow-card), inset 0 0 0 1px var(--app-border-soft);
}

.rail-item.active::before {
  content: '';
  position: absolute;
  left: -6px;
  top: 11px;
  bottom: 11px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--app-accent);
}

:global([data-theme="dark"]) .rail-item.active {
  background: var(--app-surface-hover);
  box-shadow: inset 0 0 0 1px var(--app-border);
}

.rail-item:focus-visible,
.rail-util-btn:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 1px;
}

.rail-item-icon {
  flex-shrink: 0;
}

.rail-item-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
  font-weight: 550;
  line-height: 1.1;
}

.rail-item.active .rail-item-label {
  font-weight: 650;
}

.rail-footer {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--app-border-soft);
}

.rail-util-btn {
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
}

.rail-util-btn:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.sidebar-ai-button {
  width: 46px;
  height: 46px;
  flex-direction: column;
  gap: 2px;
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
}

.sidebar-ai-button[aria-pressed="true"] {
  background: var(--workspace-action);
  color: #fff;
}

.sidebar-lock-fallback:hover {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.rail-ai-icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.rail-ai-dot {
  position: absolute;
  top: -2px;
  right: -3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--app-text-placeholder);
  border: 1px solid var(--app-surface-muted);
}

.rail-ai-dot.is-ready {
  background: var(--app-success);
}

.rail-account-wrap {
  width: 38px;
  display: flex;
  justify-content: center;
}

/* 2. 右侧 198px 纯净二级导航栏 */
.sidebar-panel {
  width: 198px;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: color-mix(in srgb, var(--app-surface) 40%, var(--workspace-sidebar));
}

.panel-header {
  display: grid;
  gap: 8px;
  padding: 12px 10px 10px;
  border-bottom: 1px solid var(--app-border-soft);
  flex-shrink: 0;
}

.panel-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 0 2px;
}

.panel-scope-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 650;
  letter-spacing: 0.01em;
}

.panel-scope-count {
  font-family: var(--app-font-mono);
  font-weight: 600;
  color: var(--app-text-muted);
}

.panel-header-action {
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-xs);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
}

.panel-header-action:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.panel-personal-card {
  display: grid;
  gap: 3px;
  padding: 2px 4px;
}

.panel-personal-title {
  color: var(--app-text-primary);
  font-size: var(--app-font-md);
  font-weight: 700;
  line-height: 1.25;
}

.panel-personal-meta {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  line-height: 1.3;
}

.panel-team-switchers {
  display: grid;
  gap: 6px;
}

.panel-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 10px 12px;
}

.sidebar-section {
  display: grid;
  gap: 2px;
  padding: 8px 0;
  border-bottom: 1px solid var(--app-border-soft);
}

.sidebar-section:last-child {
  border-bottom: 0;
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
  text-decoration: none;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
}

.sidebar-item:hover:not(:disabled) {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.sidebar-item-icon {
  flex-shrink: 0;
}

.sidebar-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}

.sidebar-count-badge {
  min-width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 5px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-2xs);
  font-weight: 700;
}
</style>
