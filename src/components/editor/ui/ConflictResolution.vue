<template>
    <div v-if="conflict" class="conflict-resolution-overlay">
        <div class="conflict-modal">
            <div class="conflict-header">
                <h3>{{ $t('sync.conflict.title', { path: conflict.filePath }) }}</h3>
                <p>{{ $t('sync.conflict.desc') }}</p>
            </div>

            <div class="conflict-body">
                <div class="diff-container">
                    <!-- Local Version -->
                    <div class="diff-pane local">
                        <div class="pane-header">
                            <span class="badge local">{{ $t('sync.conflict.localVersion') }}</span>
                            <span class="timestamp">{{ formatDate(conflict.timestamp) }}</span>
                        </div>
                        <div class="pane-content">
                            <pre v-html="localDiffHtml"></pre>
                        </div>
                    </div>

                    <!-- Remote Version -->
                    <div class="diff-pane remote">
                        <div class="pane-header">
                            <span class="badge remote">{{ $t('sync.conflict.remoteVersion') }}</span>
                            <span class="timestamp">{{ $t('sync.conflict.externalChange') }}</span>
                        </div>
                        <div class="pane-content">
                            <pre v-html="remoteDiffHtml"></pre>
                        </div>
                    </div>
                </div>

                <!-- Manual Merge Area (Conditional) -->
                <div v-if="isManualMode" class="manual-merge-area">
                    <div class="pane-header">
                        <span class="badge manual">{{ $t('sync.conflict.manualResult') }}</span>
                    </div>
                    <textarea v-model="manualContent" class="manual-textarea"></textarea>
                </div>
            </div>

            <div class="conflict-actions">
                <template v-if="!isManualMode">
                    <button class="btn btn-save-copy" @click="saveCopy">{{ $t('sync.conflict.saveConflictCopy') }}</button>
                    <button class="btn btn-local" @click="resolve('local')">{{ $t('sync.conflict.keepLocal') }}</button>
                    <button class="btn btn-manual" @click="startManualMerge">{{ $t('sync.conflict.manualMerge')
                        }}</button>
                    <button class="btn btn-remote" @click="resolve('remote')">{{ $t('sync.conflict.keepRemote')
                        }}</button>
                </template>
                <template v-else>
                    <button class="btn btn-cancel" @click="isManualMode = false">{{ $t('common.cancel') }}</button>
                    <button class="btn btn-save" @click="saveManual">{{ $t('sync.conflict.saveMerged') }}</button>
                </template>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSyncStore, type ConflictData } from '@/stores/sync'
import * as Diff from 'diff'

const props = defineProps<{
    fileId: string
}>()

const { t } = useI18n()
const syncStore = useSyncStore()
const conflict = computed(() => syncStore.conflicts.get(props.fileId))

const isManualMode = ref(false)
const manualContent = ref('')

// Initialize manual content when conflict appears
watch(conflict, (newVal) => {
    if (newVal) {
        manualContent.value = newVal.localContent
        isManualMode.value = false
    }
}, { immediate: true })

const diffs = computed(() => {
    if (!conflict.value) return []
    return Diff.diffLines(conflict.value.remoteContent, conflict.value.localContent)
})

const localDiffHtml = computed(() => {
    if (!conflict.value) return ''
    // Compare remote (old) -> local (new)
    // Added lines are green (in local), Removed lines are red (missing in local, present in remote)
    // Wait, for "Local View", we want to see what looks like the local file.
    // Actually, highlighting differences is better.
    // Let's just show the content with highlights.

    // Strategy: 
    // Local Pane: Show Local Content. Highlight parts that are DIFFERENT from Remote.
    // Remote Pane: Show Remote Content. Highlight parts that are DIFFERENT from Local.

    return generateDiffHtml(conflict.value.remoteContent, conflict.value.localContent, 'local')
})

const remoteDiffHtml = computed(() => {
    if (!conflict.value) return ''
    return generateDiffHtml(conflict.value.localContent, conflict.value.remoteContent, 'remote')
})

