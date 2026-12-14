<template>
  <div class="console-shell">
    <div class="console-body">
      <ConsoleSidebar
        :collapsed="isNavCollapsed"
        @open-settings="openSettings()"
        :assistant-open="isAiAssistantOpen"
        @open-ai-assistant="isAiAssistantOpen = !isAiAssistantOpen"
        @lock-vault="handleLockVault"
      />
      <div ref="workbench" class="console-workbench">
        <main class="console-main">
          <RouterView />
        </main>
        <GlobalAiAssistantDrawer
          v-model="isAiAssistantOpen"
          :available-width="workbenchWidth"
          :preset-refs="aiAssistantPresetRefs"
          @references-change="aiReferenceIds = $event"
          @open-settings="openAiSettingsFromDrawer"
          @send-to-paste="handleSendAiReplyToPaste"
        />
      </div>
    </div>

    <SettingsModal :visible="isSettingsOpen" :initial-tab="settingsInitialTab" @close="isSettingsOpen = false" />
    <GlobalSearchModal :visible="isSearchOpen" @close="isSearchOpen = false" @select-item="handleSearchSelect" />
    <CreateWorkspaceEntryModal
      v-model="isProjectCreateOpen"
      mode="project"
      @create-project="handleCreateProject"
    />
    <Transition name="clipboard-float">
      <div
        v-if="showGlobalClipboardPrompt && globalClipboardCandidate"
        class="console-clipboard-float"
        @mouseenter="pauseClipboardPromptTimer"
        @mouseleave="resumeClipboardPromptTimer"
      >
        <ClipboardDetectBanner
          :candidate="globalClipboardCandidate"
          variant="floating"
          @recognize="handleAcceptGlobalClipboardCandidate"
          @dismiss="handleDismissGlobalClipboardCandidate"
        />
      </div>
    </Transition>

    <PasteRecognitionDrawer
      v-model="showGlobalPasteDrawer"
      v-model:pasteText="globalPasteTextProxy"
      v-model:selectedType="globalParsedTargetType"
      v-model:targetKey="selectedGlobalTargetKey"
      :group-name="globalTargetLabel"
      :recognition-result="globalRecognitionResult"
      :recognition-state="globalRecognitionState"
      :initial-type="null"
      :type-options="globalConfigTypeOptions"
      :target-options="globalTargetOptions"
      :is-team-context="selectedGlobalTargetKey === 'team'"
      :auto-captured="globalAutoCaptured"
      :can-direct-save="Boolean(selectedGlobalTargetKey)"
      :can-batch-apply="Boolean(selectedGlobalTargetKey)"
      @update:recognition-result="setGlobalRecognitionResult"
      @paste="handleGlobalPasteCapture"
      @recognize="recognizeGlobalPaste"
      @clear="clearGlobalPasteRecognition"
      @apply="handleApplyGlobalPasteToEditor"
      @saveDirect="handleSaveGlobalPasteDirect"
      @applyAll="handleSaveAllGlobalPasteDirect"
      @back="resetGlobalRecognition"
      @openImport="showGlobalPasteDrawer = false"
    />
    <ConfigEditorDrawer
      v-model="showGlobalEditorDrawer"
      :initial-type="globalEditorType"
      :initial-form-data="globalEditorPrefill"
      :group-name="globalTargetLabel"
      :is-team-context="selectedGlobalTargetKey === 'team'"
      @add="handleGlobalEditorSave"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRouter } from 'vue-router'
