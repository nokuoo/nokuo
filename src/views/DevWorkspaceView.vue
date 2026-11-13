<template>
    <div class="workspace-page">
        <div class="main-content">
            <DevWorkspacePanel />
        </div>
    </div>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDevWorkspaceStore } from '../stores/devWorkspace'
import DevWorkspacePanel from '../components/features/dev-workspace/DevWorkspacePanel.vue'

const route = useRoute()
const devWorkspaceStore = useDevWorkspaceStore()

watch(() => route.params.module || (devWorkspaceStore.isMemoryPreview ? route.query.module : undefined), (module) => {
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
