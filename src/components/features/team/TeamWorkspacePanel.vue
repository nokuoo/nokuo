<template>
  <div class="team-workspace-panel">
    <div ref="contentRef" class="team-workspace-content" @scroll.passive="handleContentScroll">
      <template v-if="showWelcome">
        <TeamWelcome
          @open-create="createDialogOpen = true"
          @open-join="joinDialogOpen = true"
          @open-recovery="recoveryDialogOpen = true"
          @open-account="openAccountSettings"
        />
      </template>

      <template v-else-if="teamWorkspace.context">
        <AppAlert
          v-if="teamWorkspace.status === 'rotating'"
          :title="t('team.rotatingTitle')"
          type="warning"
        >
          {{ t('team.rotatingDesc') }}
        </AppAlert>
        <AppAlert
          v-else-if="teamWorkspace.status === 'offline'"
          :title="t('team.offlineTitle')"
          type="error"
        >
          {{ t('team.offlineDesc') }}
          <AppButton variant="secondary" @click="refreshNow">{{ t('team.retry') }}</AppButton>
        </AppAlert>
        <div v-else-if="draftKeptBanner" class="team-banner">
          <span>{{ t('team.draftKept') }}</span>
          <AppButton variant="secondary" @click="saveDraftAsNew">{{ t('team.conflictSaveAsNew') }}</AppButton>
        </div>

        <section ref="summaryRef" class="team-summary" :class="{ 'is-stuck': isSummaryStuck }">
          <div class="team-summary__main">
            <div class="team-summary__eyebrow">
              <span>{{ currentTeamName }} · {{ t(`settings.team.roles.${teamWorkspace.role}`) }}</span>
              <button
                type="button"
                class="team-sync-badge"
                :class="syncBadgeClass"
                :title="t('team.refreshNow')"
                @click="refreshNow"
              >
                <component :is="syncBadgeIcon" :size="11" />
                {{ syncBadgeLabel }}
              </button>
            </div>
            <h1 class="team-summary__title">{{ workspaceTitle }}</h1>
          </div>

          <DevWorkspaceNav
            v-model:searchQuery="searchQuery"
            v-model:filterMode="filterMode"
            v-model:sortMode="sortMode"
            class="team-summary__filters"
          />

          <div class="team-summary__view-switcher" role="group" :aria-label="t('devWorkspace.toolbar.ariaLabel')">
            <button type="button" class="toolbar-view-switcher__button" :class="{ active: viewMode === 'grid' }" :title="t('devWorkspace.gridViewHint')" @click="viewMode = 'grid'">
              {{ t('devWorkspace.gridView') }}
            </button>
            <button type="button" class="toolbar-view-switcher__button" :class="{ active: viewMode === 'list' }" :title="t('devWorkspace.listViewHint')" @click="viewMode = 'list'">
              {{ t('devWorkspace.listView') }}
            </button>
          </div>

          <div class="team-summary__actions">
            <WorkspaceActionButton
              v-if="teamWorkspace.canEdit"
              variant="primary"
              :title="t('team.addConfig')"
              :disabled="actionDisabled"
              @click="startAdd"
            >
              <Plus :size="14" />{{ t('team.addConfig') }}
            </WorkspaceActionButton>
            <WorkspaceActionButton
              v-if="teamWorkspace.canEdit"
              variant="secondary"
              :title="`${t('devWorkspace.pasteRecognitionHint')} (${pasteShortcutLabel})`"
              :disabled="actionDisabled"
              @click="handleOpenPasteFromPicker()"
            >
              <ClipboardPaste :size="14" />{{ t('devWorkspace.pasteRecognition') }}
              <kbd class="action-kbd">{{ pasteShortcutLabel }}</kbd>
            </WorkspaceActionButton>
            <WorkspaceActionButton variant="secondary" @click="membersDialogOpen = true">
              <UsersRound :size="14" />{{ t('team.membersTitle') }}
              <span v-if="teamsStore.pendingJoinRequestCount > 0" class="team-summary__pending-badge">
                {{ teamsStore.pendingJoinRequestCount }}
              </span>
            </WorkspaceActionButton>
            <WorkspaceActionButton dropdown variant="ghost" :title="t('devWorkspace.moreActions')" :aria-label="t('devWorkspace.moreActions')">
              <MoreHorizontal :size="16" />
              <template #content>
                <DropdownMenuItem>
                  <button class="team-menu-entry" type="button" @click="refreshNow">
                    <RefreshCw :size="14" />{{ t('team.refreshNow') }}
                  </button>
                </DropdownMenuItem>
                <DropdownMenuItem v-if="teamWorkspace.canEdit && !actionDisabled">
                  <button class="team-menu-entry" type="button" @click="shareDialogOpen = true">
                    <CopyPlus :size="14" />{{ t('team.copyFromLocal') }}
                  </button>
                </DropdownMenuItem>
                <DropdownMenuItem v-if="teamWorkspace.canManage">
                  <button class="team-menu-entry" type="button" @click="rotationDialogOpen = true">
                    <RefreshCcw :size="14" />{{ t('team.rotateKeys') }}
                  </button>
                </DropdownMenuItem>
                <DropdownMenuItem v-if="teamWorkspace.role === 'owner'">
                  <button class="team-menu-entry" type="button" @click="recoveryDialogOpen = true">
                    <KeyRound :size="14" />{{ t('team.useRecoveryCode') }}
                  </button>
                </DropdownMenuItem>
              </template>
            </WorkspaceActionButton>
          </div>
        </section>

        <TeamDashboard
          v-if="teamWorkspace.currentModule === 'all' && !searchQuery.trim()"
          :member-count="teamsStore.members.length"
          :pending-approvals="teamsStore.pendingJoinRequestCount"
          @open-members="membersDialogOpen = true"
          @open-item="handleOpenDetail"
        />

        <WorkspaceCardList
          v-if="displayedItems.length > 0"
          class="team-results"
          :groups="cardGroups"
          :layout="viewMode"
          :scroll-element="contentRef"
          :preceding-elements="cardListHeaders"
        >
          <template #default="{ item }">
            <ConfigCard
              :item="item"
              :layout="viewMode"
              :readonly="teamWorkspace.isViewer || actionDisabled"
              @edit="handleEdit"
              @delete="handleDelete"
              @clone="handleClone"
              @move="handleMoveStart"
              @toggle-status="handleToggleStatus"
              @rotate="handleRotate"
              @connect-ssh="handleConnectSsh"
              @open-detail="handleOpenDetail"
            />
          </template>
        </WorkspaceCardList>

        <AppEmptyState v-else :description="emptyDescription">
          <template #default>
            <div class="team-empty-actions">
              <p class="team-empty-copy">{{ t('team.noConfigsDesc') }}</p>
              <div class="team-empty-buttons">
                <AppButton v-if="teamWorkspace.canEdit" variant="primary" :disabled="actionDisabled" @click="startAdd">
                  <Plus :size="14" />{{ t('team.addConfig') }}
                </AppButton>
                <AppButton v-if="teamWorkspace.canEdit" variant="secondary" :disabled="actionDisabled" @click="handleOpenPasteFromPicker()">
                  <ClipboardPaste :size="14" />{{ t('devWorkspace.pasteRecognition') }}
                  <kbd class="action-kbd">{{ pasteShortcutLabel }}</kbd>
                </AppButton>
                <AppButton v-if="teamWorkspace.canEdit" variant="secondary" :disabled="actionDisabled" @click="shareDialogOpen = true">
                  <CopyPlus :size="14" />{{ t('team.copyFromLocal') }}
                </AppButton>
              </div>
            </div>
          </template>
        </AppEmptyState>
      </template>
    </div>

    <ConfigDetailDrawer
      v-model="detailOpen"
      :item="detailItem"
      :readonly="teamWorkspace.isViewer || actionDisabled"
      :on-persist-notes="persistTeamNotes"
      :on-apply-patch="applyTeamDetailPatch"
      @edit="handleEditFromDetail"
      @create-derived="handleCreateDerivedFromDetail"
    />

    <ConfigEditorDrawer
      v-model="editorOpen"
      :item="editingItem"
      :initial-type="selectedModuleType"
      :initial-form-data="prefillFormData"
      :group-name="workspaceTitle"
      :saving="teamWorkspace.isSaving"
      is-team-context
      @add="handleAdd"
      @update="handleUpdate"
      @openImport="handleOpenImportFromPaste"
    />

    <ModulePickerModal
      v-model="modulePickerOpen"
      :initial-category="pickerCategory"
      @select="handleModuleSelect"
      @pasteRecognize="handleOpenPasteFromPicker"
    />

    <PasteRecognitionDrawer
      v-model="showTeamPasteDrawer"
      v-model:pasteText="teamPasteTextProxy"
      v-model:selectedType="teamParsedTargetType"
      :group-name="workspaceTitle"
      :recognition-result="teamRecognitionResult"
      :recognition-state="teamRecognitionState"
      :initial-type="null"
      :type-options="teamConfigTypeOptions"
      :is-team-context="true"
      :can-batch-apply="!teamWorkspace.isViewer"
      :can-direct-save="!teamWorkspace.isViewer"
      @update:recognition-result="setTeamRecognitionResult"
      @paste="handleTeamPasteCapture"
      @recognize="recognizeTeamPaste"
      @clear="clearTeamPasteRecognition"
      @apply="handleApplyTeamPaste"
      @saveDirect="handleSaveDirectTeamPaste"
      @applyAll="handleApplyAllTeamPaste"
      @back="resetTeamRecognition"
      @openImport="handleOpenImportFromPaste"
    />

    <SshTerminalDrawer
      v-model="sshTerminalDrawerVisible"
      :item="sshTerminalItem"
    />

    <AppDialog v-model="moveDialogOpen" :title="t('team.moveToPosition')" width="480px">
      <div class="team-move-dialog">
        <p>{{ t('team.moveToPosition') }}: {{ movingItem?.name || '' }}</p>
        <p v-if="moveOptions.length === 0" class="team-empty-copy">{{ t('team.noMoveTarget') }}</p>
        <AppSelect v-else v-model="moveTargetProjectId" :options="moveOptions" />
        <div class="team-move-actions">
          <AppButton variant="secondary" @click="moveDialogOpen = false">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="primary" :disabled="moveOptions.length === 0 || !moveTargetProjectId" @click="handleMoveConfirm">
            {{ t('devWorkspace.move') }}
          </AppButton>
        </div>
      </div>
    </AppDialog>

    <TeamCreateDialog v-model="createDialogOpen" @created="handleTeamCreated" />
    <TeamJoinDialog v-model="joinDialogOpen" />
    <TeamMemberPanel
      v-model="membersDialogOpen"
      @open-rotation="rotationDialogOpen = true"
      @left-team="handleLeftTeam"
    />
    <TeamRecoveryDialog v-model="recoveryDialogOpen" />
    <TeamRotationDialog v-model="rotationDialogOpen" />
    <TeamShareDialog v-model="shareDialogOpen" allow-pick-local />
    <TeamConflictDialog
      v-model="conflictDialogOpen"
      @draft-kept="draftKeptBanner = true"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  CloudOff,
  CopyPlus,
  KeyRound,
  LoaderCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  UsersRound,
} from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { notificationService } from '@/services/notification-service'
import { useAccountStore } from '@/stores/account'
import { useDevWorkspaceStore, type ConfigItem } from '@/stores/devWorkspace'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import ConfigCard from '@/components/features/dev-workspace/ConfigCard.vue'
import ConfigDetailDrawer from '@/components/features/dev-workspace/ConfigDetailDrawer.vue'
import ConfigEditorDrawer from '@/components/features/dev-workspace/ConfigEditorDrawer.vue'
import DevWorkspaceNav from '@/components/features/dev-workspace/DevWorkspaceNav.vue'
import ModulePickerModal from '@/components/features/dev-workspace/ModulePickerModal.vue'
import PasteRecognitionDrawer from '@/components/features/dev-workspace/PasteRecognitionDrawer.vue'
import SshTerminalDrawer from '@/components/features/dev-workspace/SshTerminalDrawer.vue'
import WorkspaceActionButton from '@/components/features/dev-workspace/WorkspaceActionButton.vue'
import WorkspaceCardList from '@/components/features/dev-workspace/WorkspaceCardList.vue'
import {
  getConfigCategories,
  type ConfigCategoryId,
  type ConfigTemplateSelection,
} from '@/components/features/dev-workspace/templates'
import { validateTemplateDraft } from '@/components/features/dev-workspace/templates/validation'
import {
  buildConfigPayload,
  filterWorkspaceItems,
  getConfigTypeLabel,
  getConfigTypeOptions,
  sortWorkspaceItems,
  type WorkspaceFilterMode,
  type WorkspaceSortMode,
} from '@/components/features/dev-workspace/devWorkspaceSchema'
import { usePasteRecognition } from '@/components/features/dev-workspace/usePasteRecognition'
import { buildConfigDraftFromParsedPaste, type PasteRecognitionResult } from '@/components/features/dev-workspace/paste-recognition'
import TeamConflictDialog from './TeamConflictDialog.vue'
import TeamCreateDialog from './TeamCreateDialog.vue'
import TeamDashboard from './TeamDashboard.vue'
import TeamJoinDialog from './TeamJoinDialog.vue'
import TeamMemberPanel from './TeamMemberPanel.vue'
import TeamRecoveryDialog from './TeamRecoveryDialog.vue'
import TeamRotationDialog from './TeamRotationDialog.vue'
import TeamShareDialog from './TeamShareDialog.vue'
import TeamWelcome from './TeamWelcome.vue'

