<template>
    <div class="status-bar">
        <div class="status-left">
            <span v-if="currentFile" class="status-path">{{ currentFile.path }}</span>
        </div>
        <span v-if="fileStats" class="status-stats">{{ fileStats }}</span>
    </div>
</template>

<script setup lang="ts">
import type { FileNode } from '../../stores/files'

defineProps<{
    currentFile: FileNode | null
    fileStats?: string
}>()
</script>

<style scoped>
.status-bar {
    height: 40px;
    background-color: var(--app-surface);
    border-top: 1px solid var(--app-border-soft);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 var(--app-space-4);
    font-size: var(--app-font-sm);
    color: var(--app-text-muted);
    flex-shrink: 0;
}

.status-left {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    min-width: 0;
    flex: 1;
}

.status-stats {
    color: var(--app-text-muted);
    white-space: nowrap;
    flex-shrink: 0;
    margin-left: var(--app-space-3);
}

.status-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex-shrink: 1;
    min-width: 0;
}
</style>
