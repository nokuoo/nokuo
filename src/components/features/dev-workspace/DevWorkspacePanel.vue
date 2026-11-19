<template>
  <div class="dev-workspace-panel">
    <div ref="contentRef" class="dev-workspace-content" @scroll.passive="handleContentScroll">
      <AppAlert v-if="!canUseWorkspace" :title="t('devWorkspace.unsupportedWarning')" type="warning" />

      <AppAlert v-else-if="loadError" :title="loadError" type="error" />

      <AppSkeleton v-else-if="store.isLoading" :rows="4" :animated="true" />

      <AppEmptyState v-else-if="store.currentWorkspaceScope === 'project' && !store.currentProjectId"
        :description="projectEmptyDescription">
        <template #default>
          <div class="empty-actions">
            <p class="empty-copy">{{ t('devWorkspace.selectProjectPrompt') }}</p>
            <div v-if="hasNativeHost" class="empty-action-row">
              <AppButton variant="secondary" @click="handleExportPackage">
                <Download :size="14" />
                {{ t('devWorkspace.exportWorkspacePackage') }}
              </AppButton>
              <AppButton variant="danger" @click="handleImportPackage">
                <Upload :size="14" />
                {{ t('devWorkspace.restoreWorkspacePackage') }}
              </AppButton>
            </div>
          </div>
        </template>
      </AppEmptyState>

      <template v-else>
        <section class="project-summary" :class="{ 'is-stuck': isSummaryStuck }">
          <div class="project-summary__main">
            <div class="project-summary__eyebrow">
              <span>{{ currentProjectOwnerLabel }}</span>
              <button
                type="button"
                class="workspace-sync-badge"
                :class="workspaceSyncBadge.state"
                :title="workspaceSyncBadge.title"
                :aria-label="t('devWorkspace.openSyncSettings')"
                @click="openSyncSettings"
              >
                <component :is="workspaceSyncBadge.icon" :size="11" />
                {{ workspaceSyncBadge.label }}
                <ChevronRight :size="10" class="workspace-sync-badge__chevron" />
              </button>
            </div>
            <h1 class="project-summary__title">{{ workspaceTitle }}</h1>
          </div>
          <DevWorkspaceNav
            v-model:searchQuery="workspaceSearchQuery"
            v-model:filterMode="workspaceFilterMode"
            v-model:sortMode="workspaceSortMode"
            class="project-summary__filters"
          />
          <div class="project-summary__view-switcher" role="group" :aria-label="t('devWorkspace.toolbar.ariaLabel')">
            <button class="toolbar-view-switcher__button" :class="{ active: workspaceViewMode === 'grid' }"
              type="button" :title="t('devWorkspace.gridViewHint')" @click="workspaceViewMode = 'grid'">
              {{ t('devWorkspace.gridView') }}
            </button>
            <button class="toolbar-view-switcher__button" :class="{ active: workspaceViewMode === 'list' }"
              type="button" :title="t('devWorkspace.listViewHint')" @click="workspaceViewMode = 'list'">
              {{ t('devWorkspace.listView') }}
            </button>
          </div>
          <div v-if="canUseWorkspace" class="project-summary__actions">
            <div class="project-summary__action-group project-summary__action-group--primary">
              <WorkspaceActionButton variant="primary" :title="addCardLabel" @click="handleStartAdd">
                <Plus :size="14" />
                {{ t('devWorkspace.addConfig') }}
              </WorkspaceActionButton>
              <WorkspaceActionButton variant="secondary" :title="t('devWorkspace.pasteRecognitionHint')" @click="handleStartPaste">
                <ClipboardPaste :size="14" />
                {{ t('devWorkspace.pasteRecognition') }}
              </WorkspaceActionButton>
              <WorkspaceActionButton v-if="canShowImportActions" dropdown variant="secondary" :title="t('devWorkspace.importConfig')">
                  <FileUp :size="14" />
                  {{ t('devWorkspace.importConfig') }}
                <template #content>
                  <DropdownMenuItem>
                    <button class="import-menu-entry" type="button" @click="handleOpenTemplateImportWizard">
                      <FileUp :size="14" />
                      <span>
                        <strong>{{ t('devWorkspace.importFromTemplate') }}</strong>
                        <small>{{ t('devWorkspace.importFromTemplateHint') }}</small>
                      </span>
                    </button>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <button class="import-menu-entry" type="button" @click="handleOpenPasswordImportWizard">
                      <Upload :size="14" />
                      <span>
                        <strong>{{ t('devWorkspace.importFromPasswordVault') }}</strong>
                        <small>{{ t('devWorkspace.importFromPasswordVaultHint') }}</small>
                      </span>
                    </button>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <button class="import-menu-entry" type="button" @click="handleOpenStructuredImportWizard">
                      <FileUp :size="14" />
                      <span>
                        <strong>{{ t('devWorkspace.importFromConfigFile') }}</strong>
                        <small>{{ t('devWorkspace.importFromConfigFileHint') }}</small>
                      </span>
                    </button>
                  </DropdownMenuItem>
                  <DropdownMenuItem v-if="hasNativeHost">
                    <button class="import-menu-entry" type="button" @click="showScanModal = true">
                      <FolderSearch :size="14" />
                      <span>
                        <strong>{{ t('devWorkspace.scanDirs.menuLabel') }}</strong>
                        <small>{{ t('devWorkspace.scanDirs.menuHint') }}</small>
                      </span>
                    </button>
                  </DropdownMenuItem>
                </template>
              </WorkspaceActionButton>
            </div>
            <div class="project-summary__action-group project-summary__action-group--secondary">
              <div class="project-summary__more">
                <WorkspaceActionButton
                  dropdown
                  variant="ghost"
                  :title="t('devWorkspace.moreActions')"
                  :aria-label="t('devWorkspace.moreActions')"
                >
                  <MoreHorizontal :size="16" />
                  <template #content>
                    <DropdownMenuItem v-if="hasNativeHost">
                      <button class="import-menu-entry" type="button" @click="handleExportPackage">
                        <Download :size="14" />
                        <span>
                          <strong>{{ t('devWorkspace.exportWorkspacePackage') }}</strong>
                          <small>{{ t('devWorkspace.exportWorkspacePackageHint') }}</small>
                        </span>
                      </button>
                    </DropdownMenuItem>
                    <DropdownMenuItem v-if="hasNativeHost">
                      <button class="import-menu-entry danger" type="button" @click="handleImportPackage">
                        <Upload :size="14" />
                        <span>
                          <strong>{{ t('devWorkspace.restoreWorkspacePackage') }}</strong>
                          <small>{{ t('devWorkspace.restoreWorkspacePackageHint') }}</small>
                        </span>
                      </button>
                    </DropdownMenuItem>
                    <DropdownMenuItem v-if="currentProjectAllItems.length > 0">
                      <button class="import-menu-entry" type="button" @click="showEnvExportDialog = true">
                        <FileCode :size="14" />
                        <span>
                          <strong>{{ t('devWorkspace.exportEnvironmentVariables') }}</strong>
                          <small>{{ t('devWorkspace.exportEnvironmentVariablesHint') }}</small>
                        </span>
                      </button>
                    </DropdownMenuItem>
                  </template>
                </WorkspaceActionButton>
              </div>
            </div>
          </div>
        </section>

        <section v-if="recentUsedItems.length > 0" class="recent-configs">
          <div class="recent-configs__header">
            <span class="recent-configs__title">{{ t('devWorkspace.recentUsedConfigs') }}</span>
            <span class="recent-configs__subtitle">{{ t('devWorkspace.frequentConfigs') }}</span>
          </div>
          <div class="recent-configs__list">
            <button
              v-for="item in recentUsedItems"
              :key="item.id"
              class="recent-config-chip"
              type="button"
              :title="item.name"
              @click="handleOpenConfigDetail(item)"
            >
              <span class="recent-config-chip__name">{{ item.name }}</span>
              <span class="recent-config-chip__meta">
                {{ getConfigTypeLabel(item.type) }} · {{ formatConfigActivity(item) }}
              </span>
            </button>
          </div>
        </section>

        <template v-if="displayedItems.length > 0">
        <div class="workspace-results">
          <template v-if="workspaceViewMode === 'grid'">
            <div class="config-grid">
              <ConfigCard
                v-for="item in displayedGridItems"
                :key="item.id"
                :item="item"
                :last-used-at="store.getItemLastUsedAt(item.id)"
                :layout="workspaceViewMode"
                @edit="handleEdit"
                @delete="handleDelete"
                @clone="handleClone"
                @move="handleMoveStart"
                @toggle-status="handleToggleStatus"
                @rotate="handleRotate"
                @open-detail="handleOpenConfigDetail"
                @connect-ssh="handleConnectSsh"
              />
            </div>
          </template>

          <template v-else-if="isPlatformModule">
            <section v-for="section in platformSections" :key="section.id" class="project-section">
              <div class="config-list">
                <ConfigCard
                  v-for="item in section.items"
                  :key="item.id"
                  :item="item"
                  :last-used-at="store.getItemLastUsedAt(item.id)"
                  :layout="workspaceViewMode"
                  @edit="handleEdit"
                  @delete="handleDelete"
                  @clone="handleClone"
                  @move="handleMoveStart"
                  @toggle-status="handleToggleStatus"
                  @rotate="handleRotate"
                    @open-detail="handleOpenConfigDetail"
                  @connect-ssh="handleConnectSsh"
                />
              </div>
            </section>
          </template>

          <template v-else-if="isProjectSpace && !isPlatformModule">
            <section v-for="section in projectSections" :key="section.id" class="project-section">
              <div class="config-list">
                <ConfigCard
                  v-for="item in section.items"
                  :key="item.id"
                  :item="item"
                  :last-used-at="store.getItemLastUsedAt(item.id)"
                  :layout="workspaceViewMode"
                  @edit="handleEdit"
                  @delete="handleDelete"
                  @clone="handleClone"
                  @move="handleMoveStart"
                  @toggle-status="handleToggleStatus"
                  @rotate="handleRotate"
                    @open-detail="handleOpenConfigDetail"
                  @connect-ssh="handleConnectSsh"
                />
              </div>
            </section>
          </template>

          <div v-else class="config-list">
            <ConfigCard
              v-for="item in displayedItems"
              :key="item.id"
              :item="item"
              :last-used-at="store.getItemLastUsedAt(item.id)"
              :layout="workspaceViewMode"
              @edit="handleEdit"
              @delete="handleDelete"
              @clone="handleClone"
              @move="handleMoveStart"
              @toggle-status="handleToggleStatus"
              @rotate="handleRotate"
              @open-detail="handleOpenConfigDetail"
              @connect-ssh="handleConnectSsh"
            />
          </div>
        </div>

      </template>

        <AppEmptyState v-else :description="emptyDescription">
          <template #default>
            <div class="empty-actions">
              <p class="empty-copy">{{ emptyStateCopy }}</p>
              <AppButton v-if="hasActiveFilters" variant="secondary" @click="clearWorkspaceFilters">{{ t('devWorkspace.clearFilters') }}</AppButton>
              <div class="empty-action-row">
                <AppButton variant="primary" @click="handleStartAdd">
                  <Plus :size="14" />
                  {{ t('devWorkspace.addConfig') }}
                </AppButton>
                <AppButton v-if="hasNativeHost" variant="secondary" @click="handleOpenTemplateImportWizard">
                  <FileUp :size="14" />
                  {{ t('devWorkspace.importFromTemplate') }}
                </AppButton>
                <AppButton v-if="hasNativeHost" variant="secondary" @click="handleOpenPasswordImportWizard">
                  <Upload :size="14" />
                  {{ t('devWorkspace.importFromPasswordVault') }}
                </AppButton>
              </div>
            </div>
          </template>
        </AppEmptyState>
      </template>
    </div>

    <ConfigEditorDrawer v-model="showAddModal" :item="editingItem" :initial-type="selectedModuleType"
      :initial-form-data="prefillFormData" :saving="isSavingConfig" @add="handleAdd" @update="handleUpdate"
      @openImport="handleOpenImportFromPaste" />

    <ModulePickerModal v-model="showModulePicker" :initial-category="pickerCategory" @select="handleModuleSelect" />

    <ProjectEnvExportDialog
      v-model="showEnvExportDialog"
      :items="currentProjectAllItems"
      :project-name="workspaceTitle"
    />

    <ConfigDetailDrawer
      v-model="configDetailDrawerVisible"
      :item="selectedConfigDetailItem"
      :last-used-at="selectedConfigDetailItem ? store.getItemLastUsedAt(selectedConfigDetailItem.id) : undefined"
      @edit="handleEditFromDetail"
    />
    <SshTerminalDrawer
      v-model="sshTerminalDrawerVisible"
      :item="sshTerminalItem"
    />
    <ImportWizardDialog
      v-model="showImportWizard"
      :preset-source="importWizardPresetSource"
      @completed="handleImportWizardCompleted"
    />
    <ScanSystemDirsModal
      v-model="showScanModal"
      :can-import="canImportIntoCurrentContext"
      :add-item="handleScanAddItem"
      @imported="handleScanImported"
    />
    <PasteRecognitionDrawer
      v-model="showPasteDrawer"
      v-model:pasteText="panelPasteTextProxy"
      v-model:selectedType="panelParsedTargetType"
      :group-name="workspaceTitle"
      :recognition-result="panelRecognitionResult"
      :recognition-state="panelRecognitionState"
      :initial-type="null"
      :type-options="panelConfigTypeOptions"
      @paste="handlePanelPasteCapture"
      @recognize="recognizePanelPaste"
      @clear="clearPanelPasteRecognition"
      @apply="handleApplyPanelPaste"
      @back="resetPanelRecognition"
      @openImport="handleOpenImportFromPaste"
    />
    <AppDialog v-model="showMoveDialog" :title="t('devWorkspace.moveToOtherProject')" width="480px">
      <div class="move-config-dialog">
        <p>{{ t('devWorkspace.moveToPrompt', { name: movingItem?.name || '' }) }}</p>
        <AppSelect v-model="moveTargetProjectId" :options="moveProjectOptions" :placeholder="t('devWorkspace.chooseTargetProject')" />
        <div class="move-config-actions">
          <AppButton variant="secondary" @click="showMoveDialog = false">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="primary" :disabled="!moveTargetProjectId" @click="handleMoveConfirm">{{ t('devWorkspace.move') }}</AppButton>
        </div>
      </div>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  Clock,
  CloudOff,
  Download,
  FileCode,
  FileUp,
  FolderSearch,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-vue-next'
