<template>
  <Teleport to="body">
    <div v-if="modelValue && item" class="config-detail-layer" @click.self="close">
      <aside class="config-detail-drawer" role="dialog" aria-modal="true" :aria-label="item.name">
        <header class="drawer-header">
          <div class="drawer-header-main">
            <span class="drawer-kicker">{{ typeLabel }}</span>
            <h2>{{ item.name }}</h2>
            <div class="drawer-meta-line">
              <span class="environment-badge">{{ environmentLabel }}</span>
              <span v-if="statusLabel" class="status-badge" :class="`is-${item.status}`">{{ statusLabel }}</span>
            </div>
          </div>
          <button class="drawer-icon-btn drawer-close-btn" type="button" :title="t('devWorkspace.previewDrawer.close')" :aria-label="t('devWorkspace.previewDrawer.close')" @click="close">
            <X :size="16" />
          </button>
        </header>

        <div class="drawer-body">
          <DetailAiAssistantSection
            :item="item"
            :readonly="readonly"
            @save-to-notes="appendAiContentToNotes"
            @apply-patch="applyAiItemPatch"
            @create-derived="emit('createDerived', $event)"
            @open-assistant="continueInAssistant"
          />

          <p v-if="missingRecommendedFields.length" class="status-hint">
            {{ t('devWorkspace.dynamicForm.recommendedMissing', { fields: missingRecommendedFields.map((field) => field.label).join('、') }) }}
          </p>
          <section v-for="group in displayFieldGroups" :key="group.name" class="detail-section">
            <div class="section-title">
              <span class="section-title-text">{{ group.name }}</span>
            </div>
            <div class="field-grid">
              <article v-for="field in group.fields" :key="field.key" class="field-card">
                <div class="field-card-head">
                  <span class="field-card-label">{{ field.label }}</span>
                  <div class="field-card-actions">
                    <button v-if="field.rawValue" class="ghost-icon-btn" type="button"
                      :title="t(isFieldVisible(field) ? 'devWorkspace.configDetail.hideField' : 'devWorkspace.configDetail.showField', { label: field.label })"
                      :aria-label="t(isFieldVisible(field) ? 'devWorkspace.configDetail.hideField' : 'devWorkspace.configDetail.showField', { label: field.label })"
                      @click="toggleFieldVisibility(field)">
                      <component :is="isFieldVisible(field) ? EyeOff : Eye" :size="13" />
                    </button>
                    <button v-if="field.openValue" class="ghost-icon-btn" type="button" :title="t('devWorkspace.configCard.tooltips.openField', { label: field.label })" @click="openLink(field.openValue)">
                      <Globe :size="13" />
                    </button>
                    <button v-if="field.copyValue" class="ghost-icon-btn" type="button" :title="t('devWorkspace.configCard.tooltips.copyField', { label: field.label })" @click="copyField(field)">
                      <Copy :size="13" />
                    </button>
                  </div>
                </div>
                <button
                  v-if="field.openValue"
                  class="field-card-value value-button"
                  :class="{ monospace: field.monospace }"
                  type="button"
                  @click="openLink(field.openValue)"
                >
                  {{ displayFieldValue(field) }}
                </button>
                <span v-else class="field-card-value" :class="{ monospace: field.monospace }">
                  {{ displayFieldValue(field) }}
                </span>
              </article>
            </div>
          </section>

          <section v-if="item.tags.length > 0" class="detail-section">
            <div class="section-title">
              <span class="section-title-text">{{ t('devWorkspace.configDetail.tags') }}</span>
            </div>
            <div class="tag-list">
              <span v-for="tag in item.tags" :key="tag" class="tag-chip">{{ tag }}</span>
            </div>
          </section>

          <section class="detail-section">
            <div class="section-title">
              <span class="section-title-text">{{ t('devWorkspace.configDetail.management') }}</span>
            </div>
            <p class="status-hint">{{ t('devWorkspace.configDetail.statusHint') }}</p>
            <div class="activity-grid">
              <div v-for="entry in managementEntries" :key="entry.key" class="metric">
                <span class="metric-label">{{ entry.label }}</span>
                <span class="metric-value">{{ entry.value }}</span>
              </div>
            </div>
          </section>

          <section class="detail-section">
            <div class="section-title">
              <span class="section-title-text">{{ t('devWorkspace.configDetail.activity') }}</span>
            </div>
            <div class="activity-grid">
              <div class="metric">
                <span class="metric-label">{{ t('devWorkspace.configDetail.createdAt') }}</span>
                <span class="metric-value">{{ formatDate(item.createdAt) }}</span>
              </div>
              <div class="metric">
                <span class="metric-label">{{ t('devWorkspace.configDetail.updatedAt') }}</span>
                <span class="metric-value">{{ formatDate(item.updatedAt) }}</span>
              </div>
              <div v-if="lastUsedAt" class="metric">
                <span class="metric-label">{{ t('devWorkspace.configCard.details.lastUsed') }}</span>
                <span class="metric-value">{{ formatDate(lastUsedAt) }}</span>
              </div>
            </div>
          </section>

          <section class="detail-section">
            <div class="section-title">
              <span class="section-title-text">{{ t('devWorkspace.notes.title') }}</span>
            </div>
            <p v-if="notesExcerpt" class="notes-summary">{{ notesExcerpt }}</p>
            <p v-else class="notes-summary is-empty">{{ t('devWorkspace.notes.empty') }}</p>
            <button v-if="!readonly" class="notes-open-btn" type="button" @click="isNotesDrawerOpen = true">
              <FileText :size="14" />
              <span>{{ notesExcerpt ? t('devWorkspace.notes.open') : t('devWorkspace.notes.create') }}</span>
            </button>
          </section>

          <section v-if="lifecycleEvents.length > 0" class="detail-section">
            <div class="section-title">
              <span class="section-title-text">{{ t('devWorkspace.configDetail.history') }}</span>
            </div>
            <ol class="timeline">
              <li v-for="event in lifecycleEvents" :key="event.id" class="timeline-item">
                <span class="timeline-dot" />
                <div class="timeline-body">
                  <div class="timeline-row">
                    <span class="timeline-type">{{ eventTypeLabel(event.type) }}</span>
                    <time>{{ formatDate(event.timestamp) }}</time>
                  </div>
                  <p v-if="event.note">{{ event.note }}</p>
                </div>
              </li>
            </ol>
          </section>
        </div>

        <footer class="drawer-footer">
          <!-- 主按钮始终是「编辑配置」，避免不同配置类型下主操作悄悄变化导致误触 -->
          <button v-if="!readonly" class="footer-primary" type="button" :title="t('devWorkspace.configCard.actions.editConfig')" @click="emit('edit', item)">
            <Pencil :size="15" />
            <span>{{ t('devWorkspace.configCard.actions.editConfig') }}</span>
          </button>

          <div class="footer-secondary">
            <button v-if="firstOpenField" class="footer-ghost" type="button" :title="t('devWorkspace.configCard.tooltips.openField', { label: firstOpenField.label })" @click="openPrimaryLink">
              <Globe :size="15" />
            </button>
            <div v-if="firstOpenField" class="footer-divider" />
            <button v-if="displayFields.some((field) => field.rawValue)" class="footer-ghost" type="button" :title="plainVisible ? t('devWorkspace.configCard.actions.hidePlainText') : t('devWorkspace.configCard.actions.showPlainText')" @click="togglePlainText">
              <component :is="plainVisible ? EyeOff : Eye" :size="15" />
            </button>
            <div v-if="displayFields.some((field) => field.rawValue)" class="footer-divider" />

            <div v-if="copyFormats.length > 0" ref="copyMenuRef" class="copy-menu">
              <button class="footer-ghost has-chevron" type="button" :title="t('devWorkspace.configCard.actions.copyAs')" @click="showCopyMenu = !showCopyMenu">
                <Copy :size="15" />
                <ChevronDown :size="12" class="copy-chevron" :class="{ 'is-open': showCopyMenu }" />
              </button>
              <div v-if="showCopyMenu" class="copy-dropdown">
                <button
                  v-for="format in copyFormats"
                  :key="format.id"
                  class="copy-dropdown-item"
                  :class="{ 'is-disabled': !!format.disabledReason }"
                  type="button"
                  :disabled="!!format.disabledReason"
                  :title="format.disabledReason || format.label"
                  @click="copyAsFormat(format.id)"
                >
                  {{ format.label }}
                </button>
              </div>
            </div>
          </div>
        </footer>
      </aside>

      <NotesDrawer
        v-if="item"
        v-model="isNotesDrawerOpen"
        :title="item.name"
        :kicker="typeLabel"
        :notes="notesValue"
        :doc-id="`config-notes-${item.id}`"
        :persist="persistNotes"
      />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, Copy, Eye, EyeOff, FileText, Globe, Pencil, X } from 'lucide-vue-next'