const { t } = useI18n()
const pasteShortcutLabel = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform) ? '⌘V' : 'Ctrl+V'
const router = useRouter()
const accountStore = useAccountStore()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()
const devWorkspace = useDevWorkspaceStore()

const contentRef = ref<HTMLElement | null>(null)
const summaryRef = ref<HTMLElement | null>(null)
const isSummaryStuck = ref(false)
const cardListHeaders = computed(() => [summaryRef.value])

const searchQuery = ref('')
const filterMode = ref<WorkspaceFilterMode>('all')
const sortMode = ref<WorkspaceSortMode>('updated')
const viewMode = ref<'grid' | 'list'>('grid')

const editorOpen = ref(false)
const editingItem = ref<ConfigItem | null>(null)
const selectedModuleType = ref<ConfigItem['type'] | null>(null)
const prefillFormData = ref<Record<string, any> | null>(null)
const modulePickerOpen = ref(false)
const showTeamPasteDrawer = ref(false)
const teamConfigTypeOptions = computed(() =>
  getConfigTypeOptions().map((option) => ({ label: option.label, value: option.value })),
)
const {
  pasteTextProxy: teamPasteTextProxy,
  recognitionResult: teamRecognitionResult,
  recognitionState: teamRecognitionState,
  parsedTargetType: teamParsedTargetType,
  clearPasteRecognition: clearTeamPasteRecognition,
  resetRecognition: resetTeamRecognition,
  handlePasteCapture: handleTeamPasteCapture,
  handlePasteTextChange: handleTeamPasteTextChange,
  recognizePaste: recognizeTeamPaste,
  setRecognitionResult: setTeamRecognitionResult,
} = usePasteRecognition({
  isEditMode: () => false,
  initialType: () => null,
})
const sshTerminalDrawerVisible = ref(false)
const sshTerminalItem = ref<ConfigItem | null>(null)
const moveDialogOpen = ref(false)
const movingItem = ref<ConfigItem | null>(null)
const moveTargetProjectId = ref('')

