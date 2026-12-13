<template>
  <div ref="projectSwitcherRef" class="sidebar-project-switcher">
    <button
      type="button"
      class="sidebar-project-switcher__trigger"
      :class="{ 'is-collapsed': props.collapsed, 'is-open': projectSwitcherOpen }"
      :title="projectTriggerTitle"
      @click="handleProjectTriggerClick"
    >
      <FolderKanban :size="15" class="sidebar-project-switcher__icon" />
      <span v-if="!props.collapsed" class="sidebar-project-switcher__name">{{ currentProjectName }}</span>
      <ChevronsUpDown v-if="!props.collapsed" :size="13" class="sidebar-project-switcher__caret" />
    </button>

    <Teleport to="body">
      <div
        v-if="projectSwitcherOpen && hasProjects"
        ref="projectSwitcherPanelRef"
        class="sidebar-project-switcher__popover"
        :style="projectSwitcherPanelStyle"
      >
        <ProjectSwitcherPanel @close="closeProjectSwitcher" />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronsUpDown, FolderKanban } from 'lucide-vue-next'
import { useDevWorkspaceStore, type Project } from '@/stores/devWorkspace'
import ProjectSwitcherPanel from '@/components/features/projects/ProjectSwitcherPanel.vue'
import { useEventListener } from '@/hooks/use-event-listener'

const OPEN_PROJECT_MANAGER_CREATE_EVENT = 'nokuo-open-project-manager-create'

const props = withDefaults(defineProps<{
  collapsed?: boolean
}>(), {
  collapsed: false,
})

const store = useDevWorkspaceStore()
const { t } = useI18n()
const projectSwitcherOpen = ref(false)
const projectSwitcherRef = ref<HTMLElement | null>(null)
const projectSwitcherTriggerRef = ref<HTMLElement | null>(null)
const projectSwitcherPanelRef = ref<HTMLElement | null>(null)
const projectSwitcherPanelStyle = ref<Record<string, string>>({})

const hasProjects = computed(() => store.projects.length > 0)
const currentProjectId = computed(() => store.currentProjectId)
const currentProjectName = computed(() => {
  if (!hasProjects.value) return t('titlebarContext.addProject')
  if (!currentProjectId.value) return t('titlebarContext.selectProject')
  const project = store.projects.find((item: Project) => item.id === currentProjectId.value)
  return project?.name || t('titlebarContext.selectProject')
})
const projectTriggerTitle = computed(() => (
  hasProjects.value ? t('titlebarContext.switchProject') : t('titlebarContext.addProject')
))

useEventListener('mousedown', handleProjectSwitcherDocumentMouseDown, document)
useEventListener('resize', updateProjectSwitcherPosition)
useEventListener('scroll', updateProjectSwitcherPosition, window, { capture: true })

function handleProjectTriggerClick(event: MouseEvent) {
  projectSwitcherTriggerRef.value = event.currentTarget as HTMLElement
  if (!hasProjects.value) {
    window.dispatchEvent(new CustomEvent(OPEN_PROJECT_MANAGER_CREATE_EVENT))
    return
  }

  projectSwitcherOpen.value = !projectSwitcherOpen.value
  if (projectSwitcherOpen.value) {
    void nextTick(updateProjectSwitcherPosition)
  }
}

function closeProjectSwitcher() {
  projectSwitcherOpen.value = false
}

function updateProjectSwitcherPosition() {
  if (!projectSwitcherOpen.value) return
  const trigger = projectSwitcherTriggerRef.value
  if (!trigger) return

  const rect = trigger.getBoundingClientRect()
  const viewportPadding = 10
  const estimatedPanelHeight = 380
  const estimatedPanelWidth = 292

  const belowSpace = window.innerHeight - rect.bottom - viewportPadding
  const top = belowSpace >= 260
    ? rect.bottom + 6
    : Math.max(viewportPadding, window.innerHeight - estimatedPanelHeight - viewportPadding)
  const left = Math.min(
    Math.max(viewportPadding, rect.left),
    Math.max(viewportPadding, window.innerWidth - estimatedPanelWidth - viewportPadding),
  )

  projectSwitcherPanelStyle.value = {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
  }
}

function handleProjectSwitcherDocumentMouseDown(event: Event) {
  if (!projectSwitcherOpen.value) return

  const target = event.target as Node | null
  if (!target) return
  if (projectSwitcherRef.value?.contains(target)) return
  if (projectSwitcherPanelRef.value?.contains(target)) return

  closeProjectSwitcher()
}
</script>

<style scoped>
.sidebar-project-switcher {
  position: relative;
}

.sidebar-project-switcher__trigger {
  width: 100%;
  min-height: 35px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-primary);
  box-shadow: var(--app-shadow-card);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-base);
  text-align: left;
  transition:
    background var(--app-motion-fast),
    color var(--app-motion-fast),
    border-color var(--app-motion-fast),
    box-shadow var(--app-motion-fast);
}

.sidebar-project-switcher__trigger.is-collapsed {
  justify-content: center;
  padding-left: 0;
  padding-right: 0;
}

.sidebar-project-switcher__trigger:hover,
.sidebar-project-switcher__trigger.is-open {
  border-color: var(--app-border-strong);
  background: var(--app-surface);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
}

.sidebar-project-switcher__trigger:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 1px;
}

.sidebar-project-switcher__icon {
  flex-shrink: 0;
  color: var(--workspace-accent-ink);
}

.sidebar-project-switcher__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.sidebar-project-switcher__caret {
  flex: 0 0 auto;
  color: var(--app-text-muted);
}

.sidebar-project-switcher__popover {
  z-index: 60;
}
</style>
