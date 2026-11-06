<template>
    <div class="editor-header">
        <div class="file-info" v-if="currentFile">
            <FileText class="file-icon" />
            <span class="file-name">{{ currentFile.name }}</span>
            <span class="file-status" v-show="hasUnsavedChanges">●</span>
        </div>
        <div class="editor-actions" v-if="currentFile">
            <div ref="projectLinkerRef" class="project-linker-wrap">
                <button
                    class="project-linker-trigger"
                    :class="{ open: projectLinkerOpen }"
                    @click="projectLinkerOpen = !projectLinkerOpen"
                >
                    <Link2 :size="14" />
                    <span class="project-linker-label">{{ t('editor.header.projectLinks') }}</span>
                    <span v-if="linkedProjectCount > 0" class="project-linker-badge">{{ linkedProjectCount }}</span>
                    <ChevronDown :size="11" class="project-linker-caret" />
                </button>

                <ProjectLinkerPanel
                    v-if="projectLinkerOpen && currentFile"
                    class="project-linker-panel"
                    :document-id="currentFile.id"
                    @close="projectLinkerOpen = false"
                />
            </div>

            <button
                v-if="showRelatedToggle"
                type="button"
                class="related-panel-trigger"
                :class="{ open: isRelatedPanelOpen }"
                :title="isRelatedPanelOpen ? t('editor.header.collapseRelatedPanel') : t('editor.header.expandRelatedPanel')"
                @click="$emit('open-related-panel')"
            >
                <Link2 :size="14" />
                <span class="related-panel-trigger__label">{{ t('editor.header.related') }}</span>
                <span v-if="relatedEntryCount > 0" class="related-panel-trigger__badge">{{ relatedEntryCount }}</span>
            </button>

            <button class="sync-control" :class="`is-${syncDisplay.tone}`"
                @click="syncStore.syncCurrentFile()" :title="syncDisplay.title">
                <component :is="syncDisplay.icon" class="sync-control__icon" :class="{ spin: syncDisplay.spinning }" />
                <span class="sync-control__label">{{ syncDisplay.label }}</span>
            </button>
            <button class="action-btn" :class="{ active: isEditorFullWidth }" @click="$emit('toggle-full-width')"
                :title="isEditorFullWidth ? t('editor.header.exitFullWidth') : t('editor.header.enterFullWidth')">
                <component :is="isEditorFullWidth ? Minimize2 : Maximize2" class="icon" />
            </button>
            <button class="action-btn" @click="$emit('copy-wechat')" :title="t('editor.copyToWeChat')">
                <Share2 class="icon" />
            </button>
            <button class="action-btn" :class="{ active: isDevicePreviewMode }" @click="$emit('toggle-device-preview')"
                :title="t('editor.devicePreview')">
                <Eye class="icon" />
            </button>
            <button class="action-btn" @click="$emit('start-presentation')" :title="t('editor.presentationMode')">
                <Presentation class="icon" />
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, Clock, FileText, Share2, Eye, Presentation, RefreshCw, Check, Maximize2, Minimize2, X, Link2, ChevronDown } from 'lucide-vue-next'
import type { FileNode } from '../../stores/files'
import { useSyncStore } from '../../stores/sync'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'
import ProjectLinkerPanel from '@/components/features/projects/ProjectLinkerPanel.vue'
import { t } from '@/i18n'

const syncStore = useSyncStore()

const props = defineProps<{
    currentFile: FileNode | null
    hasUnsavedChanges: boolean
    isDevicePreviewMode: boolean
    isEditorFullWidth: boolean
    syncStatus: 'synced' | 'syncing' | 'error'
    syncStatusText: string
    linkedProjectCount: number
    relatedEntryCount?: number
    showRelatedToggle?: boolean
    isRelatedPanelOpen?: boolean
    remoteSyncState?: 'idle' | 'pending' | 'syncing' | 'error'
    remoteSyncError?: string
    remoteConflictCount?: number
    remoteConflictTooltip?: string
}>()

defineEmits<{
    (e: 'copy-wechat'): void
    (e: 'toggle-device-preview'): void
    (e: 'toggle-full-width'): void
    (e: 'start-presentation'): void
    (e: 'open-related-panel'): void
}>()

const projectLinkerOpen = ref(false)
const projectLinkerRef = ref<HTMLElement | null>(null)
useOnClickOutside(projectLinkerRef, () => { projectLinkerOpen.value = false })

