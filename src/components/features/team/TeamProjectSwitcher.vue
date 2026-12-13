<template>
  <div ref="switcherRef" class="team-project-switcher">
    <button
      type="button"
      class="team-project-switcher__trigger"
      :class="{ 'is-collapsed': props.collapsed, 'is-open': open }"
      :title="currentLabel"
      @click="handleTriggerClick"
    >
      <FolderKanban :size="15" />
      <span v-if="!props.collapsed" class="team-project-switcher__name">{{ currentLabel }}</span>
      <ChevronRight v-if="!props.collapsed" :size="14" class="team-project-switcher__caret" />
    </button>

    <Teleport to="body">
      <div v-if="open" ref="panelRef" class="team-project-switcher__popover" :style="panelStyle">
        <button
          type="button"
          class="team-project-switcher__item"
          :class="{ active: workspace.currentProjectId === null }"
          @click="selectProject(null)"
        >
          <Globe :size="14" />
          <span class="team-project-switcher__item-name">{{ t('team.publicZone') }}</span>
          <Check v-if="workspace.currentProjectId === null" :size="14" class="team-project-switcher__check" />
        </button>

        <div v-if="activeProjects.length > 0" class="team-project-switcher__list">
          <div
            v-for="project in activeProjects"
            :key="project.id"
            class="team-project-switcher__row"
            :class="{ active: workspace.currentProjectId === project.id }"
          >
            <button type="button" class="team-project-switcher__item" @click="selectProject(project.id)">
              <Folder :size="14" />
              <span class="team-project-switcher__item-name">{{ project.name }}</span>
            </button>
            <span v-if="workspace.canEdit && !writeDisabled" class="team-project-switcher__actions">
              <button type="button" :title="t('team.editProject')" @click.stop="openProjectEditor(project)"><Pencil :size="12" /></button>
              <button type="button" :title="t('team.archiveProject')" @click.stop="archiveProject(project)"><Archive :size="12" /></button>
              <button type="button" :title="t('team.deleteProject')" @click.stop="deleteProject(project)"><Trash2 :size="12" /></button>
            </span>
            <Check v-if="workspace.currentProjectId === project.id" :size="14" class="team-project-switcher__check" />
          </div>
        </div>

        <template v-if="archivedProjects.length > 0">
          <div class="team-project-switcher__section-label">{{ t('team.archivedProjects') }}</div>
          <div
            v-for="project in archivedProjects"
            :key="project.id"
            class="team-project-switcher__row"
          >
            <span class="team-project-switcher__item team-project-switcher__item--archived">
              <Archive :size="14" />
              <span class="team-project-switcher__item-name">{{ project.name }}</span>
            </span>
            <span v-if="workspace.canEdit && !writeDisabled" class="team-project-switcher__actions">
              <button type="button" :title="t('team.restoreProject')" @click.stop="restoreProject(project)"><ArchiveRestore :size="12" /></button>
              <button type="button" :title="t('team.deleteProject')" @click.stop="deleteProject(project)"><Trash2 :size="12" /></button>
            </span>
          </div>
        </template>

        <div v-if="workspace.canEdit" class="team-project-switcher__create">
          <input
            v-model="newProjectName"
            type="text"
            :disabled="writeDisabled"
            :placeholder="t('team.projectNamePlaceholder')"
            @keydown.enter="createProject"
            @keydown.stop
          />
          <AppButton variant="secondary" :disabled="writeDisabled || !newProjectName.trim() || creating" @click="createProject">
            <Plus :size="14" />{{ t('team.newProject') }}
          </AppButton>
        </div>
        <button
          v-if="workspace.data.projects.length > 0"
          type="button"
          class="team-project-switcher__manage"
          @click="openManageProjects"
        >
          <FolderKanban :size="13" />{{ t('team.manageProjects') }}
        </button>
      </div>
    </Teleport>

    <AppDialog v-model="editDialogOpen" :title="t('team.editProject')" width="480px">
      <div class="team-project-form">
        <FormField :label="t('team.projectNamePlaceholder')" required orientation="vertical">
          <Input v-model="editForm.name" maxlength="80" />
        </FormField>
        <FormField :label="t('team.projectAffiliationLabel')" orientation="vertical">
          <Input v-model="editForm.affiliation" :placeholder="t('team.projectAffiliationPlaceholder')" maxlength="80" />
        </FormField>
        <FormField :label="t('team.projectTagsLabel')" orientation="vertical">
          <Input v-model="editForm.tagsText" :placeholder="t('team.projectTagsPlaceholder')" maxlength="160" />
        </FormField>
        <FormField :label="t('team.projectNotesLabel')" orientation="vertical">
          <textarea v-model="editForm.notes" class="team-project-textarea" rows="3" :placeholder="t('team.projectNotesPlaceholder')" />
        </FormField>
      </div>
      <template #footer>
        <div class="team-project-dialog-actions">
          <AppButton variant="secondary" @click="editDialogOpen = false">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="primary" :disabled="savingProject || !editForm.name.trim()" @click="saveProjectEdit">{{ t('common.save') }}</AppButton>
        </div>
      </template>
    </AppDialog>

    <AppDialog v-model="manageDialogOpen" :title="t('team.manageProjects')" width="560px">
      <div class="team-project-manage-list">
        <div v-for="project in workspace.data.projects" :key="project.id" class="team-project-manage-row">
          <div class="team-project-manage-main">
            <strong>{{ project.name }}<span v-if="project.archived" class="team-project-archived-badge"> · {{ t('team.archivedProjects') }}</span></strong>
            <small v-if="project.affiliation || project.tags.length">{{ [project.affiliation, ...project.tags].filter(Boolean).join(' · ') }}</small>
            <small v-if="project.notes">{{ project.notes }}</small>
          </div>
          <div v-if="workspace.canEdit && !writeDisabled" class="team-project-manage-actions">
            <AppButton variant="ghost" @click="openProjectEditor(project)">{{ t('team.editProject') }}</AppButton>
            <AppButton v-if="!project.archived" variant="ghost" @click="archiveProject(project)">{{ t('team.archiveProject') }}</AppButton>
            <AppButton v-else variant="ghost" @click="restoreProject(project)">{{ t('team.restoreProject') }}</AppButton>
            <AppButton variant="ghost" @click="deleteProject(project)">{{ t('team.deleteProject') }}</AppButton>
          </div>
        </div>
      </div>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Archive, ArchiveRestore, Check, ChevronRight, Folder, FolderKanban, Globe, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import type { Project } from '@/stores/devWorkspace'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { Input } from '@/components/ui/input'