import { host } from '@/platform/host'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import AppSkeleton from '@/components/ui/skeleton/AppSkeleton.vue'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { useDevWorkspaceStore, type ConfigItem } from '@/stores/devWorkspace'
import { useSettingsStore } from '@/stores/settings'
import { useVaultStore } from '@/stores/vault'
import { browserStorage } from '@/services/browser-storage'
import DevWorkspaceNav from './DevWorkspaceNav.vue'
import ConfigCard from './ConfigCard.vue'
import ConfigDetailDrawer from './ConfigDetailDrawer.vue'
import SshTerminalDrawer from './SshTerminalDrawer.vue'
import ConfigEditorDrawer from './ConfigEditorDrawer.vue'
import ModulePickerModal from './ModulePickerModal.vue'
import ProjectEnvExportDialog from './ProjectEnvExportDialog.vue'
import { getConfigCategories, getDefaultTemplateForFormType, type ConfigCategoryId, type ConfigTemplateSelection } from './templates'
import PasteRecognitionDrawer from './PasteRecognitionDrawer.vue'
import ImportWizardDialog from '@/components/features/import/ImportWizardDialog.vue'
import ScanSystemDirsModal from './ScanSystemDirsModal.vue'
import {
  filterWorkspaceItems,
  sortWorkspaceItems,
  getConfigLastActivityAt,
  getConfigTypeLabel,
  getConfigTypeOptions,
  type WorkspaceFilterMode,
  type WorkspaceSortMode,
} from './devWorkspaceSchema'
import type { ConfigDraftPayload } from './normalization'
import { getPlatformTypeOptions } from './platformConfig'
import { usePasteRecognition } from './usePasteRecognition'
import { buildConfigDraftFromParsedPaste } from './paste-recognition'
import {
  DEV_WORKSPACE_PACKAGE_FILE_NAME,
  summarizeDevWorkspacePackage,
  type ImportSourceKind,
} from '@/components/features/import'
import WorkspaceActionButton from './WorkspaceActionButton.vue'