import type { ConfigItem } from '@/stores/devWorkspace'
import { useDevWorkspaceStore } from '@/stores/devWorkspace'
import { useSyncStore } from '@/stores/sync'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { host } from '@/platform/host'
import { getConfigTemplate, getMissingRecommendedProviderFields, isSensitiveTemplateField } from './templates'
import { getConfigTypeLabel, readItemValue } from './devWorkspaceSchema'
import { getProviderOption } from './platformConfig'
import { getExportFormats } from './config-export-formatters'
import NotesDrawer from './NotesDrawer.vue'
import DetailAiAssistantSection from './DetailAiAssistantSection.vue'
import { getNotesExcerpt } from './search'

interface DetailField {
  key: string
  label: string
  group?: string
  value: string
  rawValue?: string
  copyValue?: string
  openValue?: string
  monospace?: boolean
}

const props = withDefaults(defineProps<{
  modelValue: boolean
  item: ConfigItem | null
  lastUsedAt?: number
  readonly?: boolean
  onPersistNotes?: (itemId: string, notes: string) => Promise<void>
  onApplyPatch?: (itemId: string, patch: Partial<ConfigItem>) => Promise<void>
}>(), {
  readonly: false,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'edit', item: ConfigItem): void
  (e: 'createDerived', prefill: Record<string, unknown>): void
}>()

