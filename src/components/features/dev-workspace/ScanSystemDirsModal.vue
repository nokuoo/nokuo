<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('devWorkspace.scanDirs.title')"
    :description="t('devWorkspace.scanDirs.description')"
    :width="'min(760px, calc(100vw - 32px))'"
    :close-on-outside="!isBusy"
    @update:model-value="handleVisibleChange"
  >
    <div class="scan-modal">
      <!-- 未扫描 -->
      <template v-if="phase === 'idle'">
        <AppAlert
          v-if="canImport === false"
          type="warning"
          :title="t('devWorkspace.scanDirs.noTargetTitle')"
        >
          {{ t('devWorkspace.scanDirs.noTargetHint') }}
        </AppAlert>
        <div class="scan-intro">
          <div class="scan-intro-icon">
            <FolderSearch :size="22" />
          </div>
          <div class="scan-intro-copy">
            <strong>{{ t('devWorkspace.scanDirs.idleTitle') }}</strong>
            <p>{{ t('devWorkspace.scanDirs.idleHint') }}</p>
          </div>
        </div>
        <ul class="scan-dir-list">
          <li v-for="dir in SCAN_DIR_HINTS" :key="dir.path">
            <code>{{ dir.path }}</code>
            <span>{{ t(dir.hintKey) }}</span>
          </li>
        </ul>
        <AppAlert type="info" :title="t('devWorkspace.scanDirs.privacyTitle')">
          {{ t('devWorkspace.scanDirs.privacyHint') }}
        </AppAlert>
      </template>

      <!-- 扫描中 -->
      <div v-else-if="phase === 'scanning'" class="scan-loading">
        <Loader2 :size="20" class="scan-spinner" />
        <span>{{ t('devWorkspace.scanDirs.scanning') }}</span>
      </div>

      <!-- 扫描结果 -->
      <template v-else>
        <div v-if="files.length === 0" class="scan-empty">
          <AppEmptyState :description="t('devWorkspace.scanDirs.emptyHint')">
            <template #default>
              <strong class="scan-empty-title">{{ t('devWorkspace.scanDirs.emptyTitle') }}</strong>
              <p v-if="scannedGroups.length > 0" class="scan-empty-dirs">
                {{ t('devWorkspace.scanDirs.scannedDirs', { dirs: scannedGroups.join('、') }) }}
              </p>
              <AppButton variant="secondary" @click="runScan">
                <RefreshCw :size="14" />
                {{ t('devWorkspace.scanDirs.rescan') }}
              </AppButton>
            </template>
          </AppEmptyState>
        </div>

        <template v-else>
          <div class="scan-toolbar">
            <div class="scan-toolbar-summary">
              {{ t('devWorkspace.scanDirs.foundSummary', { count: files.length }) }}
            </div>
            <div class="scan-toolbar-actions">
              <button
                type="button"
                class="scan-link scan-link--ai"
                @click="canUseAi ? openScanAiConfirm() : openAiSettings()"
              >
                <Sparkles :size="12" />
                {{ canUseAi ? t('devWorkspace.scanDirs.aiClassifyAction') : `${t('devWorkspace.scanDirs.aiClassifyAction')} (${t('aiAssistant.unconfiguredTag')})` }}
              </button>
              <button type="button" class="scan-link" @click="toggleAll">
                {{ allSelected ? t('devWorkspace.scanDirs.clearAll') : t('devWorkspace.scanDirs.selectAll') }}
              </button>
              <button type="button" class="scan-link" @click="runScan">
                <RefreshCw :size="12" />
                {{ t('devWorkspace.scanDirs.rescan') }}
              </button>
            </div>
          </div>

          <div class="scan-groups">
            <section v-for="group in groupedFiles" :key="group.key" class="scan-group">
              <header class="scan-group-header">
                <Folder :size="13" />
                <span>{{ group.label }}</span>
                <small>{{ t('devWorkspace.scanDirs.groupCount', { count: group.files.length }) }}</small>
              </header>
              <ul class="scan-file-list">
                <li
                  v-for="file in group.files"
                  :key="file.path"
                  class="scan-file"
                  :class="{ selected: selected.has(file.path), failed: resultFor(file.path)?.status === 'skipped' }"
                >
                  <label class="scan-file-main">
                    <input
                      type="checkbox"
                      :checked="selected.has(file.path)"
                      @change="toggleFile(file.path)"
                    >
                    <span class="scan-file-copy">
                      <span class="scan-file-name">
                        {{ scanAiSuggestions.get(file.path)?.suggestedName || file.name }}
                        <span class="scan-hint-badge">{{ hintLabel(file.hintType) }}</span>
                        <span v-if="scanAiSuggestions.get(file.path)?.environment" class="scan-hint-badge scan-hint-badge--ai">
                          {{ scanAiSuggestions.get(file.path)?.environment }}
                        </span>
                      </span>
                      <span class="scan-file-path" :title="file.path">{{ compactPath(file.path) }}</span>
                      <span v-if="sshEntryFor(file)" class="scan-file-host">
                        <Server :size="11" />
                        {{ sshEntryFor(file)!.hostName }}{{ sshEntryFor(file)!.user ? ` · ${sshEntryFor(file)!.user}` : '' }}
                      </span>
                      <span v-else-if="file.hintType === 'ssh-key'" class="scan-file-unmatched">
                        {{ t('devWorkspace.scanDirs.unmatchedHost') }}
                      </span>
                    </span>
                  </label>
                  <span v-if="resultFor(file.path)" class="scan-file-result" :class="resultFor(file.path)!.status">
                    {{ resultFor(file.path)!.message }}
                  </span>
                </li>
              </ul>
            </section>
          </div>

          <AppAlert v-if="errors.length > 0" type="warning" :title="t('devWorkspace.scanDirs.partialErrors')">
            <span v-for="error in errors" :key="error" class="scan-error-line">{{ error }}</span>
          </AppAlert>
        </template>
      </template>
    </div>

    <template #footer>
      <div class="scan-footer">
        <span class="scan-footer-hint">{{ footerHint }}</span>
        <div class="scan-footer-actions">
          <AppButton variant="secondary" :disabled="isBusy" @click="handleVisibleChange(false)">
            {{ phase === 'imported' ? t('devWorkspace.scanDirs.done') : t('devWorkspace.scanDirs.cancel') }}
          </AppButton>
          <AppButton
            v-if="phase === 'results' || phase === 'imported'"
            variant="primary"
            :disabled="selected.size === 0"
            @click="runImport"
          >
            <Download :size="14" />
            {{ t('devWorkspace.scanDirs.importSelected', { count: selected.size }) }}
          </AppButton>
          <AppButton v-else-if="phase === 'importing'" variant="primary" disabled>
            <Loader2 :size="14" class="scan-spinner" />
            {{ t('devWorkspace.scanDirs.importing') }}
          </AppButton>
          <AppButton v-else-if="phase === 'idle'" variant="primary" :disabled="!canStart" @click="runScan">
            <Search :size="14" />
            {{ t('devWorkspace.scanDirs.startScan') }}
          </AppButton>
        </div>
      </div>
    </template>
    <AiActionConfirmDialog
      v-model="scanAiConfirmOpen"
      :raw-payload="scanAiPayload"
      :title="t('devWorkspace.scanDirs.aiConfirmTitle')"
      :busy="scanAiBusy"
      :error="scanAiError"
      @confirm="runScanAiClassify"
    />
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, Folder, FolderSearch, Loader2, RefreshCw, Search, Server, Sparkles } from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { notificationService } from '@/services/notification-service'
import {
  buildSanitizedScanMetadata,
  classifySanitizedBatchWithAi,
  type AiImportSuggestion,
} from '@/components/features/import/ai-review-classifier'
import { host } from '@/platform/host'
import type { FoundCredentialFile, SshConfigEntry } from '@/platform/host/types'
import { parseStructuredConfigText } from '@/components/features/import/adapters/structured-config-file'
import { matchSshEntry } from './sshConfigMatch'
import { buildConfigPayload, createDefaultConfig, type ConfigDraftPayload } from './normalization'

