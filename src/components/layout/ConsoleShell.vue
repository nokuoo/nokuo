<template>
  <div class="console-shell">
    <div class="console-body">
      <ConsoleSidebar
        :collapsed="isNavCollapsed"
        @open-settings="openSettings()"
        @lock-vault="handleLockVault"
      />
      <main class="console-main">
        <RouterView />
      </main>
    </div>

    <SettingsModal :visible="isSettingsOpen" :initial-tab="settingsInitialTab" @close="isSettingsOpen = false" />
    <GlobalSearchModal :visible="isSearchOpen" @close="isSearchOpen = false" @select-item="handleSearchSelect" />
    <CreateWorkspaceEntryModal
      v-model="isProjectCreateOpen"
      mode="project"
      @create-project="handleCreateProject"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import { useVaultStore } from '@/stores/vault'
import { useDevWorkspaceStore, type ConfigItem } from '@/stores/devWorkspace'
import { useUiStore } from '@/stores/ui'
import { useEventListener } from '@/hooks/use-event-listener'
import ConsoleSidebar from './ConsoleSidebar.vue'
import SettingsModal from '@/components/features/settings/SettingsModal.vue'
import type { SettingsTabId } from '@/components/features/settings/settings-tabs'
import GlobalSearchModal from '@/components/features/search/GlobalSearchModal.vue'
import CreateWorkspaceEntryModal from '@/components/features/dev-workspace/CreateWorkspaceEntryModal.vue'

const router = useRouter()
const vaultStore = useVaultStore()
const devWorkspaceStore = useDevWorkspaceStore()
const uiStore = useUiStore()
const isSettingsOpen = ref(false)
const settingsInitialTab = ref<SettingsTabId>('general')
const isSearchOpen = ref(false)
const isProjectCreateOpen = ref(false)
const isNavCollapsed = computed(() => uiStore.isNavCollapsed)

useEventListener('nokuo-open-search', () => {
  isSearchOpen.value = true
})

useEventListener('nokuo-open-sync-settings', () => {
  openSettings('sync')
})

useEventListener('nokuo-open-account-settings', () => {
  openSettings('account')
})

function openSettings(tab: SettingsTabId = 'general') {
  settingsInitialTab.value = tab
  isSettingsOpen.value = true
}

useEventListener('nokuo-open-project-manager-create', () => {
  isProjectCreateOpen.value = true
})

async function handleSearchSelect(item: ConfigItem) {
  isSearchOpen.value = false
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

.console-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  overflow: hidden;
}
</style>