const { t, locale } = useI18n()
const devWorkspaceStore = useDevWorkspaceStore()
const syncStore = useSyncStore()
const plainVisible = ref(false)
const visibleFieldKeys = ref(new Set<string>())
const showCopyMenu = ref(false)
const copyMenuRef = ref<HTMLElement | null>(null)

const environmentLabels = computed<Record<string, string>>(() => ({
  production: t('devWorkspace.configCard.environments.production'),
  staging: t('devWorkspace.configCard.environments.staging'),
  testing: t('devWorkspace.configCard.environments.testing'),
  development: t('devWorkspace.configCard.environments.development'),
  other: t('devWorkspace.configCard.environments.other'),
}))

const statusLabels = computed<Record<string, string>>(() => ({
  active: t('devWorkspace.configCard.statuses.active'),
  expiring: t('devWorkspace.configCard.statuses.expiring'),
  expired: t('devWorkspace.configCard.statuses.expired'),
  'rotation-due': t('devWorkspace.configCard.statuses.rotationDue'),
  disabled: t('devWorkspace.configCard.statuses.disabled'),
}))

const typeLabel = computed(() => props.item ? getConfigTemplate(props.item.templateId)?.name || getConfigTypeLabel(props.item.type) : '')
const environmentLabel = computed(() => props.item ? environmentLabels.value[props.item.environment] || props.item.environment : '')
const statusLabel = computed(() => props.item ? statusLabels.value[props.item.status] || props.item.status : '')
const managementEntries = computed(() => {
  if (!props.item) return []
  return [
    { key: 'environment', label: t('devWorkspace.configDetail.environment'), value: environmentLabel.value },
    { key: 'status', label: t('devWorkspace.configDetail.status'), value: statusLabel.value },
    { key: 'expiresAt', label: t('devWorkspace.configDetail.expiresAt'), value: props.item.expiresAt ? formatDate(props.item.expiresAt) : t('devWorkspace.configCard.details.notSet') },
    { key: 'rotationIntervalDays', label: t('devWorkspace.configDetail.rotationInterval'), value: props.item.rotationIntervalDays ? t('devWorkspace.configDetail.days', { count: props.item.rotationIntervalDays }) : t('devWorkspace.configCard.details.notSet') },
    { key: 'lastRotatedAt', label: t('devWorkspace.configDetail.lastRotatedAt'), value: props.item.lastRotatedAt ? formatDate(props.item.lastRotatedAt) : t('devWorkspace.configCard.details.notSet') },
    { key: 'nextRotationAt', label: t('devWorkspace.configDetail.nextRotationAt'), value: props.item.nextRotationAt ? formatDate(props.item.nextRotationAt) : t('devWorkspace.configCard.details.notSet') },
  ]
})