const props = defineProps<{
  modelValue: boolean
  /** 当前是否有可写入的目标空间（项目或个人空间） */
  canImport?: boolean
  /** 由父组件提供保存逻辑，返回保存后的条目表示成功，返回 null 表示跳过 */
  addItem: (draft: ConfigDraftPayload) => Promise<unknown>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'imported', payload: { created: number; skipped: number }): void
}>()

const { t } = useI18n()

const SCAN_DIR_HINTS = [
  { path: '~/.ssh', hintKey: 'devWorkspace.scanDirs.dirHints.ssh' },
  { path: '~/.aws', hintKey: 'devWorkspace.scanDirs.dirHints.aws' },
  { path: '~/.kube', hintKey: 'devWorkspace.scanDirs.dirHints.kube' },
  { path: '~/.config', hintKey: 'devWorkspace.scanDirs.dirHints.config' },
  { path: '~/.docker', hintKey: 'devWorkspace.scanDirs.dirHints.docker' },
  { path: '~/', hintKey: 'devWorkspace.scanDirs.dirHints.home' },
]

type Phase = 'idle' | 'scanning' | 'results' | 'importing' | 'imported'

interface FileResult {
  status: 'created' | 'skipped' | 'failed'
  message: string
}

const hasNativeHost = host.runtime.hasNativeHost
const canStart = computed(() => hasNativeHost && (props.canImport ?? true))
const phase = ref<Phase>('idle')
const files = ref<FoundCredentialFile[]>([])
const scannedGroups = ref<string[]>([])
const errors = ref<string[]>([])
const selected = ref(new Set<string>())
const results = ref(new Map<string, FileResult>())
/** ~/.ssh/config 的主机块，用来给私钥补全 IP / 用户名 / 端口 */
const sshEntries = ref<SshConfigEntry[]>([])
const { canUseAi, openAiSettings, runAiOrConfirm } = useAiProviders()
const scanAiConfirmOpen = ref(false)
const scanAiBusy = ref(false)
const scanAiError = ref('')
const scanAiPayload = ref('')
const scanAiSuggestions = ref<Map<string, AiImportSuggestion>>(new Map())

