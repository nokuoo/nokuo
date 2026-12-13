<template>
  <div class="app-titlebar-context" data-window-drag-ignore="true" @mousedown.stop>
    <button
      type="button"
      class="search-trigger"
      :title="t('titlebarContext.search')"
      :aria-label="t('titlebarContext.search')"
      @click="openSearch"
    >
      <Search :size="13" class="search-trigger-icon" />
      <span class="search-trigger-placeholder">{{ t('titlebarContext.searchPlaceholder') }}</span>
      <kbd class="search-trigger-kbd">{{ shortcutLabel }}</kbd>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Search } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useDesktopPlatform } from './useDesktopPlatform'

const OPEN_SEARCH_EVENT = 'nokuo-open-search'

const { t } = useI18n()
const platform = useDesktopPlatform()
const shortcutLabel = computed(() => (platform.value === 'macos' ? '⌘K' : 'Ctrl K'))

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
  justify-content: center;
  padding: 0 var(--app-space-2);
  flex-shrink: 1;
}

.search-trigger {
  width: min(340px, 34vw);
  min-width: 180px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 8px 0 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-muted);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  transition:
    background var(--app-motion-fast),
    border-color var(--app-motion-fast),
    color var(--app-motion-fast),
    box-shadow var(--app-motion-fast);
}

.search-trigger:hover {
  border-color: var(--app-border-strong);
  color: var(--app-text-secondary);
  box-shadow: var(--app-shadow-card);
}

.search-trigger:focus-visible {
  outline: 2px solid var(--app-focus-ring);
  outline-offset: 1px;
}

.search-trigger-icon {
  flex-shrink: 0;
  color: var(--app-text-muted);
}

.search-trigger-placeholder {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}

.search-trigger-kbd {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 5px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-xs);
  background: var(--app-surface-subtle);
  color: var(--app-text-muted);
  font-family: var(--app-font-mono);
  font-size: 10px;
  line-height: 1;
}

@media (max-width: 820px) {
  .search-trigger {
    width: 28px;
    min-width: 28px;
    justify-content: center;
    padding: 0;
    border-color: transparent;
    background: transparent;
  }

  .search-trigger:hover {
    background: var(--app-surface-hover);
    border-color: transparent;
    box-shadow: none;
  }

  .search-trigger-placeholder,
  .search-trigger-kbd {
    display: none;
  }
}
</style>