const notesValue = computed(() => props.item?.notes || '')
const notesExcerpt = computed(() => getNotesExcerpt(props.item?.notes, 140))
const isNotesDrawerOpen = ref(false)

async function persistNotes(value: string) {
  if (!props.item) return
  if (props.onPersistNotes) {
    await props.onPersistNotes(props.item.id, value)
    return
  }
  await devWorkspaceStore.updateConfigNotes(props.item.id, value)
  syncStore.markWorkspaceActivity()
}

/** 详情页的 AI 动作不够用时，带着这条配置到全局助手继续追问，并收起详情避免两层抽屉叠在一起 */
function continueInAssistant() {
  if (!props.item) return
  window.dispatchEvent(new CustomEvent('nokuo-open-ai-assistant', {
    detail: { itemIds: [props.item.id], openDrawer: true },
  }))
  emit('update:modelValue', false)
}

async function appendAiContentToNotes(aiContent: string) {
  const existing = notesValue.value.trim()
  const nextNotes = existing ? `${existing}\n\n---\n\n${aiContent}` : aiContent
  await persistNotes(nextNotes)
  notificationService.success(t('devWorkspace.detailAi.savedToNotesToast'))
}

async function applyAiItemPatch(patch: Partial<ConfigItem>) {
  if (!props.item) return
  if (props.onApplyPatch) {
    await props.onApplyPatch(props.item.id, patch)
  } else if (devWorkspaceStore.currentWorkspaceScope === 'personal') {
    await devWorkspaceStore.updateItemInCurrentContext(props.item.id, patch)
  } else if (devWorkspaceStore.currentProjectId) {
    await devWorkspaceStore.updateProjectItem(devWorkspaceStore.currentProjectId, props.item.id, patch)
  }
  notificationService.success(t('devWorkspace.detailAi.appliedPatchToast'))
}

const lifecycleEvents = computed(() => props.item?.lifecycleEvents || [])
const lastUsedAt = computed(() => props.lastUsedAt || props.item?.lastAccessedAt)
const firstOpenField = computed(() => displayFields.value.find((field) => !!field.openValue))
const missingRecommendedFields = computed(() => {
  if (!props.item) return []
  const template = getConfigTemplate(props.item.templateId)
  if (template?.formType !== 'platform') return []
  const platformType = String(readItemValue(props.item, 'platformType') || template.defaultValues?.platformType || '')
  const provider = getProviderOption(platformType, String(readItemValue(props.item, 'provider') || ''))
  const metadata = (readItemValue(props.item, 'metadata') || {}) as Record<string, unknown>
  return getMissingRecommendedProviderFields(provider, metadata)
})

