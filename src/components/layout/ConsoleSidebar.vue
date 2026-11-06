<template>
  <aside class="console-sidebar" :class="{ collapsed: props.collapsed }">
    <nav class="sidebar-scroll" :aria-label="t('consoleSidebar.navLabel')">
      <section class="sidebar-section sidebar-scope-section">
        <div class="sidebar-scope-block">
          <WorkspaceScopeSegmentedControl
            :model-value="workspaceScope"
            :collapsed="props.collapsed"
            @change="switchWorkspaceScope"
          />

          <SidebarProjectSwitcher v-if="workspaceScope === 'project'" :collapsed="props.collapsed" />
        </div>
      </section>

      <section class="sidebar-section">
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/dashboard' }" to="/dashboard">
          <LayoutDashboard :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.dashboard') }}</span>
        </RouterLink>
      </section>

      <SidebarConfigNavSection :collapsed="props.collapsed" />

      <section class="sidebar-section">
        <div v-if="!props.collapsed" class="sidebar-label">{{ t('consoleSidebar.knowledgeGroup') }}</div>
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/docs/notes' }" to="/docs/notes">
          <BookOpen :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.notes') }}</span>
        </RouterLink>
        <!--
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/docs/snippets' }" to="/docs/snippets">
          <Puzzle :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.snippets') }}</span>
        </RouterLink>
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/docs/diaries' }" to="/docs/diaries">
          <Calendar :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.diaries') }}</span>
        </RouterLink>
        -->
      </section>

      <section class="sidebar-section">
        <div v-if="!props.collapsed" class="sidebar-label">{{ t('consoleSidebar.toolsGroup') }}</div>
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/recent' }" to="/recent">
          <Clock :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.recent') }}</span>
        </RouterLink>
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/favorites' }" to="/favorites">
          <Star :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.favorites') }}</span>
        </RouterLink>
        <RouterLink class="sidebar-item" :class="{ active: route.path === '/trash' }" to="/trash">
          <Trash2 :size="17" />
          <span v-if="!props.collapsed">{{ t('consoleSidebar.trash') }}</span>
        </RouterLink>
      </section>
    </nav>

    <ConsoleSidebarFooter
      :collapsed="props.collapsed"
      @open-settings="$emit('open-settings')"
      @lock-vault="$emit('lock-vault')"
    />
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  BookOpen,
  Calendar,
  Clock,
  LayoutDashboard,
  Puzzle,
  Star,
  Trash2,
} from 'lucide-vue-next'
import { useDevWorkspaceStore, type WorkspaceScope } from '@/stores/devWorkspace'
import SidebarConfigNavSection from './sidebar/SidebarConfigNavSection.vue'
import ConsoleSidebarFooter from './sidebar/ConsoleSidebarFooter.vue'
import SidebarProjectSwitcher from './sidebar/SidebarProjectSwitcher.vue'
import WorkspaceScopeSegmentedControl from './sidebar/WorkspaceScopeSegmentedControl.vue'

defineEmits<{
  (e: 'open-settings'): void
  (e: 'lock-vault'): void
}>()

const props = withDefaults(defineProps<{
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const route = useRoute()
const store = useDevWorkspaceStore()
const { t } = useI18n()

const workspaceScope = computed(() => store.currentWorkspaceScope)
const router = useRouter()

function switchWorkspaceScope(scope: WorkspaceScope) {
  if (workspaceScope.value === scope) return
  void store.setWorkspaceScope(scope).then(() => {
    void router.push('/dev-workspace')
  })
}
</script>

<style scoped>
.console-sidebar {
  width: 228px;
  height: 100%;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--app-border-soft);
  background: var(--app-surface-muted);
  flex-shrink: 0;
}

.console-sidebar.collapsed {
  width: 88px;
}

.sidebar-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
}

.sidebar-section {
  display: grid;
  gap: var(--app-space-05);
  padding: var(--app-space-15) 0;
  border-bottom: 1px solid color-mix(in srgb, var(--app-border-soft) 68%, transparent);
}

.sidebar-section:last-child {
  border-bottom: 0;
}

.sidebar-scope-section {
  padding-top: 0;
}

.sidebar-scope-block {
  position: relative;
  display: grid;
  gap: 6px;
}

.sidebar-label {
  padding: 0 10px var(--app-space-1);
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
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
  text-decoration: none;
}

.console-sidebar.collapsed .sidebar-item {
  justify-content: center;
  padding-left: 0;
  padding-right: 0;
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

</style>