const store = useDevWorkspaceStore()
const settingsStore = useSettingsStore()
const vaultStore = useVaultStore()
const { t, locale } = useI18n()
const canShowImportActions = computed(() => import.meta.env.DEV || hasNativeHost)
const showAddModal = ref(false)
const isSavingConfig = ref(false)
const pendingCreateId = ref<string | null>(null)
const showModulePicker = ref(false)
const editingItem = ref<ConfigItem | null>(null)
const selectedModuleType = ref<ConfigItem['type'] | null>(null)
const pickerCategory = computed(() => {
  const current = store.currentProjectModule
  if (getConfigCategories().some((category) => category.id === current)) return current as ConfigCategoryId
  return current === 'all' ? 'all' : getDefaultTemplateForFormType(current as ConfigItem['type'])?.categoryId || 'all'
})
const prefillFormData = ref<Record<string, any> | null>(null)
const loadError = ref('')
const configDetailDrawerVisible = ref(false)
const selectedConfigDetailItem = ref<ConfigItem | null>(null)
const sshTerminalDrawerVisible = ref(false)
const sshTerminalItem = ref<ConfigItem | null>(null)
const previewLoading = ref(false)
const showImportWizard = ref(false)
const showScanModal = ref(false)
const canImportIntoCurrentContext = computed(() => (
  store.currentWorkspaceScope === 'personal' || Boolean(store.currentProjectId)
))
const importWizardPresetSource = ref<ImportSourceKind | null>('official-template-xlsx')
const showPasteDrawer = ref(false)
const showMoveDialog = ref(false)
const showEnvExportDialog = ref(false)
const movingItem = ref<ConfigItem | null>(null)
const moveTargetProjectId = ref('')
const {
  pasteText: panelPasteText,
  pasteTextProxy: panelPasteTextProxy,
  recognitionResult: panelRecognitionResult,
  recognitionState: panelRecognitionState,
  parsedTargetType: panelParsedTargetType,
  clearPasteRecognition: clearPanelPasteRecognition,
  resetRecognition: resetPanelRecognition,
  handlePasteCapture: handlePanelPasteCapture,
  recognizePaste: recognizePanelPaste,
} = usePasteRecognition({
  isEditMode: () => false,
  initialType: () => null,
})
const workspaceSearchQuery = ref('')
const workspaceFilterMode = ref<WorkspaceFilterMode>('all')
const WORKSPACE_SORT_MODE_STORAGE_KEY = 'nokuo_dev_workspace_sort_mode'
const LEGACY_WORKSPACE_SORT_MODE_STORAGE_KEY = 'melon_dev_workspace_sort_mode'
const sortModeCandidates: WorkspaceSortMode[] = ['updated', 'recent', 'name', 'expiring', 'created']
const savedSortMode = browserStorage.getStringWithFallback(
  WORKSPACE_SORT_MODE_STORAGE_KEY,
  LEGACY_WORKSPACE_SORT_MODE_STORAGE_KEY,
)
const workspaceSortMode = ref<WorkspaceSortMode>(
  sortModeCandidates.find((mode) => mode === savedSortMode) || 'updated',
)
const WORKSPACE_VIEW_MODE_STORAGE_KEY = 'nokuo_dev_workspace_config_view_mode'
const LEGACY_WORKSPACE_VIEW_MODE_STORAGE_KEY = 'melon_dev_workspace_config_view_mode'
const workspaceViewMode = ref<'grid' | 'list'>(
  browserStorage.getStringWithFallback(WORKSPACE_VIEW_MODE_STORAGE_KEY, LEGACY_WORKSPACE_VIEW_MODE_STORAGE_KEY) === 'list' ? 'list' : 'grid',
)
const hasNativeHost = host.runtime.hasNativeHost
const canUseWorkspace = computed(() => hasNativeHost || store.isMemoryPreview)
const moveProjectOptions = computed(() => store.projects
  .filter((project) => !project.archived && project.id !== movingItem.value?.projectId)
  .map((project) => ({ label: project.name, value: project.id })))
