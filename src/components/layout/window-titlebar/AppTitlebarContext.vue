<template>
  <div class="app-titlebar-context" data-window-drag-ignore="true" @mousedown.stop>
    <button
      type="button"
      class="search-trigger"
      :title="t('titlebarContext.search')"
      :aria-label="t('titlebarContext.search')"
      @click="openSearch"
    >
      <Search :size="14" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { Search } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

const OPEN_SEARCH_EVENT = 'nokuo-open-search'

const { t } = useI18n()

function openSearch() {
  window.dispatchEvent(new CustomEvent(OPEN_SEARCH_EVENT))
}
</script>

<style scoped>
.app-titlebar-context {
  position: relative;
  height: 100%;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-05);
  padding: 0 var(--app-space-1) 0 var(--app-space-05);
  flex-shrink: 0;
}

.search-trigger:hover {
  background: var(--app-surface-hover);
}

.search-trigger {
  width: var(--app-control-xs);
  height: var(--app-control-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background var(--app-motion-fast), color var(--app-motion-fast);
}

@media (max-width: 760px) {
  .app-titlebar-context {
    gap: 1px;
    padding: 0 var(--app-space-05) 0 1px;
  }

  .search-trigger {
    width: 22px;
    height: 22px;
  }
}
</style>