const displayFields = computed<DetailField[]>(() => {
  if (!props.item) return []
  const template = getConfigTemplate(props.item.templateId)
  const fields: DetailField[] = []
  const noteFields: DetailField[] = []

  if (template) {
    const platformType = String(readItemValue(props.item, 'platformType') || template.defaultValues?.platformType || '')
    const providerValue = String(readItemValue(props.item, 'provider') || '')
    const provider = template.formType === 'platform' ? getProviderOption(platformType, providerValue) : undefined
    for (const field of template.fields) {
      if (field.key === 'name') continue
      const value = readItemValue(props.item, field.key)
      const displayField = toDetailField(field.key, field.label, value, isSensitiveTemplateField(field), field.type === 'url' || field.type === 'textarea')
      if (!displayField) continue
      if (field.key === 'provider' && provider) displayField.value = provider.label
      else if (field.options && !isSensitiveTemplateField(field)) displayField.value = field.options.find((option) => String(option.value) === String(value))?.label || displayField.value
      if (field.key === 'note') noteFields.push(displayField)
      else fields.push(displayField)
    }

    if (template.formType === 'platform') {
      const metadata = (readItemValue(props.item, 'metadata') || {}) as Record<string, unknown>
      for (const field of provider?.fields || []) {
        const value = metadata[field.key] ?? field.defaultValue
        const displayField = toDetailField(`metadata.${field.key}`, field.label, value, isSensitiveTemplateField(field), field.type === 'textarea')
        if (displayField && field.options && !isSensitiveTemplateField(field)) displayField.value = field.options.find((option) => String(option.value) === String(value))?.label || displayField.value
        if (displayField) displayField.group = field.group
        if (displayField) fields.push(displayField)
      }
      const knownMetadata = new Set((provider?.fields || []).map((field) => field.key))
      for (const [key, value] of Object.entries(metadata)) {
        if (knownMetadata.has(key)) continue
        const displayField = toDetailField(`metadata.${key}`, key, value, true, true)
        if (displayField) fields.push(displayField)
      }
    }

    const declared = new Set([...template.fields.map((field) => field.key), 'metadata', 'platformType', 'accessType', 'websiteType'])
    for (const [key, value] of Object.entries(props.item.fields)) {
      if (declared.has(key)) continue
      const displayField = toDetailField(key, key, value, true, true)
      if (displayField) fields.push(displayField)
    }
  } else {
    for (const [key, value] of Object.entries(props.item.fields)) {
      const displayField = toDetailField(key, key, value, /password|secret|token|key/i.test(key), true)
      if (displayField) fields.push(displayField)
    }
  }

  return [...fields, ...noteFields]
})

const displayFieldGroups = computed(() => {
  const groups: Array<{ name: string; fields: DetailField[] }> = []
  for (const field of displayFields.value) {
    const name = field.group || t('devWorkspace.configDetail.fields')
    let group = groups.find((entry) => entry.name === name)
    if (!group) {
      group = { name, fields: [] }
      groups.push(group)
    }
    group.fields.push(field)
  }
  return groups
})

const copyFormats = computed(() => props.item ? getExportFormats(props.item) : [])

watch(() => props.item?.id, () => {
  plainVisible.value = false
  visibleFieldKeys.value = new Set()
  showCopyMenu.value = false
})

watch(() => props.modelValue, (visible) => {
  if (!visible) {
    plainVisible.value = false
    visibleFieldKeys.value = new Set()
  }
})

function handleClickOutside(event: MouseEvent) {
  if (copyMenuRef.value && !copyMenuRef.value.contains(event.target as Node)) {
    showCopyMenu.value = false
  }
}

watch(showCopyMenu, (visible) => {
  if (visible) {
    document.addEventListener('click', handleClickOutside)
  } else {
    document.removeEventListener('click', handleClickOutside)
  }
})