const GROUP_LABELS: Record<string, string> = {
  '~/.ssh': 'SSH',
  '~/.aws': 'AWS',
  '~/.kube': 'Kubernetes',
  '~/.config': '.config',
  '~/.docker': 'Docker',
  '~/': 'Home',
}

const isBusy = computed(() => phase.value === 'scanning' || phase.value === 'importing')

const allSelected = computed(() => files.value.length > 0 && selected.value.size === files.value.length)

const groupedFiles = computed(() => {
  const order = ['~/.ssh', '~/.aws', '~/.kube', '~/.config', '~/.docker', '~/']
  return order
    .map((group) => ({
      key: group,
      label: GROUP_LABELS[group] || group,
      files: files.value.filter((file) => file.group === group),
    }))
    .filter((group) => group.files.length > 0)
})

const importedCount = computed(() => [...results.value.values()].filter((result) => result.status === 'created').length)

const footerHint = computed(() => {
  if (phase.value === 'idle') return hasNativeHost ? t('devWorkspace.scanDirs.footerIdle') : t('devWorkspace.scanDirs.desktopOnly')
  if (phase.value === 'scanning') return t('devWorkspace.scanDirs.scanning')
  if (phase.value === 'results') return t('devWorkspace.scanDirs.footerResults', { selected: selected.value.size, total: files.value.length })
  if (phase.value === 'importing') return t('devWorkspace.scanDirs.importing')
  return t('devWorkspace.scanDirs.footerImported', { count: importedCount.value })
})

