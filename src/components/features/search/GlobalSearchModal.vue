<template>
  <Teleport to="body">
    <div class="search-modal-overlay" v-if="visible" @click.self="close">
      <div class="search-modal">
        <div class="search-header">
          <Search class="search-icon" :size="20" />
          <input ref="searchInput" v-model="searchQuery" class="search-input" :placeholder="t('searchModal.placeholder')"
            @keydown.esc="close" />
          <button class="btn-close" @click="close">
            <X :size="20" />
          </button>
        </div>

        <div class="search-body">
          <div v-if="loading" class="loading-state">
            <Loader2 class="spinner" :size="24" />
            <span>{{ t('searchModal.searching') }}</span>
          </div>

          <div v-else-if="results.length > 0" class="results-list">
            <div v-for="result in results" :key="result.id" class="result-item" @click="handleSelect(result)">
              <div class="result-file">
                <KeyRound :size="16" class="file-icon" />
                <span class="file-name">{{ result.name }}</span>
                <span class="file-path">{{ typeLabel(result) }} · {{ result.environment }}</span>
              </div>
              <p v-if="result.snippet" class="match-line">{{ result.snippet }}</p>
            </div>
          </div>

          <div v-else-if="searchQuery" class="empty-state">
            <span>{{ t('searchModal.noResults') }}</span>
          </div>

          <div v-else class="empty-state">
            <span>{{ t('searchModal.emptyHint') }}</span>
          </div>
        </div>

        <div v-if="results.length > 0" class="search-footer">
          <span class="search-stats">
            {{ t('searchModal.summary', { count: results.length }) }}
          </span>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search, X, KeyRound, Loader2 } from 'lucide-vue-next'
import { useDevWorkspaceStore, type ConfigItem } from '@/stores/devWorkspace'
import { normalizeConfigSearchQuery } from '@/components/features/dev-workspace/search'
import { getConfigTypeLabel } from '@/components/features/dev-workspace/labels'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-item', item: ConfigItem): void
}>()

const store = useDevWorkspaceStore()
const { t } = useI18n()
const searchQuery = ref('')
const loading = ref(false)
const results = ref<SearchResult[]>([])
const searchInput = ref<HTMLInputElement | null>(null)

interface SearchResult {
  id: string
  name: string
  type: ConfigItem['type']
  environment: string
  snippet: string
  item: ConfigItem
}

const allItems = computed<ConfigItem[]>(() => {
  const data = store.workspaceData
  if (!props.visible || !data) return []
  return [
    ...data.personalItems,
    ...Object.values(data.projectItems).flat(),
  ]
})

watch(() => props.visible, (val) => {
  searchQuery.value = ''
  results.value = []
  if (val) {
    nextTick(() => {
      searchInput.value?.focus()
    })
  }
})

function buildSnippet(text: string, query: string) {
  if (!text) return ''
  const index = text.toLocaleLowerCase().indexOf(query)
  if (index === -1) return ''
  const start = Math.max(0, index - 30)
  const end = Math.min(text.length, index + query.length + 60)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`
}

watch([() => props.visible, searchQuery, allItems], ([visible, input, items], _, onCleanup) => {
  const query = normalizeConfigSearchQuery(input)
  if (!visible || !query) {
    results.value = []
    loading.value = false
    return
  }

  loading.value = true
  results.value = []
  const matches: SearchResult[] = []
  let nextIndex = 0

  function scan() {
    // 首次搜索也要给渲染和输入事件留出时间。
    const deadline = performance.now() + 8
    while (nextIndex < items.length && matches.length < 50) {
      const item = items[nextIndex++]
      const document = store.getSearchDocument(item)
      if (document.text.includes(query)) {
        matches.push({
          id: item.id,
          name: item.name,
          type: item.type,
          environment: item.environment,
          snippet: buildSnippet(document.notesText, query),
          item,
        })
      }
      if (performance.now() >= deadline) break
    }

    if (nextIndex < items.length && matches.length < 50) {
      timer = setTimeout(scan, 0)
    } else {
      results.value = matches
      loading.value = false
    }
  }

  let timer = setTimeout(scan, 200)
  onCleanup(() => clearTimeout(timer))
})

const close = () => {
  emit('close')
}

const handleSelect = (result: SearchResult) => {
  emit('select-item', result.item)
  close()
}

function typeLabel(item: SearchResult) {
  return getConfigTypeLabel(item.type)
}
</script>

<style scoped>
.search-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--app-overlay);
  backdrop-filter: blur(6px);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 100px;
  z-index: 2000;
}

.search-modal {
  width: 600px;
  max-height: 80vh;
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-modal);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.search-header {
  padding: var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid var(--app-border-soft);
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
}

.search-icon {
  color: var(--app-text-muted);
}

.search-input {
  flex: 1;
  border: none;
  font-size: var(--app-font-lg);
  outline: none;
  background: transparent;
  color: var(--app-text-primary);
}

.btn-close {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--app-text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--app-space-1);
  border-radius: var(--app-radius-xs);
}

.btn-close:hover {
  background-color: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.search-body {
  flex: 1;
  overflow-y: auto;
  min-height: 120px;
  max-height: 60vh;
}

.loading-state,
.empty-state {
  padding: var(--app-space-6);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-2);
  color: var(--app-text-muted);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.results-list {
  display: flex;
  flex-direction: column;
}

.result-item {
  padding: var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid var(--app-border-soft);
  cursor: pointer;
  transition: background-color 0.15s;
}

.result-item:hover {
  background-color: var(--app-surface-hover);
}

.result-file {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.file-icon {
  color: var(--app-accent);
  flex-shrink: 0;
}

.file-name {
  font-weight: 600;
  color: var(--app-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-path {
  margin-left: auto;
  flex-shrink: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.match-line {
  margin: var(--app-space-2) 0 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.search-footer {
  padding: var(--app-space-2) var(--app-space-4);
  border-top: 1px solid var(--app-border-soft);
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}
</style>