function togglePlainText() {
  plainVisible.value = !plainVisible.value
  visibleFieldKeys.value = new Set()
}

function isFieldVisible(field: DetailField) {
  return plainVisible.value || visibleFieldKeys.value.has(field.key)
}

function toggleFieldVisibility(field: DetailField) {
  if (plainVisible.value) {
    plainVisible.value = false
    visibleFieldKeys.value = new Set(displayFields.value.filter((entry) => entry.rawValue && entry.key !== field.key).map((entry) => entry.key))
    return
  }
  const next = new Set(visibleFieldKeys.value)
  if (next.has(field.key)) next.delete(field.key)
  else next.add(field.key)
  visibleFieldKeys.value = next
}

async function openPrimaryLink() {
  const field = firstOpenField.value
  if (!field?.openValue) return
  await openLink(field.openValue)
}

function toDetailField(key: string, label: string, value: unknown, secret = false, monospace = false): DetailField | null {
  if (value === undefined || value === null || value === '') return null
  const raw = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)
  return {
    key,
    label,
    value: secret ? maskValue(raw) : raw,
    rawValue: secret ? raw : undefined,
    copyValue: raw,
    openValue: !secret && /^https?:\/\//i.test(raw) ? raw : undefined,
    monospace: monospace || secret,
  }
}

function displayFieldValue(field: DetailField) {
  if (isFieldVisible(field) && field.rawValue) return field.rawValue
  return field.value
}

function maskValue(_value: string) {
  // 始终全掩码，不暴露任何字符，避免从详情页表面泄漏密钥片段
  return '••••••••'
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat(String(locale.value), {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp))
}

const eventTypeLabels = computed<Record<string, string>>(() => ({
  created: t('devWorkspace.configDetail.eventCreated'),
  rotated: t('devWorkspace.configDetail.eventRotated'),
  enabled: t('devWorkspace.configDetail.eventEnabled'),
  disabled: t('devWorkspace.configDetail.eventDisabled'),
}))

function eventTypeLabel(type: string) {
  return eventTypeLabels.value[type] || type
}

async function copyField(field: DetailField) {
  if (!field.copyValue) return
  try {
    await clipboardService.writeText(field.copyValue)
    notificationService.success(t('devWorkspace.configCard.notifications.copied', { label: field.label }))
  } catch (error) {
    notificationService.error(t('devWorkspace.configCard.notifications.copyFailedWithLabel', { label: field.label }))
  }
}

async function copyAsFormat(formatId: string) {
  const format = copyFormats.value.find((item) => item.id === formatId)
  if (!format || format.disabledReason) return

  try {
    await clipboardService.writeText(format.value)
    notificationService.success(t('devWorkspace.configCard.notifications.copiedAs', { format: format.label }))
  } catch (error) {
    notificationService.error(t('devWorkspace.configCard.notifications.copyFailed'))
  } finally {
    showCopyMenu.value = false
  }
}