import { useSettingsStore } from '@/stores/settings'
import { useVaultStore } from '@/stores/vault'
import { useDevWorkspaceStore, type ConfigItem, type ConfigType } from '@/stores/devWorkspace'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { useUiStore } from '@/stores/ui'
import { useAccountUiStore } from '@/stores/account-ui'
import { useEventListener } from '@/hooks/use-event-listener'
import { notificationService } from '@/services/notification-service'
import ConsoleSidebar from './ConsoleSidebar.vue'
import SettingsModal from '@/components/features/settings/SettingsModal.vue'
import GlobalAiAssistantDrawer from '@/components/features/settings/GlobalAiAssistantDrawer.vue'
import type { SettingsTabId } from '@/components/features/settings/settings-tabs'
import GlobalSearchModal from '@/components/features/search/GlobalSearchModal.vue'
import CreateWorkspaceEntryModal from '@/components/features/dev-workspace/CreateWorkspaceEntryModal.vue'
import ClipboardDetectBanner from '@/components/features/dev-workspace/ClipboardDetectBanner.vue'
import PasteRecognitionDrawer from '@/components/features/dev-workspace/PasteRecognitionDrawer.vue'
import ConfigEditorDrawer from '@/components/features/dev-workspace/ConfigEditorDrawer.vue'
import { usePasteRecognition } from '@/components/features/dev-workspace/usePasteRecognition'
import { useWorkspaceClipboardWatch } from '@/components/features/dev-workspace/useWorkspaceClipboardWatch'
import {
  buildConfigPayload,
  getConfigTypeLabel,
  getConfigTypeOptions,
} from '@/components/features/dev-workspace/devWorkspaceSchema'
import {
  buildConfigDraftFromParsedPaste,
  type PasteRecognitionResult,
} from '@/components/features/dev-workspace/paste-recognition'

const { t } = useI18n()
const router = useRouter()
const vaultStore = useVaultStore()
const settingsStore = useSettingsStore()
const devWorkspaceStore = useDevWorkspaceStore()
const teamWorkspaceStore = useTeamWorkspaceStore()
const uiStore = useUiStore()
const accountUiStore = useAccountUiStore()

watch(
  () => accountUiStore.authDialogVisible,
  (visible) => {
    if (visible && devWorkspaceStore.isMemoryPreview) {
      accountUiStore.closeAuthDialog()
      notificationService.info(t('account.demoLoginDisabled'))
    }
  },
)
const isSettingsOpen = ref(false)
const settingsInitialTab = ref<SettingsTabId>('general')
const isAiAssistantOpen = ref(false)
const aiReferenceIds = ref<string[]>([])
provide('workspaceAiReferenceIds', computed(() => isAiAssistantOpen.value ? aiReferenceIds.value : []))
const workbench = ref<HTMLElement | null>(null)
const workbenchWidth = ref(0)

// Measure the space remaining after navigation, including when the user collapses it.
watch(workbench, (element, _, onCleanup) => {
  if (!element) return
  workbenchWidth.value = element.clientWidth
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(([entry]) => {
    workbenchWidth.value = Math.floor(entry.contentRect.width)
  })
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})

const aiAssistantPresetRefs = ref<{ ids: string[]; nonce: number } | null>(null)
const isSearchOpen = ref(false)
const isProjectCreateOpen = ref(false)
const isNavCollapsed = computed(() => uiStore.isNavCollapsed)

// ---- 全局剪贴板自动识别弹出层 ----
const showGlobalPasteDrawer = ref(false)
const globalAutoCaptured = ref(false)
const showGlobalEditorDrawer = ref(false)
const globalEditorType = ref<ConfigType | null>(null)
const globalEditorPrefill = ref<Record<string, any> | null>(null)
const selectedGlobalTargetKey = ref('')

const globalConfigTypeOptions = computed(() =>
  getConfigTypeOptions().map((option) => ({ label: option.label, value: option.value })),
)

const globalTargetOptions = computed(() => {
  const options: Array<{ label: string; value: string }> = []
  if (teamWorkspaceStore.isTeamScopeActive && teamWorkspaceStore.canEdit) {
    const teamProjectName = teamWorkspaceStore.currentProjectId
      ? teamWorkspaceStore.data.projects.find((project) => project.id === teamWorkspaceStore.currentProjectId)?.name
      : null
    options.push({
      label: teamProjectName ? `${teamProjectName} (${t('team.publicZone')})` : t('team.publicZone'),
      value: 'team',
    })
  }
  for (const project of devWorkspaceStore.projects) {
    if (project.archived) continue
    options.push({
      label: project.name,
      value: `project:${project.id}`,
    })
  }
  options.push({
    label: t('importWizard.scope.personalName'),
    value: 'personal',
  })
  return options
})

