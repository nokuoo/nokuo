<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="dialogTitle"
    width="860px"
    :close-on-outside="false"
  >
    <div class="picker-header">
      <div class="search-row">
        <div class="template-search">
          <Search :size="17" />
          <input v-model="query" type="search" :placeholder="modulePickerTexts.searchPlaceholder" autofocus />
          <button v-if="query" type="button" :aria-label="t('devWorkspace.modulePicker.clearSearchAria')" @click="query = ''">
            <X :size="15" />
          </button>
        </div>
        <button class="custom-template-entry" type="button" @click="openCustomTemplate()">
          <Plus :size="14" />
          {{ modulePickerTexts.customTemplateEntry }}
        </button>
      </div>

      <div class="category-tabs" role="tablist" :aria-label="t('devWorkspace.modulePicker.categoryLabel')">
        <button
          v-for="category in categoryOptions"
          :key="category.id"
          type="button"
          class="category-tab"
          :class="{ active: selectedCategory === category.id }"
          @click="selectedCategory = category.id"
        >
          {{ category.name }}<span class="tab-count">{{ category.count }}</span>
        </button>
      </div>

      <section v-if="quickAccessTemplates.length && !query && selectedCategory === 'all'" class="quick-access-section">
        <div class="section-title"><Zap :size="14" />{{ modulePickerTexts.quickAccessSectionTitle }}</div>
        <div class="quick-list">
          <button
            v-for="entry in featuredProviders"
            :key="`provider-${entry.provider.value}`"
            type="button"
            :data-category="entry.template.categoryId"
            @click="handleSelect(entry.template, entry.provider.value)"
          >{{ entry.provider.label }}</button>
          <button
            v-for="template in quickAccessTemplates"
            :key="'qa-' + template.id"
            type="button"
            :data-category="template.categoryId"
            @click="handleSelect(template)"
          >
            {{ template.name }}
          </button>
        </div>
      </section>
      <section v-if="providerMatches.length" class="quick-access-section">
        <div class="section-title">{{ t('devWorkspace.modulePicker.providerResults') }}</div>
        <div class="quick-list">
          <button v-for="entry in providerMatches" :key="`${entry.template.id}-${entry.provider.value}`" type="button"
            :data-category="entry.template.categoryId" @click="handleSelect(entry.template, entry.provider.value)">
            {{ entry.provider.label }} · {{ entry.template.name }}
          </button>
        </div>
      </section>
    </div>

    <div class="module-grid">
      <template v-if="showGrouped">
        <template v-for="group in groupedTemplates" :key="'g-' + group.id">
          <div class="group-header" :data-category="group.id">
            <span class="group-icon"><component :is="resolveIcon(group.id)" :size="14" /></span>
            <span class="group-name">{{ group.name }}</span>
            <span class="group-count">{{ group.templates.length }}</span>
          </div>
          <div
            v-for="template in group.templates"
            :key="template.id"
            class="module-card"
            :data-category="template.categoryId"
            role="button"
            tabindex="0"
            @click="handleSelect(template)"
            @keydown.enter="handleSelect(template)"
          >
            <div class="module-icon">
              <component :is="resolveIcon(template.categoryId)" :size="18" />
            </div>
            <div class="module-body">
              <div class="module-heading">
                <h3 class="module-title">
                  <span
                    v-for="(seg, i) in highlightSegments(template.name)"
                    :key="i"
                    :class="{ 'text-highlight': seg.highlight }"
                  >{{ seg.text }}</span>
                </h3>
                <div v-if="template.source === 'custom'" class="module-heading-meta">
                  <span class="custom-badge">{{ t('devWorkspace.modulePicker.customBadge') }}</span>
                  <button type="button" :title="t('devWorkspace.modulePicker.editTemplate')" @click.stop="openCustomTemplate(template)"><Pencil :size="12" /></button>
                </div>
              </div>
              <p class="module-description">
                <span
                  v-for="(seg, i) in highlightSegments(template.description)"
                  :key="i"
                  :class="{ 'text-highlight': seg.highlight }"
                >{{ seg.text }}</span>
              </p>
              <div class="module-tags">
                <span
                  v-for="tag in template.tags"
                  :key="tag"
                  class="module-tag"
                  @click.stop="query = tag"
                >{{ tag }}</span>
              </div>
            </div>
          </div>
        </template>
      </template>
      <template v-else>
        <div
          v-for="template in visibleTemplates"
          :key="template.id"
          class="module-card"
          :data-category="template.categoryId"
          role="button"
          tabindex="0"
          @click="handleSelect(template)"
          @keydown.enter="handleSelect(template)"
        >
          <div class="module-icon">
            <component :is="resolveIcon(template.categoryId)" :size="18" />
          </div>
          <div class="module-body">
            <div class="module-heading">
              <h3 class="module-title">
                <span
                  v-for="(seg, i) in highlightSegments(template.name)"
                  :key="i"
                  :class="{ 'text-highlight': seg.highlight }"
                >{{ seg.text }}</span>
              </h3>
              <div v-if="template.source === 'custom'" class="module-heading-meta">
                <span class="custom-badge">{{ t('devWorkspace.modulePicker.customBadge') }}</span>
                <button type="button" :title="t('devWorkspace.modulePicker.editTemplate')" @click.stop="openCustomTemplate(template)"><Pencil :size="12" /></button>
              </div>
            </div>
            <p class="module-description">
              <span
                v-for="(seg, i) in highlightSegments(template.description)"
                :key="i"
                :class="{ 'text-highlight': seg.highlight }"
              >{{ seg.text }}</span>
            </p>
            <div class="module-tags">
              <span
                v-for="tag in template.tags"
                :key="tag"
                class="module-tag"
                @click.stop="query = tag"
              >{{ tag }}</span>
            </div>
          </div>
        </div>
      </template>
    </div>
    <div v-if="!showGrouped && visibleTemplates.length === 0" class="empty-result">{{ modulePickerTexts.emptyResult }}</div>
  </AppDialog>
  <CustomTemplateDialog
    v-model="showCustomTemplateDialog"
    :editing-template="editingTemplate"
    @save="handleSaveCustomTemplate"
    @delete="handleDeleteCustomTemplate"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Plus, Search, X, Zap } from 'lucide-vue-next'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import CustomTemplateDialog from './CustomTemplateDialog.vue'
