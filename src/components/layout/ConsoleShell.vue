<template>
  <div class="console-shell">
    <div class="console-body">
      <ConsoleSidebar
        :collapsed="isNavCollapsed"
        @open-settings="isSettingsOpen = true"
        @lock-vault="handleLockVault"
      />
      <main class="console-main">
        <RouterView />
      </main>
    </div>

    <SettingsModal :visible="isSettingsOpen" @close="isSettingsOpen = false" />
    <GlobalSearchModal :visible="isSearchOpen" @close="isSearchOpen = false" @select-file="handleSearchSelect" />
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
import { useFilesStore, ROOT_CATEGORIES, SPECIAL_CATEGORIES, type FileNode } from '@/stores/files'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'
import { useUiStore } from '@/stores/ui'
import { useEventListener } from '@/hooks/use-event-listener'
import ConsoleSidebar from './ConsoleSidebar.vue'
import SettingsModal from '@/components/features/settings/SettingsModal.vue'
import GlobalSearchModal from '@/components/features/search/GlobalSearchModal.vue'
import CreateWorkspaceEntryModal from '@/components/features/dev-workspace/CreateWorkspaceEntryModal.vue'

const router = useRouter()
const vaultStore = useVaultStore()
const filesStore = useFilesStore()
const devWorkspaceStore = useDevWorkspaceStore()
const uiStore = useUiStore()
const isSettingsOpen = ref(false)
const isSearchOpen = ref(false)
const isProjectCreateOpen = ref(false)
const isNavCollapsed = computed(() => uiStore.isNavCollapsed)

useEventListener('nokuo-open-search', () => {
  isSearchOpen.value = true
})

useEventListener('nokuo-open-project-manager-create', () => {
  isProjectCreateOpen.value = true
})

function getCategoryForFile(file: FileNode | null) {
  let node: FileNode | undefined | null = file

  while (node?.parentId) {
    if (Object.values(ROOT_CATEGORIES).includes(node.parentId as typeof ROOT_CATEGORIES[keyof typeof ROOT_CATEGORIES])) {
      return node.parentId
    }
    node = filesStore.getNodeById(node.parentId)
  }

  return null
}

function routeForCategory(category: string) {
  if (category === SPECIAL_CATEGORIES.RECENT) return '/recent'
  if (category === SPECIAL_CATEGORIES.FAVORITES) return '/favorites'
  if (category === ROOT_CATEGORIES.TRASH) return '/trash'
  if (category === ROOT_CATEGORIES.SNIPPETS) return '/docs/snippets'
  if (category === ROOT_CATEGORIES.DIARIES) return '/docs/diaries'
  return '/docs/notes'
}

async function handleSearchSelect(file: FileNode) {
  const targetCategory = getCategoryForFile(file) || ROOT_CATEGORIES.NOTES
  await filesStore.setCurrentFile(file)
  isSearchOpen.value = false
  await router.push(routeForCategory(targetCategory))
}

async function handleCreateProject(payload: { name: string; affiliation: string; description?: string }) {
  const project = await devWorkspaceStore.addProject(crypto.randomUUID(), payload.name, {
    affiliation: payload.affiliation,
    description: payload.description || '',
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