function resolveDefaultGlobalTargetKey(): string {
  if (teamWorkspaceStore.isTeamScopeActive && teamWorkspaceStore.canEdit) {
    return 'team'
  }
  if (devWorkspaceStore.currentWorkspaceScope === 'project' && devWorkspaceStore.currentProjectId) {
    return `project:${devWorkspaceStore.currentProjectId}`
  }
  const firstActive = devWorkspaceStore.projects.find((p) => !p.archived)
  if (firstActive && devWorkspaceStore.currentWorkspaceScope !== 'personal') {
    return `project:${firstActive.id}`
  }
  return 'personal'
}

const globalTargetLabel = computed(() => {
  const matched = globalTargetOptions.value.find((opt) => opt.value === selectedGlobalTargetKey.value)
  return matched?.label || t('importWizard.scope.personalName')
})

watch(globalTargetOptions, (opts) => {
  if (!opts.some((opt) => opt.value === selectedGlobalTargetKey.value)) {
    selectedGlobalTargetKey.value = resolveDefaultGlobalTargetKey()
  }
})

const {
  pasteTextProxy: globalPasteTextProxy,
  recognitionResult: globalRecognitionResult,
  recognitionState: globalRecognitionState,
  parsedTargetType: globalParsedTargetType,
  clearPasteRecognition: clearGlobalPasteRecognition,
  resetRecognition: resetGlobalRecognition,
  handlePasteCapture: handleGlobalPasteCapture,
  handlePasteTextChange: handleGlobalPasteTextChange,
  recognizePaste: recognizeGlobalPaste,
  setRecognitionResult: setGlobalRecognitionResult,
} = usePasteRecognition({
  isEditMode: () => false,
  initialType: () => null,
})

function triggerGlobalPastePopup(text: string, isAuto: boolean) {
  if (!text.trim()) return
  selectedGlobalTargetKey.value = resolveDefaultGlobalTargetKey()
  globalAutoCaptured.value = isAuto
  clearGlobalPasteRecognition()
  handleGlobalPasteTextChange(text)
  recognizeGlobalPaste(text)
  showGlobalPasteDrawer.value = true
}

const {
  candidate: globalClipboardCandidate,
  consumeCandidate: consumeGlobalClipboardCandidate,
  hideCandidate: hideGlobalClipboardCandidate,
  dismissCandidate: dismissGlobalClipboardCandidate,
} = useWorkspaceClipboardWatch({
  enabled: () => vaultStore.state.isUnlocked,
  isBlocked: () =>
    isSettingsOpen.value ||
    isAiAssistantOpen.value ||
    isSearchOpen.value ||
    isProjectCreateOpen.value ||
    showGlobalPasteDrawer.value ||
    showGlobalEditorDrawer.value ||
    Boolean(typeof document !== 'undefined' && document.querySelector('[role="dialog"]')),
  onPasteShortcut: (text) => triggerGlobalPastePopup(text, false),
})

const showGlobalClipboardPrompt = computed(
  () =>
    Boolean(globalClipboardCandidate.value) &&
    vaultStore.state.isUnlocked &&
    !isSettingsOpen.value &&
    !isAiAssistantOpen.value &&
    !isSearchOpen.value &&
    !isProjectCreateOpen.value &&
    !showGlobalPasteDrawer.value &&
    !showGlobalEditorDrawer.value,
)

let clipboardPromptTimer: ReturnType<typeof setTimeout> | null = null

function clearClipboardPromptTimer() {
  if (clipboardPromptTimer) {
    clearTimeout(clipboardPromptTimer)
    clipboardPromptTimer = null
  }
}

function startClipboardPromptTimer() {
  clearClipboardPromptTimer()
  if (!globalClipboardCandidate.value) return
  clipboardPromptTimer = setTimeout(() => {
    // on-focus 模式下超时仅收起浮层，保留下次回到前台再提醒的机会；polling 模式下避免 2.4s 后立即重复弹出
    if (settingsStore.aiConfig.clipboardWatchMode === 'polling') {
      dismissGlobalClipboardCandidate()
    } else {
      hideGlobalClipboardCandidate()
    }
  }, 15000)
}

function pauseClipboardPromptTimer() {
  clearClipboardPromptTimer()
}

function resumeClipboardPromptTimer() {
  if (showGlobalClipboardPrompt.value) {
    startClipboardPromptTimer()
  }
}