import {
  createTemplateSelection,
  getConfigTemplate,
  getAllConfigTemplates,
  getConfigCategories,
  getTemplatesByCategory,
  searchConfigTemplates,
  type ConfigCategoryId,
  type ConfigTemplateDefinition,
  type ConfigTemplateSelection,
} from './templates'
import {
  MODULE_PICKER_COMMON_TEMPLATE_IDS,
  MODULE_PICKER_CATEGORY_ICONS,
  getModulePickerTexts,
} from './module-picker-config'

const props = defineProps<{
  modelValue: boolean
  initialCategory?: ConfigCategoryId | 'all'
}>()
const store = useDevWorkspaceStore()
const { t } = useI18n()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'select', selection: ConfigTemplateSelection): void
}>()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const RECENT_TEMPLATE_KEY = 'dev-workspace:recent-templates'
const RECENT_MAX = 8
const query = ref('')
const selectedCategory = ref<ConfigCategoryId | 'all'>('all')
const recentTemplateIds = ref<string[]>([])
const showCustomTemplateDialog = ref(false)
const editingTemplate = ref<ConfigTemplateDefinition | null>(null)
const modulePickerTexts = computed(() => {
  return getModulePickerTexts()
})
const categoryOptions = computed(() => {
  const all = getAllConfigTemplates()
  return [
    { id: 'all' as const, name: modulePickerTexts.value.allCategoryLabel, count: all.length },
    ...getConfigCategories().slice().sort((left, right) => left.order - right.order).map((cat) => ({
      id: cat.id,
      name: cat.name,
      count: all.filter((tmpl) => tmpl.categoryId === cat.id).length,
    })),
  ]
})
const showGrouped = computed(() => selectedCategory.value === 'all' && !query.value.trim())
const visibleTemplates = computed(() => {
  return searchConfigTemplates(query.value, selectedCategory.value)
})
const groupedTemplates = computed(() => {
  return getConfigCategories()
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      templates: getTemplatesByCategory(cat.id),
    }))
    .filter((group) => group.templates.length > 0)
})
const quickAccessTemplates = computed(() => {
  const recent = recentTemplateIds.value
    .map((id) => getConfigTemplate(id))
    .filter((tmpl): tmpl is ConfigTemplateDefinition => !!tmpl)
  const recentIds = new Set(recent.map((t) => t.id))
  const fallback = MODULE_PICKER_COMMON_TEMPLATE_IDS
    .map((id) => getConfigTemplate(id))
    .filter((tmpl): tmpl is ConfigTemplateDefinition => !!tmpl)
    .filter((tmpl) => !recentIds.has(tmpl.id))
  return [...recent, ...fallback].slice(0, RECENT_MAX)
})
const featuredProviders = computed(() => [
  { templateId: 'payment', providerId: 'wechat-pay' },
  { templateId: 'payment', providerId: 'alipay' },
  { templateId: 'social-platform', providerId: 'wechat-miniprogram' },
].flatMap(({ templateId, providerId }) => {
  const template = getConfigTemplate(templateId)
  const provider = template?.providers?.find((item) => item.value === providerId)
  return template && provider ? [{ template, provider }] : []
}))
const providerMatches = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  if (!term) return []
  return visibleTemplates.value.flatMap((template) => (template.providers || [])
    .filter((provider) => [provider.label, provider.value, ...provider.fields.flatMap((field) => [field.key, field.label, ...(field.aliases || [])])]
      .some((value) => value.toLocaleLowerCase().includes(term)))
    .map((provider) => ({ template, provider })))
})
const dialogTitle = computed(() => modulePickerTexts.value.dialogTitle)