import { useEventListener } from '@/hooks/use-event-listener'

const props = withDefaults(defineProps<{ collapsed?: boolean }>(), { collapsed: false })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const workspace = useTeamWorkspaceStore()

const open = ref(false)
const newProjectName = ref('')
const creating = ref(false)
const editingProjectId = ref<string | null>(null)
const editDialogOpen = ref(false)
const manageDialogOpen = ref(false)
const savingProject = ref(false)
const editForm = reactive({ name: '', affiliation: '', tagsText: '', notes: '' })
const switcherRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})

const writeDisabled = computed(() => workspace.status === 'rotating' || workspace.status === 'offline')
const activeProjects = computed(() => workspace.data.projects.filter((project) => !project.archived))
const archivedProjects = computed(() => workspace.data.projects.filter((project) => project.archived))
const currentLabel = computed(() => {
  if (workspace.currentProjectId === null) return t('team.publicZone')
  return workspace.data.projects.find((project) => project.id === workspace.currentProjectId)?.name || t('team.publicZone')
})

useEventListener('mousedown', (event: Event) => {
  if (!open.value) return
  const target = event.target as Node | null
  if (!target) return
  if (switcherRef.value?.contains(target) || panelRef.value?.contains(target)) return
  open.value = false
}, document)
useEventListener('resize', updatePosition)
useEventListener('scroll', updatePosition, window, { capture: true })

function handleTriggerClick(event: MouseEvent) {
  triggerRef.value = event.currentTarget as HTMLElement
  open.value = !open.value
  if (open.value) void nextTick(updatePosition)
}

function updatePosition() {
  if (!open.value || !triggerRef.value) return
  const rect = triggerRef.value.getBoundingClientRect()
  const viewportPadding = 8
  const estimatedPanelHeight = 420
  const top = Math.min(
    Math.max(viewportPadding, rect.top),
    Math.max(viewportPadding, window.innerHeight - estimatedPanelHeight - viewportPadding),
  )
  panelStyle.value = { position: 'fixed', top: `${top}px`, left: `${rect.right - 80}px` }
}

function selectProject(projectId: string | null) {
  workspace.setCurrentProject(projectId)
  open.value = false
  if (route.path === '/dashboard') {
    void router.push('/dev-workspace')
  }
}

async function createProject() {
  const name = newProjectName.value.trim()
  if (!name || creating.value || writeDisabled.value) return
  creating.value = true
  try {
    const project = await workspace.createProject(name)
    newProjectName.value = ''
    workspace.setCurrentProject(project.id)
    open.value = false
    if (route.path === '/dashboard') {
      void router.push('/dev-workspace')
    }
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  } finally {
    creating.value = false
  }
}