const isProjectSpace = computed(() => store.currentWorkspaceScope === 'project' && !!store.currentProjectId)
const isPersonalSpace = computed(() => store.currentWorkspaceScope === 'personal')
const currentModuleId = computed(() => store.currentProjectModule)
const isPlatformModule = computed(() => currentModuleId.value === 'platform')
const addCardLabel = computed(() => isPersonalSpace.value ? t('devWorkspace.addPersonalConfig') : t('devWorkspace.addProjectModule'))
const emptyStateCopy = computed(() => {
  if (hasActiveFilters.value) {
    return t('devWorkspace.emptyFilterResult')
  }

  return isPersonalSpace.value
    ? t('devWorkspace.emptyPersonalSpace')
    : t('devWorkspace.emptyProjectSpace')
})
const currentProject = computed(() => store.projectSpace?.projects.find((project) => project.id === store.currentProjectId) || null)
const currentProjectAllItems = computed(() => {
  if (isPersonalSpace.value) return store.workspaceData?.personalItems || []
  return store.projectSpace?.projects.find((project) => project.id === store.currentProjectId)?.items || []
})
const devWorkspaceSyncPaths = ['dev-workspace/meta.json', 'dev-workspace/workspace.enc'] as const
const hasS3RequiredFields = computed(() => Boolean(
  settingsStore.s3Config.endpoint?.trim() &&
  settingsStore.s3Config.region?.trim() &&
  settingsStore.s3Config.accessKeyId?.trim() &&
  settingsStore.s3Config.secretAccessKey?.trim() &&
  settingsStore.s3Config.bucket?.trim(),
))
const workspaceCloudSyncEnabled = computed(() => (
  hasNativeHost &&
  settingsStore.s3Config.enabled &&
  settingsStore.s3Config.syncEnabled &&
  hasS3RequiredFields.value &&
  !!vaultStore.state.vaultConfig
))
const workspaceSyncBadge = computed(() => {
  if (!workspaceCloudSyncEnabled.value) {
    return {
      state: 'disabled',
      label: t('devWorkspace.cloudSyncDisabledLabel'),
      title: t('devWorkspace.cloudSyncDisabledTitle'),
      icon: CloudOff,
    }
  }

  const statuses = devWorkspaceSyncPaths.map((path) => vaultStore.getRemoteSyncStatusForPath(path))
  const error = statuses.find((status) => status.state === 'error')
  if (error) {
    return {
      state: 'error',
      label: t('devWorkspace.syncFailedLabel'),
      title: error.lastError || t('devWorkspace.syncFailedTitle'),
      icon: AlertTriangle,
    }
  }

  if (statuses.some((status) => status.state === 'syncing')) {
    return {
      state: 'syncing',
      label: t('devWorkspace.syncingLabel'),
      title: t('devWorkspace.syncingTitle'),
      icon: RefreshCw,
    }
  }

  if (statuses.some((status) => status.state === 'pending')) {
    return {
      state: 'pending',
      label: t('devWorkspace.pendingLabel'),
      title: t('devWorkspace.pendingTitle'),
      icon: Clock,
    }
  }

  return {
    state: 'synced',
    label: t('devWorkspace.syncedLabel'),
    title: t('devWorkspace.syncedTitle'),
    icon: CheckCircle2,
  }
})
const currentProjectOwnerLabel = computed(() => {
  if (isPersonalSpace.value) return t('devWorkspace.personalSpace')
  if (!currentProject.value) return t('devWorkspace.standaloneProject')
  return [
    t(`devWorkspace.projectManager.projectTypes.${currentProject.value.projectType}`),
    currentProject.value.affiliation,
  ].filter(Boolean).join(' / ')
})
const workspaceTitle = computed(() => {
  if (isPersonalSpace.value) return t('devWorkspace.personalSpace')
  return currentProject.value?.name || t('devWorkspace.unnamedProject')
})
const displayedItems = computed(() => {
  const filtered = filterWorkspaceItems(
    store.currentItems,
    workspaceSearchQuery.value,
    workspaceFilterMode.value,
  )
  return sortWorkspaceItems(filtered, workspaceSortMode.value, (item) => store.getItemLastUsedAt(item.id) || undefined)
})
const displayedGridItems = computed(() => displayedItems.value)
const recentUsedItems = computed(() => displayedItems.value
  .filter((item) => !!getConfigLocalLastUsedAt(item))
  .slice()
  .sort((a, b) => getConfigLastActivityAt(b, store.getItemLastUsedAt(b.id)) - getConfigLastActivityAt(a, store.getItemLastUsedAt(a.id)))
  .slice(0, 3))