const createDialogOpen = ref(false)
const joinDialogOpen = ref(false)
const membersDialogOpen = ref(false)
const recoveryDialogOpen = ref(false)
const rotationDialogOpen = ref(false)
const shareDialogOpen = ref(false)
const conflictDialogOpen = ref(false)
const draftKeptBanner = ref(false)

const actionDisabled = computed(() => teamWorkspace.status === 'rotating' || teamWorkspace.status === 'offline')
const pickerCategory = computed<ConfigCategoryId | 'all'>(() => {
  const mod = teamWorkspace.currentModule
  return getConfigCategories().some((entry) => entry.id === mod) ? (mod as ConfigCategoryId) : 'all'
})

const showWelcome = computed(() => {
  if (!accountStore.isAuthenticated) return true
  if (['awaiting-approval', 'revoked', 'error'].includes(teamWorkspace.status)) return true
  if (teamWorkspace.status === 'offline' && !teamWorkspace.context) return true
  if (!teamWorkspace.context && teamWorkspace.status !== 'loading') return true
  return false
})

const currentTeamName = computed(() => {
  const teamId = teamWorkspace.context?.teamId
  return teamsStore.sharedTeams.find((team) => team.id === teamId)?.name || t('team.selectTeamFirst')
})
const workspaceTitle = computed(() => {
  if (teamWorkspace.currentProjectId === null) return t('team.publicZone')
  return teamWorkspace.data.projects.find((project) => project.id === teamWorkspace.currentProjectId)?.name || t('team.publicZone')
})
const emptyDescription = computed(() =>
  searchQuery.value.trim() || filterMode.value !== 'all'
    ? t('devWorkspace.emptyFilterResult')
    : t('team.noConfigsTitle'))

