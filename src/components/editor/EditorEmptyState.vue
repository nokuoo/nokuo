<template>
    <div class="empty-state">
        <!-- Locked State -->
        <div v-if="mode === 'locked'" class="state-content">
            <div class="icon-wrapper">
                <Lock class="state-icon" />
            </div>
            <h2>{{ t('editor.emptyState.lockedTitle') }}</h2>
            <p>{{ t('editor.emptyState.lockedDesc') }}</p>
            <button class="btn btn-primary" @click="$emit('open-settings')">
                {{ t('editor.emptyState.openSettings') }}
            </button>
        </div>

        <!-- Trash State -->
        <div v-else-if="mode === 'trash'" class="state-content">
            <div class="icon-wrapper">
                <Trash2 class="state-icon" />
            </div>
            <h2>{{ t('editor.emptyState.trashTitle') }}</h2>
            <p>{{ t('editor.emptyState.trashDesc') }}</p>
            <p v-html="t('editor.emptyState.trashHint')"></p>
        </div>

        <!-- Category Empty State -->
        <div v-else class="state-content">
            <div class="icon-wrapper">
                <FileText class="state-icon" />
            </div>
            <h2>{{ t('editor.emptyState.categoryTitle') }}</h2>
            <p>
                {{ t('editor.emptyState.categoryDescStart') }}
                <span v-if="categoryName">「{{ categoryName }}」</span>
                {{ t('editor.emptyState.categoryDescEnd') }}
            </p>
            <div class="actions">
                <button class="btn btn-primary" @click="$emit('create-file')">
                    {{ t('editor.emptyState.createFile') }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { FileText, Lock, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

defineProps<{
    mode: 'locked' | 'trash' | 'category'
    categoryName?: string
}>()

defineEmits<{
    (e: 'open-settings'): void
    (e: 'create-file'): void
}>()

const { t } = useI18n()
</script>

<style scoped>
.empty-state {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: color-mix(in srgb, var(--app-surface) 74%, var(--app-surface-muted));
    flex: 1;
    padding: 24px;
}

.state-content {
    text-align: center;
    color: var(--app-text-muted);
    width: min(100%, 560px);
    max-width: 560px;
    padding: 28px 32px;
    border: 1px solid var(--app-border-soft);
    border-radius: var(--app-radius-lg);
    background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.icon-wrapper {
    display: flex;
    justify-content: center;
    margin-bottom: 24px;
}

.state-icon {
    width: 64px;
    height: 64px;
    color: var(--app-text-placeholder);
}

.state-content h2 {
    font-size: 1.25rem;
    color: var(--app-text-primary);
    margin-bottom: 0.75rem;
}

.state-content p {
    color: var(--app-text-secondary);
    line-height: 1.6;
    margin-bottom: 1rem;
}

.state-content .actions {
    display: flex;
    justify-content: center;
}

.btn-primary {
    background-color: var(--app-accent);
    color: var(--app-text-inverse);
    border: 1px solid var(--app-accent);
    padding: var(--app-space-2) var(--app-space-4);
    border-radius: var(--app-radius-md);
    cursor: pointer;
    font-size: var(--app-font-md);
    font-weight: 600;
    transition: background-color var(--app-motion-base), border-color var(--app-motion-base);
}

.btn-primary:hover {
    background-color: var(--app-accent-strong);
    border-color: var(--app-accent-strong);
}
</style>