async function openLink(url: string) {
  const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`
  const confirmed = await confirmDialogService.confirm({
    title: t('devWorkspace.configCard.dialogs.openLinkTitle'),
    message: t('devWorkspace.configCard.dialogs.openLinkMessage', { url: normalizedUrl }),
    confirmLabel: t('devWorkspace.configCard.actions.open'),
    cancelLabel: t('common.cancel'),
  })
  if (confirmed) await host.window.openUrl(normalizedUrl)
}

function close() {
  document.removeEventListener('click', handleClickOutside)
  isNotesDrawerOpen.value = false
  emit('update:modelValue', false)
}

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>

<style scoped lang="scss">
.status-hint { margin: 0 0 8px; color: var(--app-text-muted); font-size: var(--app-font-xs); }
.config-detail-layer {
  position: fixed;
  inset: 0;
  z-index: 1950;
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--app-overlay) 56%, transparent);
}

.config-detail-drawer {
  --app-accent: var(--workspace-accent-ink);
  --app-accent-soft: var(--workspace-accent-soft);
  --app-text-muted: var(--workspace-muted);
  --app-text-primary: var(--workspace-ink);
  width: min(520px, calc(100vw - 48px));
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--app-border);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-modal);
  color: var(--app-text-primary);
}

/* ===== Header ===== */
.drawer-header {
  background: var(--workspace-bg);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: var(--app-space-4) var(--app-space-4) 14px;
  border-bottom: 1px solid var(--app-border-soft);
}

.drawer-header-main {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.drawer-kicker {
  color: var(--workspace-accent-ink);
  font-size: var(--app-font-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.drawer-header-main h2 {
  margin: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-xl);
  font-weight: 700;
  line-height: 1.25;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.drawer-meta-line {
  display: flex;
  align-items: center;
  gap: var(--app-space-15);
}

.drawer-icon-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.drawer-icon-btn:hover {
  background: color-mix(in srgb, var(--app-surface-subtle) 80%, transparent);
  color: var(--app-text-primary);
  border-color: var(--app-border);
}

/* ===== Badges ===== */
.environment-badge,
.status-badge {
  display: inline-flex;
  align-items: center;
  min-height: 20px;
  padding: 0 var(--app-space-15);
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: var(--app-font-2xs);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.status-badge.is-expired,
.status-badge.is-rotation-due,
.status-badge.is-disabled {
  color: var(--app-danger);
  background: color-mix(in srgb, var(--app-danger-soft) 64%, var(--app-surface));
  border-color: color-mix(in srgb, var(--app-danger) 24%, transparent);
}

/* ===== Body ===== */
.drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--app-space-4) var(--app-space-4) var(--app-space-5);
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
}

.detail-section {
  display: grid;
  gap: var(--app-space-2);
}

.section-title {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.section-title-text {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 650;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

/* ===== Field grid ===== */
.field-grid {
  min-width: 0;
  border-block: 1px solid var(--workspace-line);
}

.field-card {
  display: grid;
  grid-template-columns: minmax(0, 28%) minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-15) var(--app-space-2);
  transition: background-color var(--app-motion-fast);
}

.field-card + .field-card {
  border-top: 1px solid var(--workspace-line);
}

.field-card:hover, .field-card:focus-within {
  background: var(--workspace-accent-soft);
}

.field-card-head {
  display: contents;
}

.field-card-label {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  font-weight: 500;
  overflow-wrap: anywhere;
  min-width: 0;
}

.field-card-actions {
  grid-area: 1 / 3;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
  margin-right: -2px;
}

.ghost-icon-btn {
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
  transition: background-color 0.15s, color 0.15s;
}

.ghost-icon-btn:hover {
  background: color-mix(in srgb, var(--app-accent-soft) 80%, var(--app-surface));
  color: var(--app-accent);
}

.field-card-value {
  grid-area: 1 / 2;
  text-align: right;
  min-width: 0;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.field-card-value.monospace {
  font-family: var(--app-font-mono);
  font-size: var(--app-font-sm);
  font-weight: 500;
}

.value-button {
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
}

.value-button:hover {
  color: var(--app-accent);
  text-decoration: underline;
  text-decoration-style: dotted;
  text-underline-offset: 2px;
}

/* ===== Tags ===== */
.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-15);
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0 var(--app-space-2);
  border-radius: var(--app-radius-sm);
  background: color-mix(in srgb, var(--app-accent-soft) 80%, var(--app-surface));
  color: var(--app-text-secondary);
  font-size: var(--app-font-xs);
  font-weight: 500;
}

/* ===== Activity metrics ===== */
.activity-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: var(--app-space-2);
}

.metric {
  display: grid;
  gap: 3px;
  padding: var(--app-space-2) var(--app-space-3);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface-subtle) 40%, var(--app-surface));
}

.metric-label {
  color: var(--app-text-muted);
  font-size: var(--app-font-2xs);
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.metric-value {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

/* ===== Notes ===== */
.notes-summary {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  line-height: 1.55;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}

.notes-summary.is-empty {
  color: var(--app-text-muted);
}

.notes-open-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-15);
  align-self: start;
  min-height: 30px;
  padding: 0 var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background-color 0.15s;
}

.notes-open-btn:hover {
  border-color: color-mix(in srgb, var(--app-accent) 24%, var(--app-border-soft));
  color: var(--app-accent);
  background: color-mix(in srgb, var(--app-accent-soft) 60%, var(--app-surface));
}

/* ===== Timeline ===== */
.timeline {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--app-space-2);
}

.timeline-item {
  position: relative;
  padding-left: 20px;
  display: grid;
}

.timeline-item::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 18px;
  bottom: calc(var(--app-space-2) * -1);
  width: 1px;
  background: var(--app-border-soft);
}

.timeline-item:last-child::before {
  display: none;
}

.timeline-dot {
  position: absolute;
  left: 0;
  top: 6px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--app-surface);
  border: 2px solid color-mix(in srgb, var(--app-accent) 70%, var(--app-text-muted));
}

.timeline-body {
  display: grid;
  gap: 3px;
}

.timeline-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}

.timeline-type {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  font-weight: 600;
}

.timeline-row time {
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 500;
}

.timeline-body p {
  margin: 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-xs);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

/* ===== Footer ===== */
.drawer-footer {
  --app-accent: var(--workspace-action);
  --app-accent-strong: var(--workspace-action-hover);
  --app-text-inverse: #fff;
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: 12px var(--app-space-4) var(--app-space-4);
  border-top: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-surface) 96%, var(--app-surface-muted));
}

.footer-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-15);
  flex: 1 1 auto;
  min-height: 34px;
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-md);
  background: var(--app-accent);
  color: var(--app-text-inverse, #fff);
  font-size: var(--app-font-sm);
  font-weight: 650;
  cursor: pointer;
  transition: background-color 0.15s, transform 0.1s;
}

.footer-primary:hover {
  background: var(--app-accent-strong);
}

.footer-primary:active {
  transform: scale(0.98);
}

.footer-secondary {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-15);
  flex: 0 0 auto;
}

.footer-divider {
  width: 1px;
  height: 18px;
  background: var(--app-border-soft);
}

.footer-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 34px;
  min-height: 34px;
  padding: 0 var(--app-space-2);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-text-secondary);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.footer-ghost:hover {
  background: color-mix(in srgb, var(--app-surface-subtle) 80%, transparent);
  color: var(--app-text-primary);
  border-color: var(--app-border);
}

.footer-ghost.has-chevron {
  padding-right: 8px;
}

.copy-chevron {
  transition: transform 0.15s;
}

.copy-chevron.is-open {
  transform: rotate(180deg);
}

/* 复制菜单：向上弹出，避免被 footer 边界遮挡 */
.copy-menu {
  position: relative;
}

.copy-dropdown {
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  z-index: 20;
  min-width: 180px;
  padding: var(--app-space-1);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-elevated);
  box-shadow: var(--app-shadow-popover);
}

.copy-dropdown-item {
  display: block;
  width: 100%;
  padding: var(--app-space-2) var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
  text-align: left;
  cursor: pointer;
  transition: background-color 0.12s, color 0.12s;
}

.copy-dropdown-item:hover:not(.is-disabled) {
  background: color-mix(in srgb, var(--app-accent-soft) 60%, var(--app-surface));
  color: var(--app-accent);
}

.copy-dropdown-item.is-disabled {
  color: var(--app-text-placeholder);
  cursor: not-allowed;
}

/* ===== Responsive ===== */
@media (max-width: 680px) {
  .config-detail-drawer {
    width: 100vw;
  }

  .drawer-footer {
    flex-wrap: wrap;
    gap: var(--app-space-2);
  }

  .footer-primary {
    flex: 1 1 100%;
  }
}
</style>