const hasActiveFilters = computed(() => workspaceSearchQuery.value.trim().length > 0 || workspaceFilterMode.value !== 'all')
const emptyDescription = computed(() => {
  if (hasActiveFilters.value && store.currentItems.length > 0) {
    return t('devWorkspace.emptyNoMatch')
  }

  return t('devWorkspace.emptyNoItems')
})
const projectEmptyDescription = computed(() => {
  return t('devWorkspace.emptySelectProject')
})

const projectSections = computed(() => {
  if ((!isProjectSpace.value && !isPersonalSpace.value) || isPlatformModule.value) {
    return []
  }

  const sectionDefs = [
    {
      id: 'website',
      title: t('devWorkspace.projectSections.website.title'),
      description: t('devWorkspace.projectSections.website.description'),
      types: ['website'] as string[],
    },
    {
      id: 'panel',
      title: t('devWorkspace.projectSections.panel.title'),
      description: t('devWorkspace.projectSections.panel.description'),
      types: ['panel'] as string[],
    },
    {
      id: 'account',
      title: t('devWorkspace.projectSections.account.title'),
      description: t('devWorkspace.projectSections.account.description'),
      types: ['account'] as string[],
    },
    {
      id: 'database',
      title: t('devWorkspace.projectSections.database.title'),
      description: t('devWorkspace.projectSections.database.description'),
      types: ['database'] as string[],
    },
    {
      id: 'server',
      title: t('devWorkspace.projectSections.server.title'),
      description: t('devWorkspace.projectSections.server.description'),
      types: ['server'] as string[],
    },
    {
      id: 'apikey',
      title: t('devWorkspace.projectSections.apikey.title'),
      description: t('devWorkspace.projectSections.apikey.description'),
      types: ['apikey'] as string[],
    },
    {
      id: 'aiprovider',
      title: t('devWorkspace.projectSections.aiprovider.title'),
      description: t('devWorkspace.projectSections.aiprovider.description'),
      types: ['aiprovider'] as string[],
    },
    {
      id: 'platform',
      title: t('devWorkspace.projectSections.platform.title'),
      description: t('devWorkspace.projectSections.platform.description'),
      types: ['platform'] as string[],
    },
    {
      id: 'devaccess',
      title: t('devWorkspace.projectSections.devaccess.title'),
      description: t('devWorkspace.projectSections.devaccess.description'),
      types: ['devaccess'] as string[],
    },
  ] as const

  return sectionDefs
    .map((section) => ({
      ...section,
      items: displayedItems.value.filter((item) => section.types.includes(item.type)),
    }))
    .filter((section) => section.items.length > 0)
})

const platformSections = computed(() => {
  if (!isPlatformModule.value) {
    return []
  }

  return getPlatformTypeOptions()
    .map((option) => ({
      id: option.value,
      title: option.label,
      description: t('devWorkspace.projectSections.platformScope', { name: option.label }),
      items: displayedItems.value.filter(
        (item) => item.type === 'platform' && item.fields.platformType === option.value,
      ),
    }))
    .filter((section) => section.items.length > 0)
})

function formatConfigActivity(item: ConfigItem) {
  return new Intl.DateTimeFormat(String(locale.value), {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(getConfigLastActivityAt(item, store.getItemLastUsedAt(item.id))))
}

function getConfigLocalLastUsedAt(item: ConfigItem) {
  return store.getItemLastUsedAt(item.id) || item.lastAccessedAt
}

watch(showAddModal, (visible) => {
  if (!visible) {
    editingItem.value = null
    selectedModuleType.value = null
    pendingCreateId.value = null
  }
})

watch(workspaceViewMode, (value) => {
  browserStorage.setString(WORKSPACE_VIEW_MODE_STORAGE_KEY, value)
})

watch(workspaceSortMode, (value) => {
  browserStorage.setString(WORKSPACE_SORT_MODE_STORAGE_KEY, value)
})

function handleExternalOpenDetail(event: Event) {
  const id = (event as CustomEvent<{ id?: string }>).detail?.id
  if (!id) return
  const item = store.getItemById(id)
  if (item) {
    handleOpenConfigDetail(item)
  }
}

onMounted(async () => {
  window.addEventListener('nokuo-open-config-detail', handleExternalOpenDetail as EventListener)
  window.addEventListener('nokuo-open-config-add', handleExternalStartAdd)
  window.addEventListener('nokuo-open-config-import', handleExternalStartImport)
  if (!hasNativeHost) {
    return
  }

  try {
    loadError.value = ''
    await store.init()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('devWorkspace.initFailed')
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('nokuo-open-config-detail', handleExternalOpenDetail as EventListener)
  window.removeEventListener('nokuo-open-config-add', handleExternalStartAdd)
  window.removeEventListener('nokuo-open-config-import', handleExternalStartImport)
})

function handleExternalStartAdd() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }
  handleStartAdd()
}

function handleExternalStartImport() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }
  importWizardPresetSource.value = null
  showImportWizard.value = true
}

async function handleAdd(item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>, successMessage = t('devWorkspace.addSuccess')) {
  if (isSavingConfig.value) return
  isSavingConfig.value = true
  // 重试沿用同一 ID，避免本地已写入但同步入队失败时重复创建。
  const id = showAddModal.value ? (pendingCreateId.value ||= crypto.randomUUID()) : undefined
  try {
    const created = store.currentWorkspaceScope === 'personal'
      ? await store.addItemToCurrentContext(item, { id })
      : store.currentProjectId
        ? await store.addProjectItem(store.currentProjectId, item, { id })
        : undefined
    if (!created) throw new Error(t('devWorkspace.selectProjectFirst'))
    notificationService.success(successMessage)
    workspaceFilterMode.value = 'all'
    showAddModal.value = false
    prefillFormData.value = null
  } catch (error) {
    notificationService.error(`${t('devWorkspace.saveConfigFailed')} ${error instanceof Error ? error.message : ''}`.trim())
  } finally {
    isSavingConfig.value = false
  }
}