const syncDisplay = computed(() => {
    const conflictCount = props.remoteConflictCount ?? 0

    if (conflictCount > 0) {
        return {
            icon: AlertTriangle,
            label: t('editor.sync.conflictCount', { count: conflictCount }),
            title: props.remoteConflictTooltip || t('editor.sync.detectedCloudConflict'),
            tone: 'conflict',
            spinning: false,
        }
    }

    if (props.syncStatus === 'error' || props.remoteSyncState === 'error' || syncStore.syncError) {
        return {
            icon: X,
            label: t('editor.sync.failed'),
            title: props.remoteSyncError || syncStore.syncError || t('editor.sync.failed'),
            tone: 'error',
            spinning: false,
        }
    }

    if (props.syncStatus === 'syncing' && props.syncStatusText.startsWith(t('editor.sync.saving'))) {
        return {
            icon: Clock,
            label: t('editor.sync.saving'),
            title: t('editor.sync.savingLocal'),
            tone: 'dirty',
            spinning: false,
        }
    }

    if (props.syncStatus === 'syncing' || props.remoteSyncState === 'syncing' || syncStore.isSyncing) {
        return {
            icon: RefreshCw,
            label: t('editor.sync.syncing'),
            title: t('editor.sync.syncingRemote'),
            tone: 'syncing',
            spinning: true,
        }
    }

    if (props.remoteSyncState === 'pending') {
        return {
            icon: Clock,
            label: t('editor.sync.pending'),
            title: t('editor.sync.pendingRemote'),
            tone: 'pending',
            spinning: false,
        }
    }

    if (props.hasUnsavedChanges) {
        return {
            icon: Clock,
            label: t('editor.sync.unsaved'),
            title: t('editor.sync.unsavedLocal'),
            tone: 'dirty',
            spinning: false,
        }
    }

    return {
        icon: Check,
        label: syncStore.showSuccess ? t('editor.sync.synced') : props.syncStatusText,
        title: t('editor.sync.clickToSync'),
        tone: 'synced',
        spinning: false,
    }
})
</script>

<style scoped>
.editor-header {
    height: 50px;
    border-bottom: 1px solid var(--app-border-soft);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 24px;
    background-color: color-mix(in srgb, var(--app-surface) 92%, var(--app-bg));
    flex-shrink: 0;
}

.file-info {
    display: flex;
    align-items: center;
    gap: 8px;
}

.file-icon {
    width: 16px;
    height: 16px;
    margin-right: 8px;
    color: var(--app-text-muted);
}

.file-name {
    font-size: var(--app-font-md);
    font-weight: 500;
    color: var(--app-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.file-status {
    font-size: var(--app-font-sm);
    color: var(--app-danger);
    margin-left: 8px;
    line-height: 1;
}

.editor-actions {
    display: flex;
    align-items: center;
    gap: 12px;
}

.action-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: none;
    background: transparent;
    border-radius: var(--app-radius-md);
    cursor: pointer;
    color: var(--app-text-muted);
    transition: all var(--app-motion-base);
}

.action-btn:hover {
    background-color: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.action-btn.active {
    background-color: var(--app-surface-selected);
    color: var(--app-text-primary);
}

.sync-control {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 32px;
    min-width: 88px;
    padding: 0 10px;
    border: 1px solid transparent;
    border-radius: var(--app-radius-md);
    background: transparent;
    color: var(--app-text-muted);
    cursor: pointer;
    font-size: var(--app-font-sm);
    font-weight: 600;
    white-space: nowrap;
    transition: background-color var(--app-motion-base), border-color var(--app-motion-base), color var(--app-motion-base);
}

.sync-control:hover {
    background-color: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.sync-control__icon {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
}

.sync-control.is-synced {
    color: var(--app-text-muted);
}

.sync-control.is-syncing {
    color: var(--app-info);
    background-color: var(--app-info-soft);
}

.sync-control.is-pending,
.sync-control.is-dirty {
    color: var(--app-warning);
    background-color: var(--app-warning-soft);
}

.sync-control.is-error,
.sync-control.is-conflict {
    color: var(--app-danger);
    background-color: var(--app-danger-soft);
}

.icon {
    width: 16px;
    height: 16px;
}

@keyframes spin {
    from {
        transform: rotate(0deg);
    }

    to {
        transform: rotate(360deg);
    }
}

.spin {
    animation: spin 1s linear infinite;
}

.project-linker-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
}

.related-panel-trigger {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 30px;
    padding: 0 8px;
    border: 1px solid transparent;
    border-radius: var(--app-radius-md);
    background: transparent;
    color: var(--app-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: var(--app-font-sm);
    font-weight: 600;
    white-space: nowrap;
    transition: background var(--app-motion-fast), color var(--app-motion-fast), border-color var(--app-motion-fast);
}

.related-panel-trigger:hover,
.related-panel-trigger.open {
    background: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.related-panel-trigger__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: var(--app-radius-md);
    background: var(--app-accent, #2563eb);
    color: #fff;
    font-size: var(--app-font-2xs);
    font-weight: 700;
    line-height: 1;
}

.project-linker-trigger {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 30px;
    padding: 0 8px;
    border: 1px solid transparent;
    border-radius: var(--app-radius-md);
    background: transparent;
    color: var(--app-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: var(--app-font-sm);
    font-weight: 600;
    white-space: nowrap;
    transition: background var(--app-motion-fast), color var(--app-motion-fast), border-color var(--app-motion-fast);
}

.project-linker-trigger:hover,
.project-linker-trigger.open {
    background: var(--app-surface-hover);
    color: var(--app-text-primary);
}

.project-linker-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: var(--app-radius-md);
    background: var(--app-accent, #2563eb);
    color: #fff;
    font-size: var(--app-font-2xs);
    font-weight: 700;
    line-height: 1;
}

.project-linker-caret {
    color: var(--app-text-muted);
    transition: transform var(--app-motion-fast);
}

.project-linker-trigger.open .project-linker-caret {
    transform: rotate(180deg);
}

.project-linker-panel {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 30;
}

</style>