function resolveIcon(categoryId: ConfigCategoryId) {
  return MODULE_PICKER_CATEGORY_ICONS[categoryId]
}

interface HighlightSegment {
  text: string
  highlight: boolean
}

function highlightSegments(text: string): HighlightSegment[] {
  const q = query.value.trim().toLocaleLowerCase()
  if (!q || !text) return [{ text, highlight: false }]
  const normalized = text.toLocaleLowerCase()
  const idx = normalized.indexOf(q)
  if (idx === -1) return [{ text, highlight: false }]
  const segments: HighlightSegment[] = []
  if (idx > 0) segments.push({ text: text.slice(0, idx), highlight: false })
  segments.push({ text: text.slice(idx, idx + q.length), highlight: true })
  const rest = text.slice(idx + q.length)
  if (rest) segments.push({ text: rest, highlight: false })
  return segments
}

function loadRecentTemplates() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_TEMPLATE_KEY) || '[]')
    recentTemplateIds.value = Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && getAllConfigTemplates().some((template) => template.id === id)).slice(0, RECENT_MAX)
      : []
  } catch {
    recentTemplateIds.value = []
  }
}

function openCustomTemplate(template: ConfigTemplateDefinition | null = null) {
  editingTemplate.value = template
  showCustomTemplateDialog.value = true
}

async function handleSaveCustomTemplate(value: Omit<ConfigTemplateDefinition, 'id' | 'source' | 'createdAt' | 'updatedAt'>) {
  try {
    if (editingTemplate.value) await store.updateCustomTemplate(editingTemplate.value.id, value)
    else await store.addCustomTemplate(value)
    showCustomTemplateDialog.value = false
    editingTemplate.value = null
    notificationService.success(t('devWorkspace.modulePicker.saveSuccess'))
  } catch (error) {
    notificationService.warning(error instanceof Error ? error.message : t('devWorkspace.modulePicker.saveFailed'))
  }
}

