<template>
    <div class="workspace-page">
        <div class="main-content">
            <DevWorkspacePanel @open-document="handleWorkspaceOpenDocument" />
        </div>

        <WorkspacePreviewDrawer
            v-model="workspacePreviewDrawerVisible"
            :mode="workspacePreviewMode"
            :document-file="workspacePreviewDocument"
            :document-content="workspacePreviewDocumentContent"
            :config-item="workspacePreviewConfig"
            :loading="workspacePreviewLoading"
            @open-document="handlePreviewOpenDocument"
            @open-related-doc="handlePreviewRelatedDoc"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { host } from '@/platform/host'
import { useEventListener } from '@/hooks/use-event-listener'
import { useVaultStore } from '../stores/vault'
import { useFilesStore, type FileNode, ROOT_CATEGORIES } from '../stores/files'
import { useDevWorkspaceStore, type ConfigItem } from '../stores/devWorkspace'
import DevWorkspacePanel from '../components/features/dev-workspace/DevWorkspacePanel.vue'
import WorkspacePreviewDrawer from '../components/features/dev-workspace/WorkspacePreviewDrawer.vue'
import { notificationService } from '@/services/notification-service'

const router = useRouter()
const route = useRoute()
const filesStore = useFilesStore()
const vaultStore = useVaultStore()
const devWorkspaceStore = useDevWorkspaceStore()

const isSettingsOpen = ref(false)
const isSearchOpen = ref(false)
const currentCategory = ref<string>(ROOT_CATEGORIES.NOTES)
const lastOpenedFileIdsByCategory = ref<Record<string, string | null>>({})

const workspacePreviewDrawerVisible = ref(false)
const workspacePreviewMode = ref<'document' | 'config' | null>(null)
const workspacePreviewDocument = ref<FileNode | null>(null)
const workspacePreviewDocumentContent = ref('')
const workspacePreviewConfig = ref<ConfigItem | null>(null)
const workspacePreviewLoading = ref(false)
const { t } = useI18n()

const getCategoryForFile = (file: FileNode | null) => {
    let node: FileNode | undefined | null = file

    while (node?.parentId) {
        if (Object.values(ROOT_CATEGORIES).includes(node.parentId as typeof ROOT_CATEGORIES[keyof typeof ROOT_CATEGORIES])) {
            return node.parentId
        }
        node = filesStore.getNodeById(node.parentId)
    }

    return null
}

const getRouteForCategory = (category: string) => {
    if (category === ROOT_CATEGORIES.SNIPPETS) return '/docs/snippets'
    if (category === ROOT_CATEGORIES.DIARIES) return '/docs/diaries'
    if (category === ROOT_CATEGORIES.TRASH) return '/trash'
    return '/docs/notes'
}

const handleCategoryClick = (category: string) => {
    currentCategory.value = category
    isSettingsOpen.value = false
    router.push(getRouteForCategory(category))
}

const handleWorkspaceOpenDocument = async (file: FileNode) => {
    const targetCategory = getCategoryForFile(file) || ROOT_CATEGORIES.NOTES
    lastOpenedFileIdsByCategory.value[targetCategory] = file.id
    currentCategory.value = targetCategory
    await filesStore.setCurrentFile(file)
    await router.push(getRouteForCategory(targetCategory))
}

const handleSearchSelect = async (file: FileNode) => {
    const targetCategory = getCategoryForFile(file) || ROOT_CATEGORIES.NOTES
    currentCategory.value = targetCategory
    await filesStore.setCurrentFile(file)
    isSearchOpen.value = false
    await router.push(getRouteForCategory(targetCategory))
}

const handlePreviewRelatedDoc = async (docId: string) => {
  const doc = filesStore.getNodeById(docId)
  if (!doc || doc.type !== 'file') {
        notificationService.warning(t('devWorkspace.previewDrawer.relatedDocMissing'))
        return
    }

    workspacePreviewMode.value = 'document'
    workspacePreviewConfig.value = null
    workspacePreviewDocument.value = doc
    workspacePreviewDocumentContent.value = doc.content || ''
    workspacePreviewDrawerVisible.value = true
    workspacePreviewLoading.value = true

    try {
        const content = doc.content ?? await filesStore.loadContent(doc.id)
        if (workspacePreviewDocument.value?.id === doc.id) {
            workspacePreviewDocumentContent.value = content || ''
        }
    } finally {
        if (workspacePreviewDocument.value?.id === doc.id) {
            workspacePreviewLoading.value = false
        }
    }
}

const handlePreviewOpenDocument = async (file: FileNode) => {
    workspacePreviewDrawerVisible.value = false
    await handleWorkspaceOpenDocument(file)
}

const handleSettingsClick = () => {
    isSettingsOpen.value = true
}

const handleSearchClick = () => {
    isSearchOpen.value = true
}

useEventListener('nokuo-open-settings', handleSettingsClick)

watch(() => route.params.module, (module) => {
    if (typeof module === 'string') {
        devWorkspaceStore.setCurrentProjectModule(module as any)
    } else {
        devWorkspaceStore.setCurrentProjectModule('all')
    }
}, { immediate: true })
</script>

<style scoped>
.workspace-page {
    height: 100%;
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background-color: var(--app-bg);
    color: var(--app-text-primary);
}

.main-content {
    flex: 1;
    min-width: 0;
    display: flex;
    overflow: hidden;
}
</style>