function hintLabel(hintType: string) {
  const keys: Record<string, string> = {
    'ssh-key': 'devWorkspace.scanDirs.hintTypes.sshKey',
    'aws-credentials': 'devWorkspace.scanDirs.hintTypes.awsCredentials',
    'aws-config': 'devWorkspace.scanDirs.hintTypes.awsConfig',
    'kube-config': 'devWorkspace.scanDirs.hintTypes.kubeConfig',
    'env-file': 'devWorkspace.scanDirs.hintTypes.envFile',
    'service-account-json': 'devWorkspace.scanDirs.hintTypes.serviceAccount',
    'docker-config': 'devWorkspace.scanDirs.hintTypes.dockerConfig',
    'github-hosts': 'devWorkspace.scanDirs.hintTypes.githubHosts',
    unknown: 'devWorkspace.scanDirs.hintTypes.unknown',
  }
  return keys[hintType] ? t(keys[hintType]) : hintType
}

function compactPath(path: string) {
  return path.replace(/^\/Users\/[^/]+/, '~').replace(/^\/home\/[^/]+/, '~')
}

function resultFor(path: string) {
  return results.value.get(path)
}

function sshEntryFor(file: FoundCredentialFile) {
  if (file.hintType !== 'ssh-key') return undefined
  return matchSshEntry(file, sshEntries.value)
}

function toggleFile(path: string) {
  const next = new Set(selected.value)
  if (next.has(path)) next.delete(path)
  else next.add(path)
  selected.value = next
}

function toggleAll() {
  selected.value = allSelected.value ? new Set() : new Set(files.value.map((file) => file.path))
}

function handleVisibleChange(value: boolean) {
  if (!value && isBusy.value) return
  if (!value) {
    // 关闭时重置，避免下次打开看到上一轮结果
    phase.value = 'idle'
    files.value = []
    selected.value = new Set()
    results.value = new Map()
    errors.value = []
    scanAiSuggestions.value = new Map()
    scanAiError.value = ''
  }
  emit('update:modelValue', value)
}

function openScanAiConfirm() {
  scanAiError.value = ''
  scanAiPayload.value = buildSanitizedScanMetadata(files.value)
  runAiOrConfirm(scanAiPayload.value, () => { scanAiConfirmOpen.value = true }, runScanAiClassify)
}

async function runScanAiClassify(payload: AiConfirmPayload) {
  scanAiError.value = ''
  scanAiBusy.value = true
  try {
    const byIndex = await classifySanitizedBatchWithAi({
      rawMetadataJson: scanAiPayload.value,
      provider: payload.provider,
      apiKey: payload.apiKey,
      preparedRedaction: payload.redaction,
    })
    const next = new Map<string, AiImportSuggestion>()
    for (const [idx, suggestion] of byIndex.entries()) {
      const file = files.value[idx]
      if (file) next.set(file.path, suggestion)
    }
    scanAiSuggestions.value = next
    scanAiConfirmOpen.value = false
  } catch (err) {
    scanAiError.value = err instanceof Error ? err.message : String(err)
    if (!scanAiConfirmOpen.value) {
      notificationService.error(scanAiError.value)
    }
  } finally {
    scanAiBusy.value = false
  }
}

async function runScan() {
  if (!hasNativeHost) return
  phase.value = 'scanning'
  results.value = new Map()
  try {
    const [result, sshConfig] = await Promise.all([
      host.dialog.scanCommonDirs(),
      host.dialog.readSshConfig().catch(() => [] as SshConfigEntry[]),
    ])
    files.value = result.files
    scannedGroups.value = result.scannedGroups
    errors.value = result.errors
    sshEntries.value = sshConfig
    // 默认只勾选能直接导入的：类型明确，且私钥必须能匹配到主机。
    // 没匹配到主机的私钥缺 host/username，导入后还要手动补，默认不选。
    selected.value = new Set(
      result.files
        .filter((file) => file.hintType !== 'unknown')
        .filter((file) => file.hintType !== 'ssh-key' || Boolean(sshEntryFor(file)))
        .map((file) => file.path),
    )
    phase.value = 'results'
  } catch (error) {
    errors.value = [error instanceof Error ? error.message : String(error)]
    files.value = []
    phase.value = 'results'
  }
}

