<template>
  <aside class="console-sidebar" :class="{ collapsed: props.collapsed }">
    <nav class="sidebar-scroll" :aria-label="t('consoleSidebar.navLabel')">
      <section class="sidebar-section sidebar-scope-section">
        <div class="sidebar-scope-block">
          <div class="sidebar-scope-row">
            <WorkspaceScopeSegmentedControl
              class="sidebar-scope-control"
              :model-value="workspaceScope"
              :collapsed="props.collapsed"
              @change="switchWorkspaceScope"
            />
            <button
              type="button"
              class="sidebar-lock-button"
              :aria-label="t('sidebar.lockVault')"
              :title="t('sidebar.lockVault')"
              @click="$emit('lock-vault')"
            >
              <Lock :size="16" />
            </button>
          </div>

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

    </nav>

    <ConsoleSidebarFooter
      :collapsed="props.collapsed"
      @open-settings="$emit('open-settings')"
    />
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { LayoutDashboard, Lock } from 'lucide-vue-next'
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
    void router.push(store.isMemoryPreview ? '/dev-workspace-preview' : '/dev-workspace')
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

.sidebar-scope-row {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.sidebar-scope-row .sidebar-scope-control {
  flex: 1 1 0;
  width: auto;
  min-width: 0;
}

/* 锁定 Vault 是工作区安全状态，放在头部作用域切换旁常驻可见；
   图标按钮紧凑成行，hover 才变危险色，避免整行文字刺激误触 */
.sidebar-lock-button {
  width: 36px;
  flex: 0 0 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 82%, transparent);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-muted);
  color: var(--app-text-muted);
  cursor: pointer;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.sidebar-lock-button:hover {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.sidebar-lock-button:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 2px;
}

.console-sidebar.collapsed .sidebar-scope-row {
  flex-direction: column;
}

.console-sidebar.collapsed .sidebar-lock-button {
  width: 100%;
  flex-basis: 36px;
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
