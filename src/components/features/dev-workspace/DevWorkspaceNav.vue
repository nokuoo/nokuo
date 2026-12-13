<template>
  <div class="dev-workspace-nav">
    <div class="nav-search">
      <Search :size="15" aria-hidden="true" />
      <Input
        v-model="searchModel"
        :clearable="true"
        :aria-label="t('devWorkspace.nav.searchPlaceholder')"
        :placeholder="t('devWorkspace.nav.searchPlaceholder')"
      />
    </div>
    <AppSelect
      v-model="filterModel"
      class="nav-filter"
      :options="filterOptions"
      :aria-label="t('devWorkspace.nav.filterPlaceholder')"
      :placeholder="t('devWorkspace.nav.filterPlaceholder')"
    />
    <AppSelect
      v-model="sortModel"
      class="nav-sort"
      :options="sortOptions"
      :aria-label="t('devWorkspace.nav.sortPlaceholder')"
      :placeholder="t('devWorkspace.nav.sortPlaceholder')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Search } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { Input } from '@/components/ui/input'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import { getWorkspaceFilterOptions, getWorkspaceSortOptions, type WorkspaceFilterMode, type WorkspaceSortMode } from './devWorkspaceSchema'

const { t } = useI18n()

const props = defineProps<{
  searchQuery: string
  filterMode: WorkspaceFilterMode
  sortMode: WorkspaceSortMode
}>()

const emit = defineEmits<{
  (e: 'update:searchQuery', value: string): void
  (e: 'update:filterMode', value: WorkspaceFilterMode): void
  (e: 'update:sortMode', value: WorkspaceSortMode): void
}>()
const searchModel = computed({
  get: () => props.searchQuery,
  set: (value: string) => emit('update:searchQuery', value),
})
const filterModel = computed({
  get: () => props.filterMode,
  set: (value: WorkspaceFilterMode) => emit('update:filterMode', value),
})
const sortModel = computed({
  get: () => props.sortMode,
  set: (value: WorkspaceSortMode) => emit('update:sortMode', value),
})
const sortOptions = computed(() => {
  return getWorkspaceSortOptions().map((option) => ({
    label: option.label,
    value: option.value,
  }))
})
const filterOptions = computed(() => {
  return getWorkspaceFilterOptions().map((option) => ({
    label: t(`devWorkspace.nav.filterOptions.${option.value}`),
    value: option.value,
  }))
})
</script>

<style scoped lang="scss">
.dev-workspace-nav {
  container: workspace-nav / inline-size;
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  align-items: center;
  gap: var(--app-space-2);
  width: 100%;
  --app-accent: var(--workspace-accent-ink);
  --app-focus-ring: var(--workspace-accent-line);
}

.nav-search {
  grid-column: span 8;
  position: relative;
  min-width: 0;
}

.nav-search > svg {
  position: absolute;
  z-index: 1;
  top: 50%;
  left: 11px;
  transform: translateY(-50%);
  color: var(--workspace-muted);
  pointer-events: none;
}

.nav-search :deep(.app-input) {
  padding-inline: 34px;
  text-overflow: ellipsis;
}

.dev-workspace-nav :deep(.app-input),
.dev-workspace-nav :deep(.app-select-trigger) {
  min-width: 0;
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  border-color: var(--workspace-line);

  &:focus-visible, &:focus {
    border-color: var(--workspace-accent-ink);
  }
}

.nav-filter, .nav-sort {
  grid-column: span 2;
  min-width: 0;
}

.dev-workspace-nav :deep(.app-select-trigger > span:first-child) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

@container workspace-nav (max-width: 728px) {
  .nav-search { grid-column: span 6; }
  .nav-filter, .nav-sort { grid-column: span 3; }
}

@container workspace-nav (max-width: 435px) {
  .nav-search { grid-column: 1 / -1; }
  .nav-filter, .nav-sort { grid-column: span 6; }
}
</style>
