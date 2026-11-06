<template>
    <div class="nav-pane" :class="{ 'collapsed': collapsed }">
        <div class="nav-items">
            <div class="nav-primary-zone">
                <button
                    type="button"
                    class="nav-item nav-item-primary"
                    :class="{ active: isDevWorkspaceRoute && !isSettingsOpen }"
                    @click="handleWorkspaceClick"
                    :title="$t('sidebar.devWorkspace')"
                    :aria-label="$t('sidebar.devWorkspace')"
                    :aria-current="isDevWorkspaceRoute && !isSettingsOpen ? 'page' : undefined"
                >
                    <BriefcaseBusiness class="icon" />
                    <span class="label" v-if="!collapsed">{{ $t('sidebar.devWorkspace') }}</span>
                </button>
            </div>

            <div class="nav-section-label" v-if="!collapsed">{{ $t('sidebar.docsGroup') }}</div>

            <button
                type="button"
                class="nav-item nav-item-secondary"
                :class="{ active: isEditorRoute && currentCategory === ROOT_CATEGORIES.NOTES && !isSettingsOpen }"
                @click="handleCategoryClick(ROOT_CATEGORIES.NOTES)"
                :title="$t('sidebar.notes')"
                :aria-label="$t('sidebar.notes')"
                :aria-current="isEditorRoute && currentCategory === ROOT_CATEGORIES.NOTES ? 'page' : undefined"
            >
                <BookOpen class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.notes') }}</span>
            </button>
            <button
                type="button"
                class="nav-item nav-item-secondary"
                :class="{ active: isEditorRoute && currentCategory === ROOT_CATEGORIES.SNIPPETS && !isSettingsOpen }"
                @click="handleCategoryClick(ROOT_CATEGORIES.SNIPPETS)"
                :title="$t('sidebar.snippets')"
                :aria-label="$t('sidebar.snippets')"
                :aria-current="isEditorRoute && currentCategory === ROOT_CATEGORIES.SNIPPETS ? 'page' : undefined"
            >
                <Puzzle class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.snippets') }}</span>
            </button>
            <button
                type="button"
                class="nav-item nav-item-secondary"
                :class="{ active: isEditorRoute && currentCategory === ROOT_CATEGORIES.DIARIES && !isSettingsOpen }"
                @click="handleCategoryClick(ROOT_CATEGORIES.DIARIES)"
                :title="$t('sidebar.diaries')"
                :aria-label="$t('sidebar.diaries')"
                :aria-current="isEditorRoute && currentCategory === ROOT_CATEGORIES.DIARIES ? 'page' : undefined"
            >
                <Calendar class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.diaries') }}</span>
            </button>

            <div class="nav-divider"></div>

            <button
                type="button"
                class="nav-item"
                :class="{ active: isEditorRoute && currentCategory === SPECIAL_CATEGORIES.RECENT && !isSettingsOpen }"
                @click="handleCategoryClick(SPECIAL_CATEGORIES.RECENT)"
                :title="$t('sidebar.recent')"
                :aria-label="$t('sidebar.recent')"
            >
                <Clock class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.recent') }}</span>
                <span v-if="recentCount > 0" class="nav-badge">{{ recentCount }}</span>
            </button>
            <button
                type="button"
                class="nav-item"
                :class="{ active: isEditorRoute && currentCategory === SPECIAL_CATEGORIES.FAVORITES && !isSettingsOpen }"
                @click="handleCategoryClick(SPECIAL_CATEGORIES.FAVORITES)"
                :title="$t('sidebar.favorites')"
                :aria-label="$t('sidebar.favorites')"
            >
                <Star class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.favorites') }}</span>
                <span v-if="favoriteCount > 0" class="nav-badge">{{ favoriteCount }}</span>
            </button>
            <button
                v-if="conflictCount > 0"
                type="button"
                class="nav-item nav-item-danger"
                :class="{ active: isEditorRoute && currentCategory === SPECIAL_CATEGORIES.CONFLICTS && !isSettingsOpen }"
                @click="handleCategoryClick(SPECIAL_CATEGORIES.CONFLICTS)"
                :title="$t('sidebar.conflicts')"
                :aria-label="$t('sidebar.conflicts')"
            >
                <AlertTriangle class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.conflicts') }}</span>
                <span class="nav-badge nav-badge-danger">{{ conflictCount }}</span>
            </button>

            <div class="nav-divider"></div>

            <button
                type="button"
                class="nav-item trash-item"
                :class="{ active: isEditorRoute && currentCategory === ROOT_CATEGORIES.TRASH && !isSettingsOpen }"
                @click="handleCategoryClick(ROOT_CATEGORIES.TRASH)"
                :title="$t('sidebar.trash')"
                :aria-label="$t('sidebar.trash')"
            >
                <Trash2 class="icon" />
                <span class="label" v-if="!collapsed">{{ $t('sidebar.trash') }}</span>
            </button>
        </div>

        <div class="nav-footer">
            <AccountMenu :collapsed="collapsed" @open-settings="handleSettingsClick" @lock-vault="handleLockVault" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useFilesStore, ROOT_CATEGORIES, SPECIAL_CATEGORIES } from '../../stores/files'
import { useSyncStore } from '../../stores/sync'
import AccountMenu from './AccountMenu.vue'
import {
    BookOpen,
    Puzzle,
    Calendar,
    Trash2,
    Clock,
    Star,
    AlertTriangle,
    BriefcaseBusiness
} from 'lucide-vue-next'