const syncBadgeLabel = computed(() => {
  switch (teamWorkspace.status) {
    case 'offline': return t('team.offline')
    case 'rotating': return t('team.rotating')
    case 'loading': return t('team.syncing')
    default: return t('team.synced')
  }
})
const syncBadgeClass = computed(() => teamWorkspace.status)
const syncBadgeIcon = computed(() => {
  switch (teamWorkspace.status) {
    case 'offline': return CloudOff
    case 'rotating': return AlertTriangle
    case 'loading': return LoaderCircle
    default: return CheckCircle2
  }
})

const displayedItems = computed(() => {
  const filtered = filterWorkspaceItems(
    teamWorkspace.currentItems,
    searchQuery.value,
    filterMode.value,
    (item) => devWorkspace.getSearchDocument(item),
  )
  return sortWorkspaceItems(filtered, sortMode.value, () => undefined)
})

const projectCardTypeOrder: ConfigItem['type'][] = [
  'website', 'panel', 'account', 'database', 'server', 'apikey', 'aiprovider', 'platform', 'devaccess',
]
const cardGroups = computed(() => {
  const groups = new Map(projectCardTypeOrder.map((key): [string, ConfigItem[]] => [key, []]))
  for (const item of displayedItems.value) {
    const bucket = groups.get(item.type) ?? []
    bucket.push(item)
    groups.set(item.type, bucket)
  }
  return [...groups.values()].filter((items) => items.length > 0)
})