useEventListener('blur', pauseClipboardPromptTimer)
useEventListener('focus', resumeClipboardPromptTimer)

function handleAcceptGlobalClipboardCandidate() {
  clearClipboardPromptTimer()
  const text = consumeGlobalClipboardCandidate()
  if (!text) return
  triggerGlobalPastePopup(text, true)
}

function handleDismissGlobalClipboardCandidate() {
  clearClipboardPromptTimer()
  dismissGlobalClipboardCandidate()
}

watch(
  () => globalClipboardCandidate.value?.fingerprint ?? null,
  (fingerprint) => {
    if (fingerprint) {
      startClipboardPromptTimer()
    } else {
      clearClipboardPromptTimer()
    }
  },
)

onBeforeUnmount(() => {
  clearClipboardPromptTimer()
})

async function persistDraftToGlobalTarget(draftInput: Record<string, any>) {
  const payload = buildConfigPayload(draftInput)
  if (!payload) return false
  const target = selectedGlobalTargetKey.value || resolveDefaultGlobalTargetKey()

  if (target === 'team' && teamWorkspaceStore.isTeamScopeActive && teamWorkspaceStore.canEdit) {
    await teamWorkspaceStore.createConfig(payload, teamWorkspaceStore.currentProjectId)
    return true
  }

  if (devWorkspaceStore.meta === null) {
    await devWorkspaceStore.init()
  }
  const workspaceId = devWorkspaceStore.getCurrentWorkspaceContext().workspaceId
  if (!workspaceId) return false

  if (target.startsWith('project:')) {
    const projectId = target.slice('project:'.length)
    await devWorkspaceStore.addItemsToWorkspace(
      { scope: 'project', workspaceId, projectId },
      [payload],
      [crypto.randomUUID()],
    )
    return true
  }

  await devWorkspaceStore.addItemsToWorkspace(
    { scope: 'personal', workspaceId, projectId: null },
    [payload],
    [crypto.randomUUID()],
  )
  return true
}

async function handleSaveGlobalPasteDirect() {
  if (!globalRecognitionResult.value) return
  const targetType = (globalParsedTargetType.value || globalRecognitionResult.value.suggestedType) as ConfigType
  const draft = buildConfigDraftFromParsedPaste(globalRecognitionResult.value, targetType)
  const saved = await persistDraftToGlobalTarget({ ...draft, type: targetType })
  if (saved) {
    showGlobalPasteDrawer.value = false
    notificationService.success(t('devWorkspace.addSuccess'))
  }
}

async function handleSaveAllGlobalPasteDirect(items: PasteRecognitionResult[]) {
  let created = 0
  for (const item of items) {
    const draft = buildConfigDraftFromParsedPaste(item, item.suggestedType)
    if (await persistDraftToGlobalTarget({ ...draft, type: item.suggestedType })) {
      created += 1
    }
  }
  showGlobalPasteDrawer.value = false
  if (created > 0) {
    notificationService.success(t('devWorkspace.pasteDrawer.ai.batchSavedToast', { count: created }))
  }
}

function handleApplyGlobalPasteToEditor() {
  if (!globalRecognitionResult.value) return
  const targetType = (globalParsedTargetType.value || globalRecognitionResult.value.suggestedType) as ConfigType
  const draft = buildConfigDraftFromParsedPaste(globalRecognitionResult.value, targetType)
  globalEditorType.value = targetType
  globalEditorPrefill.value = { ...draft, type: targetType }
  showGlobalPasteDrawer.value = false
  showGlobalEditorDrawer.value = true
  notificationService.success(t('devWorkspace.recognizePasteSuccess', { type: getConfigTypeLabel(targetType) }))
}

async function handleGlobalEditorSave(item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>) {
  const saved = await persistDraftToGlobalTarget(item)
  if (saved) {
    showGlobalEditorDrawer.value = false
    notificationService.success(t('devWorkspace.addSuccess'))
  }
}

useEventListener('nokuo-open-search', () => {
  isSearchOpen.value = true
})

useEventListener('keydown', (event: KeyboardEvent) => {
  if (!vaultStore.state.isUnlocked) return
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    isSearchOpen.value = !isSearchOpen.value
  }
})