async function runImport() {
  if (selected.value.size === 0) return
  phase.value = 'importing'
  const nextResults = new Map<string, FileResult>()
  let created = 0
  let skipped = 0

  for (const path of selected.value) {
    const file = files.value.find((entry) => entry.path === path)
    if (!file) continue
    try {
      const read = await host.dialog.readCredentialFile(path)
      let validDrafts: Array<{ draft: ConfigDraftPayload | null }> = []
      try {
        validDrafts = parseStructuredConfigText(read.name, read.content)
      } catch {
        validDrafts = []
      }
      // 结构化识别失败时退回「配置文件内容」模板，原样保留文件内容
      if (validDrafts.filter((draft) => draft.draft).length === 0) {
        const fallback = buildRawFilePayload(file, read.content)
        if (!fallback) {
          nextResults.set(path, { status: 'skipped', message: t('devWorkspace.scanDirs.resultSkipped') })
          skipped += 1
          continue
        }
        validDrafts = [{ draft: fallback }]
      }
      const sshEntry = sshEntryFor(file)
      const aiSuggestion = scanAiSuggestions.value.get(file.path)
      let fileCreated = 0
      for (const [index, draft] of validDrafts.entries()) {
        const payload = { ...draft.draft! }
        // 用 AI 建议名或文件上下文命名，避免所有扫描结果都叫「访问凭证」
        const baseName = aiSuggestion?.suggestedName || (sshEntry ? `SSH · ${sshEntry.alias}` : scannedItemName(file))
        payload.name = validDrafts.length === 1 ? baseName : `${baseName} · ${index + 1}`
        if (aiSuggestion?.environment) {
          payload.environment = aiSuggestion.environment
        }
        if (aiSuggestion?.tags?.length) {
          payload.tags = Array.from(new Set([...(payload.tags || []), ...aiSuggestion.tags]))
        }
        if (sshEntry && payload.type === 'server') {
          payload.fields = withSshHost(payload.fields, sshEntry)
        }
        const item = await emitAddDraft(payload)
        if (item) {
          fileCreated += 1
          created += 1
        } else {
          skipped += 1
        }
      }
      nextResults.set(path, fileCreated > 0
        ? { status: 'created', message: t('devWorkspace.scanDirs.resultCreated', { count: fileCreated }) }
        : { status: 'skipped', message: t('devWorkspace.scanDirs.resultSkipped') })
    } catch (error) {
      skipped += 1
      nextResults.set(path, {
        status: 'failed',
        message: error instanceof Error ? error.message : t('devWorkspace.scanDirs.resultFailed'),
      })
    }
  }

  results.value = nextResults
  // 成功导入的文件取消勾选，避免重复导入
  const remaining = new Set(selected.value)
  for (const [path, result] of nextResults) {
    if (result.status === 'created') remaining.delete(path)
  }
  selected.value = remaining
  phase.value = 'imported'
  emit('imported', { created, skipped })
}

/** 用「目录标签 · 文件名」作为导入条目的名称 */
function scannedItemName(file: FoundCredentialFile) {
  const groupLabel = GROUP_LABELS[file.group] || file.group
  return `${groupLabel} · ${file.name}`
}

/** 把 ~/.ssh/config 里的连接信息写入服务器条目字段 */
function withSshHost(fields: ConfigDraftPayload['fields'], entry: SshConfigEntry) {
  return {
    ...fields,
    serverType: 'ssh',
    host: entry.hostName,
    port: entry.port ?? fields.port ?? 22,
    username: entry.user || fields.username || '',
    authType: fields.privateKey ? 'key' : fields.authType,
  }
}

/** 结构化识别失败时的兜底：原样保存为「配置文件内容」条目 */
function buildRawFilePayload(file: FoundCredentialFile, content: string): ConfigDraftPayload | null {
  const draft = {
    ...createDefaultConfig('devaccess'),
    templateId: 'environment-config',
    categoryId: 'delivery',
    name: scannedItemName(file),
    content,
  }
  return buildConfigPayload(draft) ?? null
}