const moveOptions = computed(() => {
  const options = [
    ...(teamWorkspace.currentProjectId !== null
      ? [{ label: t('team.publicZone'), value: '__public__' }]
      : []),
    ...teamWorkspace.data.projects
      .filter((project) => !project.archived && project.id !== movingItem.value?.projectId)
      .map((project) => ({ label: project.name, value: project.id })),
  ]
  return options
})

watch(() => teamWorkspace.context?.teamId, (teamId) => {
  draftKeptBanner.value = false
  detailOpen.value = false
  detailItemId.value = null
  if (!teamId) return
  teamsStore.selectedTeamId = teamId
  void teamsStore.loadMembers(teamId)
  if (teamWorkspace.canManage) void teamsStore.loadJoinRequests(teamId)
  searchQuery.value = ''
})

watch(() => teamWorkspace.conflict, (conflict) => {
  if (conflict) {
    draftKeptBanner.value = false
    editorOpen.value = false
    conflictDialogOpen.value = true
  }
})

const TEAM_EVENTS: Record<string, () => void> = {
  'nokuo-open-team-create': () => { createDialogOpen.value = true },
  'nokuo-open-team-join': () => { joinDialogOpen.value = true },
  'nokuo-open-team-members': () => { membersDialogOpen.value = true },
}