function handleStartAdd() {
  prefillFormData.value = null
  if (isProjectSpace.value || isPersonalSpace.value) {
    showModulePicker.value = true
  }
}

function handleModuleSelect(selection: ConfigTemplateSelection) {
  selectedModuleType.value = selection.type
  prefillFormData.value = {
    type: selection.type,
    ...selection.defaultValues,
  }
  showAddModal.value = true
}

function handleOpenTemplateImportWizard() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }

  importWizardPresetSource.value = 'official-template-xlsx'
  showImportWizard.value = true
}

function handleOpenPasswordImportWizard() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }

  importWizardPresetSource.value = 'password-csv'
  showImportWizard.value = true
}

function handleOpenStructuredImportWizard() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }

  importWizardPresetSource.value = 'structured-config-file'
  showImportWizard.value = true
}

function handleOpenImportFromPaste() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }

  showPasteDrawer.value = false
  clearPanelPasteRecognition()
  importWizardPresetSource.value = 'official-template-xlsx'
  showImportWizard.value = true
}

const panelConfigTypeOptions = computed(() => {
  return getConfigTypeOptions().map((option) => ({ label: option.label, value: option.value }))
})

function handleStartPaste() {
  if (!canImportIntoCurrentContext.value) {
    notificationService.warning(t('devWorkspace.selectProjectFirst'))
    return
  }
  clearPanelPasteRecognition()
  showPasteDrawer.value = true
}

function handleApplyPanelPaste() {
  if (!panelRecognitionResult.value) return

  const targetType = (panelParsedTargetType.value || panelRecognitionResult.value.suggestedType) as ConfigItem['type']
  const draft = buildConfigDraftFromParsedPaste(panelRecognitionResult.value, targetType)

  prefillFormData.value = { ...draft, type: targetType }
  selectedModuleType.value = targetType
  showPasteDrawer.value = false
  showAddModal.value = true

  notificationService.success(t('devWorkspace.recognizePasteSuccess', { type: getConfigTypeLabel(targetType) }))
}

function handleImportWizardCompleted() {
  clearWorkspaceFilters()
  store.setCurrentProjectModule('all')
}

async function handleScanAddItem(draft: ConfigDraftPayload) {
  return store.addItemToCurrentContext(draft)
}

function handleScanImported(payload: { created: number; skipped: number }) {
  if (payload.created > 0) {
    clearWorkspaceFilters()
    store.setCurrentProjectModule('all')
    notificationService.success(t('devWorkspace.scanDirs.importedToast', { count: payload.created }))
  }
  if (payload.skipped > 0 && payload.created === 0) {
    notificationService.warning(t('devWorkspace.scanDirs.importedNoneToast'))
  }
}

function handleEdit(item: ConfigItem) {
  void store.touchItem(item.id)
  editingItem.value = item
  showAddModal.value = true
}

function handleEditFromDetail(item: ConfigItem) {
  configDetailDrawerVisible.value = false
  handleEdit(item)
}

function handleOpenConfigDetail(item: ConfigItem) {
  void store.touchItem(item.id)
  selectedConfigDetailItem.value = item
  configDetailDrawerVisible.value = true
}

function handleConnectSsh(item: ConfigItem) {
  void store.touchItem(item.id)
  sshTerminalItem.value = item
  sshTerminalDrawerVisible.value = true
}

function clearWorkspaceFilters() {
  workspaceSearchQuery.value = ''
  workspaceFilterMode.value = 'all'
}

/** 同步状态徽标点击后直接跳到「设置 → 同步」，不再让用户自己找入口。 */
function openSyncSettings() {
  window.dispatchEvent(new CustomEvent('nokuo-open-sync-settings'))
}

const contentRef = ref<HTMLElement | null>(null)
const isSummaryStuck = ref(false)

/** 顶部操作栏吸顶后加一道投影，和滚动内容拉开层次。 */
function handleContentScroll() {
  isSummaryStuck.value = (contentRef.value?.scrollTop || 0) > 4
}

async function handleUpdate(updates: Partial<ConfigItem>) {
  if (!editingItem.value || isSavingConfig.value) {
    return
  }
  isSavingConfig.value = true
  try {
    if (store.currentWorkspaceScope === 'personal') {
      await store.updateItemInCurrentContext(editingItem.value.id, updates)
    } else if (store.currentProjectId) {
      await store.updateProjectItem(store.currentProjectId, editingItem.value.id, updates)
    } else {
      throw new Error(t('devWorkspace.selectProjectFirst'))
    }
    notificationService.success(t('devWorkspace.saved'))
    showAddModal.value = false
  } catch (error) {
    notificationService.error(`${t('devWorkspace.saveConfigFailed')} ${error instanceof Error ? error.message : ''}`.trim())
  } finally {
    isSavingConfig.value = false
  }
}

async function handleClone(item: ConfigItem) {
  const cloned = structuredClone(item)
  const { id: _id, workspaceId: _workspaceId, projectId: _projectId, createdAt: _createdAt, updatedAt: _updatedAt, ...payload } = cloned
  await handleAdd({
    ...payload,
    name: `${item.name} ${t('devWorkspace.cloneSuffix')}`,
    status: item.status === 'disabled' ? 'active' : item.status,
    lastAccessedAt: undefined,
    lastRotatedAt: undefined,
    nextRotationAt: undefined,
    lifecycleEvents: [],
  }, t('devWorkspace.cloned'))
}

function handleMoveStart(item: ConfigItem) {
  movingItem.value = item
  moveTargetProjectId.value = moveProjectOptions.value[0]?.value || ''
  if (!moveTargetProjectId.value) {
    notificationService.warning(t('devWorkspace.noAvailableTargetProject'))
    return
  }
  showMoveDialog.value = true
}

async function handleMoveConfirm() {
  if (!movingItem.value || !moveTargetProjectId.value) return
  const moved = await store.moveItemToProject(movingItem.value.id, moveTargetProjectId.value)
  if (!moved) {
    notificationService.error(t('devWorkspace.moveFailed'))
    return
  }
  showMoveDialog.value = false
  movingItem.value = null
  moveTargetProjectId.value = ''
  notificationService.success(t('devWorkspace.moved'))
}