function generateDiffHtml(base: string, target: string, type: 'local' | 'remote') {
    const d = Diff.diffLines(base, target)
    let html = ''
    d.forEach((part) => {
        // part.added: true if in target but not base
        // part.removed: true if in base but not target
        // part.value: content

        // If we are showing 'target' (e.g. Local Pane, target=Local, base=Remote):
        // We only show parts that exist in target (common + added).
        // We do NOT show removed parts (because they are not in the local file).

        // However, for diff visualization, it's often useful to see what changed.
        // But a simple "This is your file" view should probably just show the file, maybe highlighting added lines.

        if (part.added) {
            html += `<span class="diff-added">${escapeHtml(part.value)}</span>`
        } else if (!part.removed) {
            html += `<span>${escapeHtml(part.value)}</span>`
        }
        // If removed, it's not in the target file, so don't show it in the content view of that file.
    })
    return html
}

function escapeHtml(unsafe: string) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatDate(ts: number) {
    return new Date(ts).toLocaleString()
}

function resolve(choice: 'local' | 'remote') {
    if (props.fileId) {
        syncStore.resolveConflict(props.fileId, choice)
    }
}

function startManualMerge() {
    if (conflict.value) {
        manualContent.value = conflict.value.localContent
        isManualMode.value = true
    }
}

function saveManual() {
    if (props.fileId) {
        syncStore.resolveConflict(props.fileId, 'manual', manualContent.value)
        isManualMode.value = false
    }
}

function saveCopy() {
    if (props.fileId) {
        syncStore.saveConflictCopy(props.fileId)
    }
}
</script>

<style scoped>
.conflict-resolution-overlay {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--app-overlay);
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    backdrop-filter: blur(2px);
}

.conflict-modal {
    background: var(--app-surface);
    width: 90%;
    max-width: 1200px;
    height: 80vh;
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    box-shadow: var(--app-shadow-modal);
    overflow: hidden;
}

.conflict-header {
    padding: 16px 24px;
    border-bottom: 1px solid var(--app-border-soft);
    background: var(--app-surface);
}

.conflict-header h3 {
    margin: 0 0 8px 0;
    color: var(--app-danger);
}

.conflict-body {
    flex: 1;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    padding: 16px;
    background: var(--app-surface-muted);
}

.diff-container {
    display: flex;
    gap: 16px;
    flex: 1;
    overflow: hidden;
}

.diff-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: var(--app-surface);
    border: 1px solid var(--app-border-soft);
    border-radius: 4px;
    overflow: hidden;
}

.pane-header {
    padding: 8px 12px;
    background: var(--app-surface-muted);
    border-bottom: 1px solid var(--app-border-soft);
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.badge {
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
}

.badge.local {
    background: var(--app-info-soft);
    color: var(--app-info);
}

.badge.remote {
    background: var(--app-danger-soft);
    color: var(--app-danger);
}

.badge.manual {
    background: var(--app-warning-soft);
    color: var(--app-warning);
}

.pane-content {
    flex: 1;
    overflow: auto;
    padding: 12px;
    font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
    font-size: 13px;
    line-height: 1.5;
    white-space: pre-wrap;
}

.manual-merge-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    margin-top: 16px;
    background: var(--app-surface);
    border: 1px solid var(--app-border-soft);
    border-radius: 4px;
}

.manual-textarea {
    flex: 1;
    padding: 12px;
    border: none;
    background: var(--app-surface);
    color: var(--app-text-primary);
    resize: none;
    font-family: inherit;
    font-size: 13px;
    outline: none;
}

.conflict-actions {
    padding: 16px 24px;
    border-top: 1px solid var(--app-border-soft);
    background: var(--app-surface);
    display: flex;
    justify-content: flex-end;
    gap: 12px;
}

.btn {
    padding: 8px 16px;
    border-radius: 4px;
    border: none;
    cursor: pointer;
    font-weight: 500;
    transition: opacity 0.2s;
}

.btn:hover {
    opacity: 0.9;
}

.btn-local {
    background: var(--app-accent);
    color: var(--app-text-inverse);
}

.btn-remote {
    background: var(--app-danger);
    color: var(--app-text-inverse);
}

.btn-manual {
    background: var(--app-warning);
    color: var(--app-text-inverse);
}

.btn-cancel {
    background: var(--app-surface-subtle);
    color: var(--app-text-primary);
}

.btn-save {
    background: var(--app-success);
    color: var(--app-text-inverse);
}

.btn-save-copy {
    background: var(--app-info);
    color: var(--app-text-inverse);
}

/* Diff Styles */
:deep(.diff-added) {
    background-color: var(--app-success-soft);
    /* Light green for added lines */
    display: inline-block;
    width: 100%;
}
</style>