onMounted(() => {
  for (const [name, handler] of Object.entries(TEAM_EVENTS)) {
    window.addEventListener(name, handler)
  }
  if (accountStore.isAuthenticated) {
    void teamsStore.loadTeams()
    void teamsStore.loadMyJoinRequests()
  }
  if (teamWorkspace.context?.teamId) {
    void teamsStore.loadMembers(teamWorkspace.context.teamId)
  }
})

onBeforeUnmount(() => {
  for (const [name, handler] of Object.entries(TEAM_EVENTS)) {
    window.removeEventListener(name, handler)
  }
})

async function handleTeamCreated(teamId: string) {
  await teamsStore.selectTeam(teamId)
  await teamWorkspace.openTeam(teamId)
}

async function handleLeftTeam() {
  teamWorkspace.clearAll()
  await teamWorkspace.enterTeamScope()
}

function refreshNow() {
  void teamWorkspace.refreshChanges()
}

function handleContentScroll() {
  const el = contentRef.value
  isSummaryStuck.value = !!el && el.scrollTop > 8
}

function openAccountSettings() {
  window.dispatchEvent(new CustomEvent('nokuo-open-account-settings'))
}

function startAdd() {
  if (actionDisabled.value) return
  editingItem.value = null
  selectedModuleType.value = null
  prefillFormData.value = null
  modulePickerOpen.value = true
}

function handleModuleSelect(selection: ConfigTemplateSelection) {
  editingItem.value = null
  selectedModuleType.value = selection.type
  prefillFormData.value = {
    type: selection.type,
    ...selection.defaultValues,
  }
  modulePickerOpen.value = false
  editorOpen.value = true
}

function handleConnectSsh(item: ConfigItem) {
  sshTerminalItem.value = item
  sshTerminalDrawerVisible.value = true
}

function handleOpenImportFromPaste() {
  notificationService.info(t('team.noConfigsDesc'))
}

function handleOpenPasteFromPicker(text?: string) {
  modulePickerOpen.value = false
  clearTeamPasteRecognition()
  if (text?.trim()) {
    handleTeamPasteTextChange(text)
    recognizeTeamPaste(text)
  }
  showTeamPasteDrawer.value = true
}

function handleApplyTeamPaste() {
  if (!teamRecognitionResult.value) return
  const targetType = (teamParsedTargetType.value || teamRecognitionResult.value.suggestedType) as ConfigItem['type']
  const draft = buildConfigDraftFromParsedPaste(teamRecognitionResult.value, targetType)
  editingItem.value = null
  selectedModuleType.value = targetType
  prefillFormData.value = { ...draft, type: targetType }
  showTeamPasteDrawer.value = false
  editorOpen.value = true
  notificationService.success(t('devWorkspace.recognizePasteSuccess', { type: getConfigTypeLabel(targetType) }))
}