async function handleDeleteCustomTemplate(template: ConfigTemplateDefinition) {
  const confirmed = await confirmDialogService.confirm({
    title: t('devWorkspace.modulePicker.deleteTitle'), message: t('devWorkspace.modulePicker.deleteMessage', { name: template.name }), tone: 'danger', confirmLabel: t('devWorkspace.modulePicker.deleteConfirm'), cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  try {
    await store.deleteCustomTemplate(template.id)
    showCustomTemplateDialog.value = false
    editingTemplate.value = null
    notificationService.success(t('devWorkspace.modulePicker.deleteSuccess'))
  } catch (error) {
    notificationService.warning(error instanceof Error ? error.message : t('devWorkspace.modulePicker.deleteFailed'))
  }
}

function handleSelect(template: ConfigTemplateDefinition, providerValue?: string) {
  const nextIds = [template.id, ...recentTemplateIds.value.filter((id) => id !== template.id)].slice(0, RECENT_MAX)
  recentTemplateIds.value = nextIds
  localStorage.setItem(RECENT_TEMPLATE_KEY, JSON.stringify(nextIds))
  const selection = createTemplateSelection(template)
  if (providerValue) selection.defaultValues.provider = providerValue
  emit('select', selection)
  dialogVisible.value = false
}

watch(dialogVisible, (visible) => {
  if (!visible) return
  query.value = ''
  selectedCategory.value = props.initialCategory || 'all'
  loadRecentTemplates()
}, { immediate: true })
</script>

<style scoped lang="scss">
/* 分类颜色 */
[data-category="project-entry"] { --cat-color: #3b82f6; --cat-soft: rgba(59, 130, 246, 0.08); }
[data-category="credentials"] { --cat-color: #f59e0b; --cat-soft: rgba(245, 158, 11, 0.08); }
[data-category="infrastructure"] { --cat-color: #10b981; --cat-soft: rgba(16, 185, 129, 0.08); }
[data-category="external-services"] { --cat-color: #8b5cf6; --cat-soft: rgba(139, 92, 246, 0.08); }
[data-category="delivery"] { --cat-color: #14b8a6; --cat-soft: rgba(20, 184, 166, 0.08); }

.picker-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--app-surface-elevated);
  padding-bottom: 4px;
}

.search-row {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.template-search {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 14px;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text-muted);
}

.template-search:focus-within {
  border-color: var(--app-accent);
}

.template-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--app-text-primary);
  font-size: 13px;
}

.template-search input::-webkit-search-cancel-button {
  display: none;
}

.template-search button {
  display: inline-flex;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.custom-template-entry {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 14px;
  height: 42px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  cursor: pointer;
  font-size: 13px;
  transition: border-color var(--app-motion-fast), background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.custom-template-entry:hover {
  border-color: var(--app-accent);
  color: var(--app-accent);
  background: var(--app-accent-soft);
}

.category-tabs {
  display: flex;
  gap: 6px;
  margin: 0 0 12px;
  overflow-x: auto;
}

.category-tab {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  font-size: 13px;
}

.category-tab:hover {
  background: var(--app-surface-subtle);
  color: var(--app-text-primary);
}

.category-tab.active {
  border-color: var(--app-border);
  background: var(--app-surface-subtle);
  color: var(--app-text-primary);
}

.tab-count {
  font-size: 11px;
  color: var(--app-text-muted);
}

.quick-access-section {
  margin-bottom: 12px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--app-text-muted);
  font-size: 12px;
}

.quick-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.quick-list button {
  flex: 0 0 auto;
  padding: 4px 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  cursor: pointer;
  font-size: 12px;
  transition: border-color var(--app-motion-fast), color var(--app-motion-fast);
}

.quick-list button:hover {
  border-color: var(--app-accent);
  color: var(--app-accent);
}

.module-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.group-header {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 0 4px;
}

.group-icon {
  display: inline-flex;
  color: var(--cat-color, var(--app-text-muted));
}

.group-name {
  font-size: 13px;
  color: var(--app-text-primary);
}

.group-count {
  font-size: 11px;
  color: var(--app-text-muted);
}

.module-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: 12px;
  background: var(--app-surface);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--app-motion-fast), background-color var(--app-motion-fast);

  &:hover {
    border-color: var(--cat-color, var(--app-accent));
    background: var(--cat-soft, var(--app-accent-soft));
  }
}

.module-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: var(--cat-soft, var(--app-surface-subtle));
  color: var(--cat-color, var(--app-accent));
  flex-shrink: 0;
}

.module-title {
  margin: 0;
  font-size: 14px;
  color: var(--app-text-primary);
}

.module-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.module-heading-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.module-heading-meta .custom-badge {
  color: var(--app-accent);
  font-size: 11px;
}

.module-heading-meta button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}

.module-heading-meta button:hover { background: var(--app-surface-hover); color: var(--app-text-primary); }

.module-description {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-text-secondary);
}

.module-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.module-tag {
  padding: 3px 6px;
  border-radius: 999px;
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: background-color var(--app-motion-fast), color var(--app-motion-fast);
}

.module-tag:hover {
  background: var(--app-accent-soft);
  color: var(--app-accent);
}

.text-highlight {
  background: var(--app-accent-soft);
  color: var(--app-accent);
  border-radius: 2px;
  padding: 0 1px;
}

.empty-result {
  padding: 48px 16px;
  text-align: center;
  color: var(--app-text-muted);
}

@media (max-width: 680px) {
  .module-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .module-grid {
    grid-template-columns: 1fr;
  }
}
</style>