async function handleToggleStatus(item: ConfigItem) {
  const status = item.status === 'disabled' ? 'active' : 'disabled'
  const lifecycleEvents = [
    ...(item.lifecycleEvents || []),
    { id: crypto.randomUUID(), type: status === 'disabled' ? 'disabled' as const : 'enabled' as const, timestamp: Date.now() },
  ]
  if (store.currentWorkspaceScope === 'personal') {
    await store.updateItemInCurrentContext(item.id, { status, lifecycleEvents })
  } else if (store.currentProjectId) {
    await store.updateProjectItem(store.currentProjectId, item.id, { status, lifecycleEvents })
  }
  notificationService.success(status === 'disabled' ? t('devWorkspace.disabled') : t('devWorkspace.enabled'))
}

async function handleRotate(item: ConfigItem) {
  await store.markItemRotated(item.id)
  notificationService.success(item.rotationIntervalDays ? t('devWorkspace.rotationRecordedWithReminder') : t('devWorkspace.rotationRecorded'))
}

async function handleDelete(item: ConfigItem) {
  const confirmed = await confirmDialogService.confirm({
    title: t('devWorkspace.deleteConfigTitle'),
    message: t('devWorkspace.deleteConfigMessage', { name: item.name }),
    tone: 'danger',
    confirmLabel: t('devWorkspace.deleteConfigConfirm'),
    cancelLabel: t('common.cancel'),
  })

  if (!confirmed) {
    return
  }

  if (store.currentWorkspaceScope === 'personal') {
    await store.deleteItemInCurrentContext(item.id)
  } else if (store.currentProjectId) {
    await store.deleteProjectItem(store.currentProjectId, item.id)
  }

  notificationService.success(t('devWorkspace.deleted'))
}

async function handleExportPackage() {
  try {
    const confirmed = await confirmDialogService.confirm({
      title: t('devWorkspace.exportPackagePlaintextTitle'),
      message: t('devWorkspace.exportPackagePlaintextMessage'),
      tone: 'danger',
      confirmLabel: t('devWorkspace.exportPackagePlaintextConfirm'),
      cancelLabel: t('common.cancel'),
    })
    if (!confirmed) return
    const pkg = await store.exportPackage()
    await host.dialog.exportJsonFile(JSON.stringify(pkg, null, 2), DEV_WORKSPACE_PACKAGE_FILE_NAME)
    notificationService.success(t('devWorkspace.packageExported'))
  } catch (error) {
    const message = error instanceof Error ? error.message : t('devWorkspace.exportFailed')
    if (!message.includes('canceled')) {
      notificationService.error(message)
    }
  }
}

async function handleImportPackage() {
  try {
    const content = await host.dialog.importJsonFile()
    if (!content) {
      return
    }

    const parsed = JSON.parse(content)
    const summary = summarizeDevWorkspacePackage(parsed)
    const confirmed = await confirmDialogService.confirm({
      title: t('devWorkspace.importWorkspacePackageTitle'),
      message: t('devWorkspace.importWorkspacePackageMessage', summary),
      tone: 'danger',
      confirmLabel: t('devWorkspace.continueImport'),
      cancelLabel: t('common.cancel'),
    })

    if (!confirmed) {
      return
    }

    await store.importPackage(parsed)
    clearWorkspaceFilters()
    notificationService.success(t('devWorkspace.packageImported'))
  } catch (error) {
    const message = error instanceof Error ? error.message : t('devWorkspace.importFailed')
    if (!message.includes('canceled')) {
      notificationService.error(message)
    }
  }
}
</script>

<style scoped lang="scss">
.move-config-dialog {
  display: grid;
  gap: var(--app-space-4);
}

.move-config-dialog p {
  margin: 0;
  color: var(--app-text-secondary);
}

.move-config-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--app-space-2);
}

.dev-workspace-panel {
  display: flex;
  flex: 1;
  width: 100%;
  min-width: 0;
  overflow: hidden;
}

.dev-workspace-tree {
  width: 260px;
  border-right: 1px solid var(--app-border);
  overflow-y: auto;
  flex-shrink: 0;
}

.dev-workspace-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  width: 100%;
  /* 顶部内边距交给吸顶栏自己，避免滚动时内容从吸顶栏上方的空隙里透出来 */
  padding: 0 14px 14px;
  overflow-y: auto;
  min-width: 0;
  background: color-mix(in srgb, var(--app-surface-muted) 38%, var(--app-surface));
}

/* 非列表态（提示 / 骨架 / 空态）自己补回顶部留白 */
.dev-workspace-content > :first-child:not(.project-summary) {
  margin-top: var(--app-space-3);
}

.import-menu-entry {
  display: inline-flex;
  align-items: flex-start;
  gap: var(--app-space-2);
  width: 100%;
  min-width: 240px;
  padding: var(--app-space-2);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}

.import-menu-entry > svg {
  margin-top: 2px;
  flex: 0 0 auto;
}

.import-menu-entry > span {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.import-menu-entry strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  line-height: 1.2;
}

.import-menu-entry small {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  line-height: 1.35;
}

.import-menu-entry.danger strong,
.import-menu-entry.danger > svg {
  color: var(--app-danger);
}

.project-summary {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin: 0 0 8px;
  padding: var(--app-space-3) 0 var(--app-space-2);
  border-bottom: 1px solid color-mix(in srgb, var(--app-border-soft) 72%, transparent);
  /* 与内容区底色一致，滚动内容从下方掠过时不透出 */
  background: color-mix(in srgb, var(--app-surface-muted) 38%, var(--app-surface));
  box-shadow: none;
  transition: box-shadow var(--app-motion-fast);
}

.project-summary.is-stuck {
  box-shadow: 0 10px 18px -16px color-mix(in srgb, var(--app-text-primary) 55%, transparent);
}

.project-summary__main {
  flex: 0 1 auto;
  min-width: 0;
}

.project-summary__filters {
  flex: 1 1 300px;
  max-width: 420px;
  min-width: 0;
}

.project-summary__view-switcher {
  display: inline-flex;
  align-items: center;
  padding: var(--app-space-05);
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 75%, transparent);
  border-radius: var(--app-radius-pill);
  background: color-mix(in srgb, var(--app-surface-subtle) 58%, var(--app-surface));
  flex: 0 0 auto;
}

.project-summary__actions {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px 12px;
  flex: 0 1 auto;
  margin-left: auto;
}