async function handleSaveDirectTeamPaste() {
  if (!teamRecognitionResult.value || teamWorkspace.isViewer) return

  const targetType = (teamParsedTargetType.value || teamRecognitionResult.value.suggestedType) as ConfigItem['type']
  const draft = buildConfigDraftFromParsedPaste(teamRecognitionResult.value, targetType)
  const formCandidate = { ...draft, type: targetType }
  const validationError = validateTemplateDraft(formCandidate)
  if (validationError) {
    notificationService.warning(validationError)
    handleApplyTeamPaste()
    return
  }

  const payload = buildConfigPayload(formCandidate)
  if (!payload) {
    handleApplyTeamPaste()
    return
  }

  try {
    await teamWorkspace.createConfig(payload, teamWorkspace.currentProjectId)
    showTeamPasteDrawer.value = false
    notificationService.success(t('devWorkspace.addSuccess'))
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function handleApplyAllTeamPaste(items: PasteRecognitionResult[]) {
  if (!items.length || teamWorkspace.isViewer) return
  let created = 0
  for (const item of items) {
    const draft = buildConfigDraftFromParsedPaste(item, item.suggestedType)
    const payload = buildConfigPayload({ ...draft, type: item.suggestedType })
    if (!payload) continue
    await teamWorkspace.createConfig(payload, teamWorkspace.currentProjectId)
    created += 1
  }
  showTeamPasteDrawer.value = false
  if (created > 0) {
    notificationService.success(t('devWorkspace.pasteDrawer.ai.batchSavedToast', { count: created }))
  }
}

const detailOpen = ref(false)
const detailItemId = ref<string | null>(null)
const detailItem = computed<ConfigItem | null>(() =>
  detailItemId.value ? teamWorkspace.findItem(detailItemId.value) : null)

function handleOpenDetail(item: ConfigItem) {
  // 与本地空间一致：先打开详情（含说明编辑），编辑按钮再进编辑抽屉
  detailItemId.value = item.id
  detailOpen.value = true
}

async function persistTeamNotes(itemId: string, notes: string) {
  await teamWorkspace.updateConfig(itemId, { notes })
}

async function applyTeamDetailPatch(itemId: string, updates: Partial<ConfigItem>) {
  await teamWorkspace.updateConfig(itemId, updates)
}

function handleCreateDerivedFromDetail(prefill: Record<string, unknown>) {
  detailOpen.value = false
  editingItem.value = null
  selectedModuleType.value = (prefill.type as ConfigItem['type']) || null
  prefillFormData.value = prefill
  editorOpen.value = true
}

function handleEditFromDetail(item: ConfigItem) {
  detailOpen.value = false
  handleEdit(item)
}

function handleEdit(item: ConfigItem) {
  if (!teamWorkspace.canEdit || actionDisabled.value) return
  editingItem.value = item
  selectedModuleType.value = null
  prefillFormData.value = null
  editorOpen.value = true
}

async function handleAdd(item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>) {
  try {
    await teamWorkspace.createConfig(item, teamWorkspace.currentProjectId)
    editorOpen.value = false
    notificationService.success(t('devWorkspace.addSuccess'))
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function handleUpdate(updates: Partial<ConfigItem>) {
  if (!editingItem.value) return
  try {
    const result = await teamWorkspace.updateConfig(editingItem.value.id, updates)
    if (!result.conflict) {
      editorOpen.value = false
      notificationService.success(t('devWorkspace.saved'))
    }
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function handleDelete(item: ConfigItem) {
  const confirmed = await confirmDialogService.confirm({
    title: t('devWorkspace.deleteConfigTitle'),
    message: t('devWorkspace.deleteConfigMessage', { name: item.name }),
    tone: 'danger',
    confirmLabel: t('devWorkspace.deleteConfigConfirm'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  try {
    await teamWorkspace.deleteConfig(item.id)
    notificationService.success(t('devWorkspace.deleted'))
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function handleClone(item: ConfigItem) {
  try {
    await teamWorkspace.cloneConfig(item)
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

function handleMoveStart(item: ConfigItem) {
  movingItem.value = item
  moveTargetProjectId.value = ''
  moveDialogOpen.value = true
}

async function handleMoveConfirm() {
  if (!movingItem.value || !moveTargetProjectId.value) return
  const target = moveTargetProjectId.value === '__public__' ? null : moveTargetProjectId.value
  try {
    const result = await teamWorkspace.moveConfig(movingItem.value.id, target)
    moveDialogOpen.value = false
    if (result.conflict) return
    notificationService.success(t('devWorkspace.saved'))
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function handleToggleStatus(item: ConfigItem) {
  const status = item.status === 'disabled' ? 'active' : 'disabled'
  const lifecycleEvents = [
    ...(item.lifecycleEvents || []),
    { id: crypto.randomUUID(), type: status === 'disabled' ? 'disabled' as const : 'enabled' as const, timestamp: Date.now() },
  ]
  try {
    await teamWorkspace.updateConfig(item.id, { status, lifecycleEvents })
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function handleRotate(item: ConfigItem) {
  try {
    await teamWorkspace.markConfigRotated(item.id)
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}

async function saveDraftAsNew() {
  try {
    await teamWorkspace.resolveConflictSaveAsNew()
    draftKeptBanner.value = false
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  }
}
</script>

<style scoped>
.team-workspace-panel { container: workspace / inline-size; width: 100%; min-width: 0; height: 100%; min-height: 0; display: flex; flex-direction: column; }
.team-workspace-content { flex: 1; min-height: 0; overflow-y: auto; padding: var(--app-space-3) var(--app-space-4); background-color: var(--workspace-bg); }

.team-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin-bottom: var(--app-space-3);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-info-soft, var(--app-surface-muted));
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
}

.team-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 14px;
  flex-wrap: wrap;
  margin: 0 0 var(--app-space-3);
  padding: var(--app-space-3) 0 var(--app-space-2);
  border-bottom: 1px solid var(--workspace-line);
}

.team-summary__main { display: grid; gap: 2px; min-width: 0; }
.team-summary__eyebrow {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  flex-wrap: wrap;
  font-size: var(--app-font-xs);
  font-weight: 600;
  color: var(--app-text-muted);
}
.team-summary__title {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  line-height: 1.25;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: normal;
}

.team-sync-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 20px;
  padding: 0 8px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: var(--app-font-2xs);
  font-weight: 600;
  cursor: pointer;
}
.team-sync-badge.offline { color: var(--app-danger); }
.team-sync-badge.rotating { color: var(--app-warning, var(--app-text-secondary)); }
.team-sync-badge.loading svg { animation: team-spin 1s linear infinite; }

@keyframes team-spin { to { transform: rotate(360deg); } }

.team-summary__filters { flex: 1 1 auto; min-width: 220px; max-width: 460px; }

.team-summary__view-switcher {
  display: flex;
  padding: var(--app-space-05);
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 75%, transparent);
  border-radius: var(--app-radius-md);
  background: var(--workspace-accent-soft);
  flex: 0 0 auto;
}
.toolbar-view-switcher__button {
  min-height: 28px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 600;
  padding: 0 12px;
  border-radius: var(--app-radius-pill);
  cursor: pointer;
}
.toolbar-view-switcher__button.active {
  border-color: var(--workspace-accent-line);
  background: var(--app-surface);
  color: var(--workspace-accent-ink);
  box-shadow: var(--app-shadow-card);
}

.team-summary__actions { display: flex; align-items: center; gap: var(--app-space-2); flex-wrap: wrap; max-width: 100%; }
.team-summary__pending-badge {
  min-width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 5px;
  margin-left: 2px;
  border-radius: var(--app-radius-pill);
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-2xs);
  font-weight: 700;
}

.team-results { margin-top: var(--app-space-1); padding-bottom: var(--app-space-3); }

.team-empty-actions { display: grid; gap: var(--app-space-3); justify-items: center; }
.team-empty-copy { margin: 0; color: var(--app-text-muted); font-size: var(--app-font-sm); }
.team-empty-buttons { display: flex; gap: var(--app-space-2); flex-wrap: wrap; justify-content: center; }

.team-move-dialog { display: grid; gap: var(--app-space-3); }
.team-move-dialog p { margin: 0; color: var(--app-text-secondary); font-size: var(--app-font-sm); }
.team-move-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }

.team-menu-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  text-align: left;
}
.team-menu-entry:hover { background: var(--app-surface-hover); color: var(--app-text-primary); }

.action-kbd {
  padding: 1px 5px;
  border-radius: var(--app-radius-xs);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
}
@container workspace (max-width: 720px) {
  .team-workspace-content { padding-inline: var(--app-space-3); }
  .team-summary { gap: 8px; padding-top: 0; }
  .team-summary__main { flex-basis: 100%; }
  .team-summary__filters { max-width: none; }
  .team-banner { flex-wrap: wrap; }
}
</style>