async function emitAddDraft(draft: ConfigDraftPayload) {
  try {
    return await props.addItem(draft)
  } catch {
    return null
  }
}
</script>

<style scoped>
.scan-modal {
  display: grid;
  gap: var(--app-space-4);
  min-height: 180px;
}

.scan-intro {
  display: flex;
  gap: var(--app-space-3);
  align-items: flex-start;
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface-hover);
}

.scan-intro-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-accent) 14%, transparent);
  color: var(--app-accent);
}

.scan-intro-copy strong {
  display: block;
  font-size: var(--app-font-sm);
  color: var(--app-text-primary);
}

.scan-intro-copy p {
  margin: 4px 0 0;
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
  line-height: 1.5;
}

.scan-dir-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.scan-dir-list li {
  display: flex;
  align-items: baseline;
  gap: var(--app-space-2);
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
}

.scan-dir-list code {
  flex: 0 0 auto;
  padding: 2px 6px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
  font-size: 11px;
}

.scan-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-2);
  padding: var(--app-space-6) 0;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
}

.scan-spinner {
  animation: scan-spin 0.9s linear infinite;
}

@keyframes scan-spin {
  to { transform: rotate(360deg); }
}

.scan-empty {
  display: grid;
  justify-items: center;
  gap: var(--app-space-3);
}

.scan-empty-title {
  color: var(--app-text-primary);
  font-size: var(--app-font-sm);
}

.scan-empty-dirs {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.scan-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.scan-toolbar-summary {
  font-size: var(--app-font-xs);
  font-weight: 600;
  color: var(--app-text-secondary);
}

.scan-toolbar-actions {
  display: flex;
  gap: var(--app-space-3);
}

.scan-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: none;
  background: none;
  color: var(--app-accent);
  font-size: var(--app-font-xs);
  cursor: pointer;
}

.scan-link:hover {
  text-decoration: underline;
}

.scan-groups {
  display: grid;
  gap: var(--app-space-3);
  max-height: min(46vh, 420px);
  overflow-y: auto;
  padding-right: 4px;
}

.scan-group {
  display: grid;
  gap: 4px;
}

.scan-group-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 4px;
  color: var(--app-text-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.scan-group-header small {
  color: var(--app-text-muted);
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

.scan-file-list {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.scan-file {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 8px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  transition: border-color 0.15s, background-color 0.15s;
}

.scan-file.selected {
  border-color: color-mix(in srgb, var(--app-accent) 45%, var(--app-border));
  background: color-mix(in srgb, var(--app-accent) 7%, var(--app-surface));
}

.scan-file.failed {
  border-color: color-mix(in srgb, var(--app-danger) 35%, var(--app-border));
}

.scan-file-main {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
  cursor: pointer;
}

.scan-file-main input {
  flex: 0 0 auto;
  accent-color: var(--app-accent);
}

.scan-file-copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.scan-file-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--app-font-sm);
  color: var(--app-text-primary);
}

.scan-hint-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--app-surface-hover);
  color: var(--app-text-muted);
  font-size: 10px;
  font-weight: 600;
}

.scan-file-path {
  overflow: hidden;
  color: var(--app-text-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scan-file-host {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: color-mix(in srgb, var(--app-accent) 80%, var(--app-text-secondary));
  font-size: 11px;
}

.scan-file-unmatched {
  color: var(--app-text-muted);
  font-size: 11px;
}

.scan-file-result {
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 600;
}

.scan-file-result.created { color: var(--app-success, #2f9e63); }
.scan-file-result.skipped { color: var(--app-text-muted); }
.scan-file-result.failed { color: var(--app-danger); }

.scan-error-line {
  display: block;
  font-size: var(--app-font-xs);
}

.scan-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  width: 100%;
}

.scan-footer-hint {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.scan-footer-actions {
  display: flex;
  gap: var(--app-space-2);
}

.scan-link--ai {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--app-accent);
  font-weight: 600;
}

.scan-hint-badge--ai {
  border-color: color-mix(in srgb, var(--app-accent) 40%, transparent);
  color: var(--app-accent);
}
</style>