useEventListener('nokuo-open-sync-settings', () => {
  openSettings('sync')
})

useEventListener('nokuo-open-account-settings', () => {
  openSettings('account')
})

useEventListener('nokuo-open-team-settings', () => {
  openSettings('team')
})

useEventListener('nokuo-open-ai-settings', () => {
  openSettings('ai')
})

/** 卡片菜单 / 详情页 / 其它入口：带上要引用的配置并（可选）打开助手 */
useEventListener('nokuo-open-ai-assistant', (event: Event) => {
  if (!vaultStore.state.isUnlocked && !devWorkspaceStore.isMemoryPreview) return
  const detail = (event as CustomEvent<{ itemIds?: string[]; openDrawer?: boolean }>).detail || {}
  const ids = Array.isArray(detail.itemIds) ? detail.itemIds.filter(Boolean) : []
  if (ids.length > 0) {
    aiAssistantPresetRefs.value = { ids, nonce: Date.now() }
  }
  if (detail.openDrawer !== false) {
    isAiAssistantOpen.value = true
  }
})

/** ⌘J / Ctrl+J：随时呼出或收起 AI 助手（仅 Vault 已解锁或内存预览模式时） */
useEventListener('keydown', (event: Event) => {
  const e = event as KeyboardEvent
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'j') return
  if (!vaultStore.state.isUnlocked && !devWorkspaceStore.isMemoryPreview) return
  e.preventDefault()
  isAiAssistantOpen.value = !isAiAssistantOpen.value
})

useEventListener('nokuo-preview-scene', (event: Event) => {
  const scene = (event as CustomEvent<{ scene?: string }>).detail?.scene
  if (scene === 'ai') {
    const firstId = devWorkspaceStore.currentItems?.[0]?.id
    if (firstId) {
      aiAssistantPresetRefs.value = { ids: [firstId], nonce: Date.now() }
    }
    isAiAssistantOpen.value = true
  } else if (scene === 'paste') {
    showGlobalPasteDrawer.value = true
  } else if (scene === 'settings') {
    openSettings('ai')
  }
})

function openAiSettingsFromDrawer() {
  openSettings('ai')
}

function handleSendAiReplyToPaste(text: string) {
  triggerGlobalPastePopup(text, false)
}

function openSettings(tab: SettingsTabId = 'general') {
  settingsInitialTab.value = tab
  isSettingsOpen.value = true
}

useEventListener('nokuo-open-project-manager-create', () => {
  isProjectCreateOpen.value = true
})

async function handleSearchSelect(item: ConfigItem) {
  isSearchOpen.value = false
  teamWorkspaceStore.exitTeamScope()
  if (item.projectId) {
    await devWorkspaceStore.setCurrentProject(item.projectId)
  } else {
    await devWorkspaceStore.setWorkspaceScope('personal')
  }
  await router.push('/dev-workspace')
  window.dispatchEvent(new CustomEvent('nokuo-open-config-detail', { detail: { id: item.id } }))
}

async function handleCreateProject(payload: { name: string; affiliation: string }) {
  const project = await devWorkspaceStore.addProject(crypto.randomUUID(), payload.name, {
    affiliation: payload.affiliation,
  })
  if (!project?.id) {
    return
  }

  await devWorkspaceStore.setCurrentProject(project.id)
}

async function handleLockVault() {
  if (devWorkspaceStore.isMemoryPreview) {
    notificationService.info(t('devWorkspace.previewBanner.description'))
    return
  }
  try {
    vaultStore.lock()
  } finally {
    await router.push('/unlock-vault')
  }
}

if (vaultStore.state.isUnlocked && devWorkspaceStore.meta === null) {
  void devWorkspaceStore.init().catch((error) => {
    console.warn('Failed to initialize dev workspace:', error)
  })
}
</script>

<style scoped>
.console-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--app-bg);
  color: var(--app-text-primary);
}

.console-body {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.console-workbench,
.console-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.console-clipboard-float {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 950;
  width: min(368px, calc(100vw - 32px));
}

.clipboard-float-enter-active,
.clipboard-float-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.clipboard-float-enter-from,
.clipboard-float-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}
</style>