.project-summary__action-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.project-summary__action-group--secondary {
  padding-left: 12px;
  border-left: 1px solid color-mix(in srgb, var(--app-border-soft) 72%, transparent);
}

/* 「更多」是图标按钮，收敛成正方形，避免和主操作抢视觉重量 */
.project-summary__more :deep(.workspace-action-button) {
  width: var(--app-control-md);
  min-width: var(--app-control-md);
  padding: 0;
}

.project-summary__eyebrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  margin-bottom: 2px;
  font-size: var(--app-font-xs);
  font-weight: 600;
  color: var(--app-text-muted);
}

.project-summary__title {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-md);
  line-height: 1.3;
  font-weight: 650;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: normal;
}

.workspace-sync-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  flex: 0 0 auto;
  max-width: 156px;
  min-height: 18px;
  padding: 0 var(--app-space-15);
  border: 0;
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-muted);
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.workspace-sync-badge:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 60%, var(--app-surface));
  color: var(--app-accent);
}

.workspace-sync-badge__chevron {
  opacity: 0.55;
  flex: 0 0 auto;
}

.workspace-sync-badge.synced {
  background: color-mix(in srgb, var(--app-success-soft) 70%, var(--app-surface));
  color: var(--app-success);
}

.workspace-sync-badge.pending {
  background: color-mix(in srgb, var(--app-warning-soft, #fff7df) 72%, var(--app-surface));
  color: var(--app-warning);
}

.workspace-sync-badge.syncing {
  background: color-mix(in srgb, var(--app-info-soft, #e8f2ff) 72%, var(--app-surface));
  color: var(--app-info);
}

.workspace-sync-badge.error {
  background: color-mix(in srgb, var(--app-danger-soft) 72%, var(--app-surface));
  color: var(--app-danger);
}

.workspace-sync-badge.syncing svg {
  animation: workspace-spin 0.9s linear infinite;
}

@keyframes workspace-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 与下方配置列表用同一套卡片外观，让「快速跳转」和「完整列表」层次分明 */
.recent-configs {
  display: grid;
  gap: var(--app-space-2);
  margin: 0 0 10px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
}

.recent-configs__header {
  display: flex;
  align-items: baseline;
  gap: var(--app-space-2);
  min-width: 0;
}

.recent-configs__title {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 650;
  line-height: 1.2;
}

.recent-configs__subtitle {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  line-height: 1.2;
}

.recent-configs__list {
  display: flex;
  min-width: 0;
  gap: var(--app-space-15);
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.recent-config-chip {
  display: grid;
  gap: 3px;
  flex: 0 0 198px;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 72%, transparent);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.recent-config-chip:hover {
  border-color: color-mix(in srgb, var(--app-accent) 26%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-accent-soft) 22%, var(--app-surface));
}

.recent-config-chip__name,
.recent-config-chip__meta {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-config-chip__name {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.recent-config-chip__meta {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--app-space-3);
  width: 100%;
  align-items: start;
}

.config-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-15);
}

.toolbar-view-switcher__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1;
  font-weight: 500;
  padding: 0 11px;
  border-radius: var(--app-radius-pill);
  cursor: pointer;
  transition: color var(--app-motion-base), background-color var(--app-motion-base), box-shadow var(--app-motion-base), border-color var(--app-motion-base);

  &.active {
    border: 1px solid color-mix(in srgb, var(--app-border-soft) 86%, transparent);
    background: var(--app-surface);
    color: var(--app-text-primary);
    box-shadow: none;
  }

  &:not(.active):hover {
    color: var(--app-text-secondary);
    background: color-mix(in srgb, var(--app-surface-subtle) 42%, var(--app-surface));
  }
}

.project-section {
  margin-bottom: 14px;
}

.project-section:last-child {
  margin-bottom: 0;
}

.workspace-results {
  flex: 0 0 auto;
  width: 100%;
  margin-top: 4px;
  padding: var(--app-space-3);
  border: 1px solid color-mix(in srgb, var(--app-border-soft) 76%, transparent);
  border-radius: var(--app-radius-lg);
  background: color-mix(in srgb, var(--app-surface) 88%, var(--app-surface-muted));
  box-shadow: none;
}

.empty-actions {
  display: grid;
  justify-items: center;
  gap: var(--app-space-3);
}

.empty-action-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--app-space-2);
}

.empty-copy {
  margin: 0;
  color: var(--app-text-secondary);
}

@media (max-width: 1680px) {
  .config-grid {
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  }
}

@media (max-width: 1280px) {
  .config-grid {
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  }

  .workspace-results {
    padding: var(--app-space-3);
  }

  .project-summary {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .project-summary__filters {
    order: 3;
    flex-basis: 100%;
    max-width: none;
  }

  .project-summary__action-group--secondary {
    padding-left: 0;
    border-left: 0;
  }
}

@media (max-width: 900px) {
  .dev-workspace-content {
    padding: 0 10px 10px;
  }

  .dev-workspace-content > :first-child:not(.project-summary) {
    margin-top: 10px;
  }

  /* 小窗口下操作栏会折成整列，吸顶会吃掉过多高度 */
  .project-summary,
  .project-summary.is-stuck {
    position: static;
    box-shadow: none;
  }

  .config-grid {
    grid-template-columns: 1fr;
  }

  .workspace-results {
    padding: 10px;
    border-radius: 14px;
  }

  .project-summary {
    padding: 10px 0 var(--app-space-2);
    align-items: stretch;
    flex-direction: column;
  }

  .recent-configs {
    grid-template-columns: 1fr;
    gap: var(--app-space-2);
  }

  .recent-config-chip {
    flex-basis: 190px;
  }

  .project-summary__main {
    order: 1;
    min-width: 0;
  }

  .project-summary__filters {
    order: 2;
    width: 100%;
  }

  .project-summary__title {
    font-size: var(--app-font-md);
  }

  .project-summary__actions {
    order: 3;
    justify-content: flex-start;
    margin-left: 0;
    width: 100%;
  }

  .project-summary__actions :deep(.workspace-action-button) {
    flex: 1 1 auto;
  }

  .project-summary__view-switcher {
    order: 4;
    width: 100%;
  }

  .project-summary__view-switcher .toolbar-view-switcher__button {
    flex: 1;
  }

}
</style>
