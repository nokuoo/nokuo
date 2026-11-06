<template>
  <Teleport to="body">
    <div class="search-modal-overlay" v-if="visible" @click.self="close">
      <div class="search-modal">
        <div class="search-header">
          <Search class="search-icon" :size="20" />
          <input ref="searchInput" v-model="searchQuery" class="search-input" :placeholder="t('searchModal.placeholder')"
            @input="handleInput" @keydown.esc="close" />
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
            <div v-for="result in results" :key="result.file.id" class="result-item" @click="handleSelect(result)">
              <div class="result-file">
                <FileText :size="16" class="file-icon" />
                <span class="file-name">{{ result.file.name }}</span>
                <span class="file-path">{{ result.file.path }}</span>
              </div>
              <div class="result-matches">
                <div v-for="(match, idx) in result.matches" :key="idx" class="match-line">
                  <span class="line-number">{{ match.line }}:</span>
                  <span class="line-content" v-html="highlightMatch(match.content)"></span>
                </div>
              </div>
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
          <span class="search-stats" v-if="results.length > 0">
            {{ t('searchModal.summary', { fileCount: results.length, matchCount: totalMatches }) }}
          </span>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search, X, FileText, Loader2 } from 'lucide-vue-next'
import { useFilesStore, type FileNode } from '../../../stores/files'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-file', file: FileNode): void
}>()

const filesStore = useFilesStore()
const { t } = useI18n()
const searchQuery = ref('')
const loading = ref(false)
const results = ref<SearchResult[]>([])
const searchInput = ref<HTMLInputElement | null>(null)

interface Match {
  line: number
  content: string
}

interface SearchResult {
  file: FileNode
  matches: Match[]
}

const totalMatches = computed(() => {
  return results.value.reduce((acc, curr) => acc + curr.matches.length, 0)
})

watch(() => props.visible, (val) => {
  if (val) {
    searchQuery.value = ''
    results.value = []
    nextTick(() => {
      searchInput.value?.focus()
    })
  }
})

// Simple debounce implementation if lodash is not available
function simpleDebounce(fn: Function, delay: number) {
  let timeout: ReturnType<typeof setTimeout>
  return (...args: any[]) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => fn(...args), delay)
  }
}

const performSearch = async () => {
  if (!searchQuery.value.trim()) {
    results.value = []
    return
  }

  loading.value = true
  const query = searchQuery.value.toLowerCase()
  const searchResults: SearchResult[] = []

  // Get all files (flattened)
  // Assuming filesStore.files contains all nodes. We filter for files.
  const allFiles = filesStore.files.filter(n => n.type === 'file')

  for (const file of allFiles) {
    try {
      // Load content if not already loaded
      let content = file.content
      if (content === undefined) {
        content = await filesStore.loadContent(file.id)
        // Cache content to speed up future searches
        if (content !== undefined) {
          file.content = content
        }
      }

      if (content) {
        const lines = content.split('\n')
        const matches: Match[] = []

        lines.forEach((line, index) => {
          if (line.toLowerCase().includes(query)) {
            // Truncate long lines
            const maxLength = 100
            let displayLine = line.trim()
            if (displayLine.length > maxLength) {
              const matchIndex = displayLine.toLowerCase().indexOf(query)
              const start = Math.max(0, matchIndex - 20)
              const end = Math.min(displayLine.length, matchIndex + query.length + 60)
              displayLine = (start > 0 ? '...' : '') + displayLine.substring(start, end) + (end < displayLine.length ? '...' : '')
            }

            matches.push({
              line: index + 1,
              content: displayLine
            })
          }
        })

        if (matches.length > 0) {
          searchResults.push({
            file,
            matches
          })
        }
      }
    } catch (err) {
      console.error(`Error searching file ${file.name}:`, err)
    }
  }

  results.value = searchResults
  loading.value = false
}

const handleInput = simpleDebounce(performSearch, 300)

const close = () => {
  emit('close')
}

const handleSelect = (result: SearchResult) => {
  emit('select-file', result.file)
  close()
}

const highlightMatch = (text: string) => {
  const query = searchQuery.value
  if (!query) return text
  const regex = new RegExp(`(${escapeRegExp(query)})`, 'gi')
  return text.replace(regex, '<span class="highlight">$1</span>')
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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
  padding: 0;
}

.loading-state,
.empty-state {
  padding: var(--app-space-6);
  text-align: center;
  color: var(--app-text-muted);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-2);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

.results-list {
  padding: var(--app-space-2) 0;
}

.result-item {
  padding: var(--app-space-2) var(--app-space-4);
  cursor: pointer;
  border-bottom: 1px solid var(--app-border-soft);
}

.result-item:hover {
  background-color: var(--app-surface-hover);
}

.result-file {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-bottom: 4px;
  color: var(--app-text-primary);
  font-weight: 500;
}

.file-path {
  font-size: var(--app-font-sm);
  color: var(--app-text-muted);
  font-weight: normal;
}

.match-line {
  font-size: var(--app-font-base);
  color: var(--app-text-secondary);
  font-family: monospace;
  display: flex;
  gap: var(--app-space-2);
  margin-top: 2px;
}

.line-number {
  color: var(--app-text-muted);
  min-width: 24px;
  text-align: right;
}

.search-footer {
  padding: var(--app-space-2) var(--app-space-4);
  background-color: var(--app-surface-muted);
  border-top: 1px solid var(--app-border-soft);
  font-size: var(--app-font-sm);
  color: var(--app-text-muted);
  text-align: right;
}

:deep(.highlight) {
  background-color: var(--app-warning-soft);
  color: var(--app-warning);
  border-radius: 2px;
  padding: 0 var(--app-space-05);
}
</style>
