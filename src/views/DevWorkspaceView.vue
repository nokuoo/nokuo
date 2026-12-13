<template>
    <div class="workspace-page">
        <div class="main-content">
            <TeamWorkspacePanel v-if="teamWorkspace.isTeamScopeActive" />
            <DevWorkspacePanel v-else />
        </div>
    </div>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDevWorkspaceStore, type ProjectModuleView } from '../stores/devWorkspace'
import { useTeamWorkspaceStore } from '../stores/teamWorkspace'
import DevWorkspacePanel from '../components/features/dev-workspace/DevWorkspacePanel.vue'
import TeamWorkspacePanel from '../components/features/team/TeamWorkspacePanel.vue'

const route = useRoute()
const devWorkspaceStore = useDevWorkspaceStore()
const teamWorkspace = useTeamWorkspaceStore()

watch(() => route.params.module || (devWorkspaceStore.isMemoryPreview ? route.query.module : undefined), (module) => {
    const targetModule = (typeof module === 'string' ? module : 'all') as ProjectModuleView
    if (teamWorkspace.isTeamScopeActive) {
        teamWorkspace.setCurrentModule(targetModule)
    } else {
        devWorkspaceStore.setCurrentProjectModule(targetModule)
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