const props = defineProps<{
    collapsed: boolean
    currentCategory: string
    isSettingsOpen: boolean
}>()

const emit = defineEmits<{
    (e: 'category-change', category: string): void
    (e: 'open-settings'): void
    (e: 'lock-vault'): void
}>()

const filesStore = useFilesStore()
const syncStore = useSyncStore()
const router = useRouter()
const route = useRoute()

const isDevWorkspaceRoute = computed(() => {
    return route.path.startsWith('/dev-workspace')
})

const isEditorRoute = computed(() => {
    return route.path === '/editor'
})

const recentCount = computed(() => filesStore.recentFiles.length)
const favoriteCount = computed(() => filesStore.favoriteFiles.length)
const conflictCount = computed(() => syncStore.conflicts.size)

const handleCategoryClick = (category: string) => {
    if (route.path !== '/editor') {
        router.push('/editor')
    }
    emit('category-change', category)
}

const handleWorkspaceClick = () => {
    if (route.path !== '/dev-workspace') {
        router.push('/dev-workspace')
    }
}

const handleSettingsClick = () => {
    emit('open-settings')
}

const handleLockVault = () => {
    emit('lock-vault')
}

</script>

<style scoped>
.nav-pane {
    width: 220px;
    background-color: var(--app-surface-muted);
    border-right: 1px solid var(--app-border-soft);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    transition: width var(--app-motion-base);
    height: 100%;
    position: relative;
}

.nav-pane.collapsed {
    width: 88px;
}

.nav-items {
    flex: 1;
    padding: var(--app-space-2) 10px var(--app-space-2);
    display: flex;
    flex-direction: column;
    gap: var(--app-space-05);
    overflow-y: auto;
}

.nav-primary-zone {
    margin-bottom: var(--app-space-15);
}

.nav-item {
    display: flex;
    align-items: center;
    padding: 7px var(--app-space-3);
    border-radius: var(--app-radius-md);
    cursor: pointer;
    color: var(--app-text-secondary);
    transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
    height: 36px;
    user-select: none;
    width: 100%;
    border: none;
    background: none;
    font-size: inherit;
    text-align: left;
    font-family: inherit;
}

.nav-pane.collapsed .nav-item {
    justify-content: center;
    padding: 7px 0;
}

.nav-item:hover {
    background-color: color-mix(in srgb, var(--app-accent-soft) 42%, transparent);
    color: var(--app-text-primary);
}

.nav-item.active {
    background-color: var(--app-surface-selected);
    color: var(--app-text-primary);
    font-weight: 600;
}

.nav-item-primary.active {
    background-color: color-mix(in srgb, var(--app-accent) 12%, transparent);
    color: var(--app-accent);
}

.nav-item-primary {
    height: 40px;
    padding: 0 var(--app-space-3);
    border-radius: var(--app-radius-md);
    background-color: transparent;
    color: var(--app-text-primary);
    font-weight: 500;
    font-size: var(--app-font-base);
}

.nav-item-primary:hover {
    background-color: color-mix(in srgb, var(--app-accent) 22%, transparent);
    color: var(--app-accent);
}

.nav-item-secondary {
    height: 32px;
}

.nav-section-label {
    margin: var(--app-space-05) var(--app-space-3) var(--app-space-1);
    font-size: var(--app-font-xs);
    font-weight: 600;
    color: var(--app-text-muted);
}

.nav-pane.collapsed .nav-item-primary {
    height: 40px;
    padding: 0;
}

.nav-item .icon {
    width: 18px;
    height: 18px;
    color: inherit;
    flex-shrink: 0;
}

.nav-item .label {
    margin-left: var(--app-space-3);
    font-size: var(--app-font-base);
    line-height: 1;
}

.nav-badge {
    margin-left: auto;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background-color: var(--app-surface-selected);
    color: var(--app-text-secondary);
    font-size: var(--app-font-xs);
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
}

.nav-badge-danger {
    background-color: var(--app-danger-soft);
    color: var(--app-danger);
}

.nav-item-danger {
    color: var(--app-danger);
}

.nav-item-danger:hover {
    background-color: var(--app-danger-soft);
    color: var(--app-danger);
}

.nav-item-danger.active {
    background-color: var(--app-danger-soft);
    color: var(--app-danger);
    font-weight: 500;
}

.nav-pane.collapsed .nav-badge {
    position: absolute;
    top: 2px;
    right: 2px;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    font-size: 9px;
    border-radius: 7px;
}

.nav-pane.collapsed .nav-item {
    position: relative;
}

.vault-status {
    padding: var(--app-space-1) var(--app-space-2) var(--app-space-2);
    display: flex;
    flex-direction: column;
    gap: var(--app-space-05);
}

.status-row {
    display: flex;
    align-items: center;
    gap: var(--app-space-15);
    color: var(--app-text-muted);
    font-size: var(--app-font-xs);
}

.status-icon {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
}

.status-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.nav-divider {
    height: 1px;
    background-color: var(--app-border-soft);
    margin: var(--app-space-15) var(--app-space-2);
}

.trash-item {
    margin-top: var(--app-space-05);
}

.trash-item:hover {
    color: var(--app-danger);
    background-color: var(--app-danger-soft);
}

.trash-item.active {
    color: var(--app-danger);
    background-color: var(--app-danger-soft);
}

.nav-footer {
    padding: var(--app-space-3);
    border-top: 1px solid var(--app-border-soft);
    flex-shrink: 0;
    display: grid;
    gap: var(--app-space-2);
}
</style>
