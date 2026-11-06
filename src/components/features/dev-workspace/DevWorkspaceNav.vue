<template>
  <div class="dev-workspace-nav">
    <Input
      v-model="searchModel"
      :clearable="true"
      class="nav-search"
      :placeholder="t('devWorkspace.nav.searchPlaceholder')"
    />
    <AppSelect
      v-model="filterModel"
      class="nav-filter"
      :options="filterOptions"
      :placeholder="t('devWorkspace.nav.filterPlaceholder')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Input } from '@/components/ui/input'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import { getWorkspaceFilterOptions, type WorkspaceFilterMode } from './devWorkspaceSchema'

const { t } = useI18n()

const props = defineProps<{
  searchQuery: string
  filterMode: WorkspaceFilterMode
}>()

const emit = defineEmits<{
  (e: 'update:searchQuery', value: string): void
  (e: 'update:filterMode', value: WorkspaceFilterMode): void
}>()
const searchModel = computed({
  get: () => props.searchQuery,
  set: (value: string) => emit('update:searchQuery', value),
})
const filterModel = computed({
  get: () => props.filterMode,
  set: (value: WorkspaceFilterMode) => emit('update:filterMode', value),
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
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.nav-search {
  flex: 1 1 220px;
  min-width: 0;
}

.nav-filter {
  width: 118px;
  flex: 0 0 118px;
}

@media (max-width: 920px) {
  .dev-workspace-nav {
    flex-wrap: wrap;
  }

  .nav-search {
    flex-basis: 100%;
  }

  .nav-filter {
    width: 128px;
    flex-basis: 128px;
  }
}
</style>