function openManageProjects() {
  open.value = false
  manageDialogOpen.value = true
}

function openProjectEditor(project: Project) {
  open.value = false
  editingProjectId.value = project.id
  editForm.name = project.name
  editForm.affiliation = project.affiliation || ''
  editForm.tagsText = (project.tags || []).join(', ')
  editForm.notes = project.notes || ''
  editDialogOpen.value = true
}

async function saveProjectEdit() {
  if (!editingProjectId.value || !editForm.name.trim() || savingProject.value) return
  savingProject.value = true
  try {
    const tags = editForm.tagsText.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean)
    await workspace.updateProject(editingProjectId.value, {
      name: editForm.name.trim(),
      affiliation: editForm.affiliation.trim(),
      tags,
      notes: editForm.notes.trim() || undefined,
    })
    editDialogOpen.value = false
    editingProjectId.value = null
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  } finally {
    savingProject.value = false
  }
}

async function archiveProject(project: Project) {
  try {
    await workspace.updateProject(project.id, { archived: true })
    if (workspace.currentProjectId === project.id) workspace.setCurrentProject(null)
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function restoreProject(project: Project) {
  try {
    await workspace.updateProject(project.id, { archived: false })
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function deleteProject(project: Project) {
  const confirmed = await confirmDialogService.confirm({
    title: t('team.deleteProject'),
    message: t('team.deleteProjectConfirm'),
    confirmLabel: t('team.deleteProject'),
    tone: 'danger',
  })
  if (!confirmed) return
  try {
    await workspace.deleteProject(project.id)
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}
</script>

<style scoped>
.team-project-switcher { position: relative; }

.team-project-switcher__trigger {
  width: 100%;
  min-height: 34px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 94%, var(--app-surface-muted));
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  text-align: left;
}

.team-project-switcher__trigger.is-collapsed { justify-content: center; padding-left: 0; padding-right: 0; }
.team-project-switcher__trigger:hover, .team-project-switcher__trigger.is-open { color: var(--app-text-primary); border-color: var(--workspace-accent-line); }
.team-project-switcher__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.team-project-switcher__caret { flex: 0 0 auto; color: var(--app-text-muted); }

.team-project-switcher__popover {
  z-index: 60;
  width: 300px;
  max-width: calc(100vw - 16px);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 8px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover, 0 12px 32px rgba(15, 23, 42, 0.16));
}

.team-project-switcher__section-label {
  padding: 8px 8px 4px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 700;
}

.team-project-switcher__row {
  display: flex;
  align-items: center;
  gap: 4px;
  border-radius: var(--app-radius-md);
}

.team-project-switcher__row.active { background: var(--workspace-accent-soft); }
.team-project-switcher__row:hover { background: var(--app-surface-hover); }
.team-project-switcher__row.active:hover { background: var(--workspace-accent-soft); }

.team-project-switcher__item {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  text-align: left;
}

.team-project-switcher__item--archived { cursor: default; opacity: 0.7; }
.team-project-switcher__row.active .team-project-switcher__item { color: var(--workspace-accent-ink); }
.team-project-switcher__item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.team-project-switcher__check { color: var(--workspace-accent-ink); flex: 0 0 auto; margin-right: 6px; }

.team-project-switcher__actions { display: inline-flex; gap: 2px; padding-right: 4px; }
.team-project-switcher__actions button {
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
.team-project-switcher__actions button:hover { background: var(--app-surface); color: var(--app-text-primary); }

.team-project-switcher__rename { display: flex; gap: 6px; padding: 6px 4px; }
.team-project-switcher__rename input, .team-project-switcher__create input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-sm);
}

.team-project-switcher__create {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--app-border-soft);
}

.team-project-switcher__manage {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  margin-top: 6px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 600;
}
.team-project-switcher__manage:hover { background: var(--app-surface-hover); color: var(--app-text-primary); }

.team-project-form { display: grid; gap: var(--app-space-3); }
.team-project-textarea {
  width: 100%;
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-sm);
  resize: vertical;
}
.team-project-dialog-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }
.team-project-manage-list { display: grid; gap: var(--app-space-2); }
.team-project-manage-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
}
.team-project-manage-main { display: grid; gap: 2px; min-width: 0; }
.team-project-manage-main small { color: var(--app-text-muted); font-size: var(--app-font-xs); }
.team-project-archived-badge { color: var(--app-text-muted); font-size: var(--app-font-xs); font-weight: 500; }
.team-project-manage-actions { display: flex; gap: 4px; flex-wrap: wrap; }
</style>
