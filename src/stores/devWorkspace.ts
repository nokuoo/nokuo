import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { host } from '@/platform/host'
import { useVaultStore } from './vault'
import { browserStorage } from '@/services/browser-storage'
import { cryptoService, type EncryptedData } from '@/utils/crypto'
import { t } from '@/i18n'
import { normalizeConfigItem } from '@/components/features/dev-workspace/devWorkspaceSchema'
import { createConfigSearchCache, getConfigSearchDocument } from '@/components/features/dev-workspace/search'
import {
  DEV_WORKSPACE_SCHEMA_VERSION,
  migrateDevWorkspaceData,
} from '@/components/features/dev-workspace/migrations'
import {
  DEV_WORKSPACE_PACKAGE_KIND,
  type DevWorkspacePackage,
} from '@/components/features/import/package'
import {
  setCustomConfigTemplates,
  type ConfigTemplateDefinition,
  type ConfigCategoryId,
} from '@/components/features/dev-workspace/templates'

export type ConfigType = 'database' | 'server' | 'apikey' | 'aiprovider' | 'website' | 'panel' | 'account' | 'platform' | 'devaccess'
export type ProjectModuleView = 'all' | ConfigType | ConfigCategoryId
export type ConfigEnvironment = 'production' | 'staging' | 'testing' | 'development' | 'other'
export type ConfigStatus = 'active' | 'expiring' | 'expired' | 'rotation-due' | 'disabled'
export type ConfigFieldValue = string | number | boolean | null | ConfigFieldValue[] | { [key: string]: ConfigFieldValue }
export type WorkspaceScope = 'personal' | 'project'
export type ProjectType = 'personal' | 'client' | 'learning' | 'internal' | 'opensource' | 'other'

// PlatformType 从 platformConfig.ts re-export，保持向后兼容的导入路径
export type { PlatformType } from '@/components/features/dev-workspace/platformConfig'

export interface WorkspaceContext {
  scope: WorkspaceScope
  workspaceId: string
  projectId: string | null
}

export interface ConfigLifecycleEvent {
  id: string
  type: 'created' | 'rotated' | 'enabled' | 'disabled'
  timestamp: number
  note?: string
}

export interface ConfigItem {
  id: string
  name: string
  type: ConfigType
  templateId: string
  categoryId: string
  environment: ConfigEnvironment
  status: ConfigStatus
  tags: string[]
  expiresAt?: number
  rotationIntervalDays?: number
  lastRotatedAt?: number
  nextRotationAt?: number
  lifecycleEvents?: ConfigLifecycleEvent[]
  /** 模板字段驱动的数据字典；所有业务字段（host/port/password/metadata 等）都存这里 */
  fields: Record<string, ConfigFieldValue>
  workspaceId: string
  projectId: string | null
  createdAt: number
  updatedAt: number
  lastAccessedAt?: number
  /** 条目专属说明，Tiptap JSON 字符串，随条目一起加密存储 */
  notes?: string
}

export interface ConfigUsageEntry {
  lastUsedAt: number
  useCount: number
}

export interface Project {
  id: string
  name: string
  affiliation: string
  projectType: ProjectType
  tags: string[]
  /** 项目级富文本说明，Tiptap JSON 字符串；列表摘要由此派生 */
  notes?: string
  archived: boolean
  createdAt: number
  updatedAt: number
}

export interface DevWorkspaceData {
  schemaVersion: number
  projects: Project[]
  personalItems: ConfigItem[]
  projectItems: Record<string, ConfigItem[]>
  customTemplates: ConfigTemplateDefinition[]
}

export interface ProjectSpace {
  projects: Array<Project & { items: ConfigItem[] }>
}

export interface MetaData {
  projects: Array<Pick<Project, 'id' | 'name' | 'affiliation' | 'projectType' | 'tags' | 'archived' | 'createdAt' | 'updatedAt'>>
  recentProjectIds: string[]
}

export type { DevWorkspacePackage }

const DEV_WORKSPACE_DIR = 'dev-workspace'
const META_FILE = 'meta.json'
const WORKSPACE_FILE = 'workspace.enc'
export const PERSONAL_WORKSPACE_ID = 'personal'
const LOCAL_USAGE_STORAGE_KEY_PREFIX = 'nokuo-dev-workspace-local-usage'
const MAX_LOCAL_USAGE_ENTRIES = 500

function requireNativeHost() {
  if (!host.runtime.hasNativeHost) throw new Error('native host unavailable')
  return {
    vaultReadText: (relativePath: string) => host.vault.readText(relativePath),
    vaultWriteText: (relativePath: string, content: string) => host.vault.writeText(relativePath, content),
    vaultExists: (relativePath: string) => host.vault.exists(relativePath),
    vaultMkdir: (relativePath: string) => host.vault.mkdir(relativePath),
  }
}

function generateId() {
  return crypto.randomUUID()
}

function now() {
  return Date.now()
}

function toText(value: unknown) {
  return String(value ?? '').trim()
}

function toTimestamp(value: unknown, fallback = now()) {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : fallback
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(value.map((item) => toText(item)).filter(Boolean)))
}

function projectWorkspaceId(projectId: string) {
  return `project:${projectId}`
}

function normalizeRecentProjectIds(raw: unknown) {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []

  for (const value of raw) {
    const id = toText(value)
    if (!id || seen.has(id)) continue
    seen.add(id)
    result.push(id)
  }

  return result
}

function normalizeLocalUsage(raw: unknown): Record<string, ConfigUsageEntry> {
  if (!raw || typeof raw !== 'object') return {}
  const result: Record<string, ConfigUsageEntry> = {}

  for (const [itemId, value] of Object.entries(raw as Record<string, Partial<ConfigUsageEntry>>)) {
    const id = toText(itemId)
    const lastUsedAt = Number(value?.lastUsedAt)
    const useCount = Number(value?.useCount)
    if (!id || !Number.isFinite(lastUsedAt) || lastUsedAt <= 0) continue
    result[id] = {
      lastUsedAt,
      useCount: Number.isFinite(useCount) && useCount > 0 ? Math.floor(useCount) : 1,
    }
  }

  return result
}

function normalizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Partial<Project>
  const id = toText(data.id) || generateId()
  const name = toText(data.name)
  if (!name) return null
  const projectTypeCandidates: ProjectType[] = ['personal', 'client', 'learning', 'internal', 'opensource', 'other']
  const rawType = toText(data.projectType) as ProjectType
  const projectType = projectTypeCandidates.includes(rawType)
    ? rawType
    : 'personal'
  const createdAt = toTimestamp(data.createdAt)

  return {
    id,
    name,
    affiliation: toText(data.affiliation),
    projectType,
    tags: normalizeStringArray(data.tags),
    ...(toText(data.notes) ? { notes: toText(data.notes) } : {}),
    archived: Boolean(data.archived),
    createdAt,
    updatedAt: toTimestamp(data.updatedAt, createdAt),
  }
}

function normalizeConfigForContext(raw: unknown, fallbackId: string, context: WorkspaceContext): ConfigItem | null {
  const item = normalizeConfigItem(raw, fallbackId)
  if (!item) return null

  return {
    ...item,
    workspaceId: toText((raw as any)?.workspaceId) || context.workspaceId,
    projectId: Object.prototype.hasOwnProperty.call(raw as any, 'projectId')
      ? ((raw as any).projectId ? toText((raw as any).projectId) : null)
      : context.projectId,
  } as ConfigItem
}

function createEmptyWorkspaceData(): DevWorkspaceData {
  return {
    schemaVersion: DEV_WORKSPACE_SCHEMA_VERSION,
    projects: [],
    personalItems: [],
    projectItems: {},
    customTemplates: [],
  }
}

function createMetaFromWorkspace(data: DevWorkspaceData, recentProjectIds: string[] = []): MetaData {
  const availableIds = new Set(data.projects.map((project) => project.id))

  return {
    projects: data.projects.map((project) => ({
      id: project.id,
      name: project.name,
      affiliation: project.affiliation,
      projectType: project.projectType,
      tags: project.tags,
      archived: project.archived,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })),
    recentProjectIds: recentProjectIds.filter((id) => availableIds.has(id)),
  }
}

function normalizeMetaData(raw: unknown): MetaData {
  const data = raw && typeof raw === 'object' ? raw as Partial<MetaData> : {}

  return {
    projects: Array.isArray(data.projects)
      ? data.projects.map(normalizeProject).filter((project): project is Project => !!project)
      : [],
    recentProjectIds: normalizeRecentProjectIds(data.recentProjectIds),
  }
}

function normalizeWorkspaceData(raw: unknown): DevWorkspaceData {
  const migrated = migrateDevWorkspaceData(raw)
  const data = migrated.data

  const projects = Array.isArray(data.projects)
    ? data.projects.map(normalizeProject).filter((project): project is Project => !!project)
    : []
  const projectItems: Record<string, ConfigItem[]> = {}

  for (const project of projects) {
    const sourceItems = Array.isArray(data.projectItems?.[project.id]) ? data.projectItems[project.id] : []
    projectItems[project.id] = sourceItems
      .map((item, index) => normalizeConfigForContext(item, `${project.id}-${index}`, {
        scope: 'project',
        workspaceId: projectWorkspaceId(project.id),
        projectId: project.id,
      }))
      .filter((item): item is ConfigItem => !!item)
  }

  const personalItems = Array.isArray(data.personalItems)
    ? data.personalItems
        .map((item, index) => normalizeConfigForContext(item, `personal-${index}`, {
          scope: 'personal',
          workspaceId: PERSONAL_WORKSPACE_ID,
          projectId: null,
        }))
        .filter((item): item is ConfigItem => !!item)
    : []

  return {
    schemaVersion: DEV_WORKSPACE_SCHEMA_VERSION,
    projects,
    personalItems,
    projectItems,
    customTemplates: Array.isArray(data.customTemplates)
      ? data.customTemplates.filter((template): template is ConfigTemplateDefinition => (
          !!template
          && typeof template === 'object'
          && typeof template.id === 'string'
          && template.id.startsWith('custom-')
          && typeof template.name === 'string'
          && Array.isArray(template.fields)
        )).map((template) => ({ ...template, source: 'custom' as const }))
      : [],
  }
}

function workspaceDataToProjectSpace(data: DevWorkspaceData): ProjectSpace {
  return {
    projects: data.projects.map((project) => ({
      ...project,
      // 复制数组会读取每个条目下标；配置被整体替换时，依赖 projectSpace 的视图也能及时刷新。
      items: [...(data.projectItems[project.id] || [])],
    })),
  }
}

export const useDevWorkspaceStore = defineStore('devWorkspace', () => {
  const vaultStore = useVaultStore()

  const meta = ref<MetaData | null>(null)
  const workspaceData = ref<DevWorkspaceData | null>(null)
  const isLoading = ref(false)
  const isMemoryPreview = ref(false)
  const currentWorkspaceScope = ref<WorkspaceScope>('project')
  const currentProjectId = ref<string | null>(null)
  const currentProjectModule = ref<ProjectModuleView>('all')
  const localUsage = ref<Record<string, ConfigUsageEntry>>({})
  let initPromise: Promise<void> | null = null

  const projects = computed(() => meta.value?.projects || [])
  const recentProjectIds = computed(() => meta.value?.recentProjectIds || [])
  const projectSpace = computed(() => workspaceData.value ? workspaceDataToProjectSpace(workspaceData.value) : null)
  const currentWorkspaceId = computed(() => (
    currentWorkspaceScope.value === 'personal'
      ? PERSONAL_WORKSPACE_ID
      : currentProjectId.value
        ? projectWorkspaceId(currentProjectId.value)
        : ''
  ))
  const currentWorkspaceContext = computed<WorkspaceContext>(() => getCurrentWorkspaceContext())

  const currentProjectItems = computed(() => {
    if (!workspaceData.value || !currentProjectId.value) return []
    const items = workspaceData.value.projectItems[currentProjectId.value] || []
    if (currentProjectModule.value === 'all') return items
    return items.filter((item) => item.categoryId === currentProjectModule.value || item.type === currentProjectModule.value)
  })

  const currentItems = computed(() => getCurrentItems())
  const customTemplates = computed(() => workspaceData.value?.customTemplates || [])
  const searchCache = createConfigSearchCache()

  watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked) searchCache.clear()
  }, { flush: 'sync' })

  function getSearchDocument(item: ConfigItem) {
    return vaultStore.state.isUnlocked || isMemoryPreview.value
      ? searchCache.get(item)
      : getConfigSearchDocument(item)
  }

  function syncCustomTemplates() {
    setCustomConfigTemplates(workspaceData.value?.customTemplates || [])
  }

  function getLocalUsageStorageKey() {
    const vaultId = vaultStore.state.vaultConfig?.vaultId || 'default'
    return `${LOCAL_USAGE_STORAGE_KEY_PREFIX}:${vaultId}`
  }

  function loadLocalUsage() {
    localUsage.value = normalizeLocalUsage(browserStorage.getJson<Record<string, ConfigUsageEntry>>(getLocalUsageStorageKey()))
  }

  function saveLocalUsage() {
    const entries = Object.entries(localUsage.value)
      .sort(([, a], [, b]) => b.lastUsedAt - a.lastUsedAt)
      .slice(0, MAX_LOCAL_USAGE_ENTRIES)
    localUsage.value = Object.fromEntries(entries)
    browserStorage.setJson(getLocalUsageStorageKey(), localUsage.value)
  }

  function getItemLastUsedAt(itemId: string) {
    return localUsage.value[itemId]?.lastUsedAt
  }

  async function initMemoryPreview() {
    const { createDevWorkspacePreviewState } = await import('@/components/features/dev-workspace/devWorkspacePreviewData')
    const { DEMO_AI_PROVIDER, setAiDemoMode } = await import('@/services/ai-demo')
    const { useSettingsStore } = await import('@/stores/settings')
    const preview = createDevWorkspacePreviewState()
    isMemoryPreview.value = true
    setAiDemoMode(true)
    const settingsStore = useSettingsStore()
    if (settingsStore.aiConfig.providers.length === 0) {
      settingsStore.aiConfig = {
        ...settingsStore.aiConfig,
        enabled: true,
        defaultRedaction: true,
        defaultProviderId: DEMO_AI_PROVIDER.id,
        providers: [DEMO_AI_PROVIDER],
      }
    }
    meta.value = preview.meta
    workspaceData.value = preview.workspaceData
    currentWorkspaceScope.value = 'project'
    currentProjectId.value = preview.meta.projects[0]?.id || null
    currentProjectModule.value = 'all'
    syncCustomTemplates()
  }

  async function init() {
    if (isMemoryPreview.value) return
    if (!vaultStore.state.isUnlocked || !vaultStore.state.masterKey) {
      throw new Error('Vault is locked')
    }

    // 解锁流程、App 监听器和 ConsoleShell 都可能同时触发初始化；共用同一个 Promise，
    // 避免旧磁盘内容在远端同步完成后又覆盖回内存状态。
    if (initPromise) return initPromise

    const currentInitPromise = (async () => {
      isLoading.value = true
      try {
        await ensureDirectories()
        loadLocalUsage()
        await reloadFromDisk()
        await selectDefaultProject()
      } finally {
        isLoading.value = false
      }
    })()

    initPromise = currentInitPromise
    try {
      await currentInitPromise
    } finally {
      if (initPromise === currentInitPromise) {
        initPromise = null
      }
    }
  }

  async function ensureDirectories() {
    const api = requireNativeHost()
    await api.vaultMkdir(DEV_WORKSPACE_DIR)
  }

  async function readEncryptedWorkspaceFile(relativePath: string, contextId: string) {
    const api = requireNativeHost()
    const masterKey = vaultStore.state.masterKey!
    const subKey = await cryptoService.deriveSubKey(masterKey, contextId)
    const encrypted = await api.vaultReadText(relativePath)
    let encryptedData: EncryptedData
    try {
      encryptedData = JSON.parse(encrypted) as EncryptedData
    } catch {
      throw new Error(`工作区文件解析失败: ${relativePath}`)
    }
    const decrypted = await cryptoService.decrypt(encryptedData, subKey)
    try {
      return JSON.parse(decrypted)
    } catch {
      throw new Error(`工作区文件解密后内容损坏: ${relativePath}`)
    }
  }

  async function writeEncryptedWorkspaceFile(relativePath: string, contextId: string, value: unknown, flush?: 'immediate' | 'debounced') {
    const masterKey = vaultStore.state.masterKey!
    const subKey = await cryptoService.deriveSubKey(masterKey, contextId)
    const encrypted = await cryptoService.encrypt(JSON.stringify(value), subKey)
    await vaultStore.writeVaultText(relativePath, JSON.stringify(encrypted), flush ? { flush } : {})
  }

  async function loadMeta(options: { persistMissing?: boolean } = {}) {
    const { persistMissing = true } = options
    const api = requireNativeHost()
    let rawMeta: unknown
    try {
      const content = await api.vaultReadText(`${DEV_WORKSPACE_DIR}/${META_FILE}`)
      rawMeta = JSON.parse(content)
    } catch {}

    if (rawMeta !== undefined) {
      meta.value = normalizeMetaData(rawMeta)
      return
    }

    meta.value = createMetaFromWorkspace(workspaceData.value || createEmptyWorkspaceData())
    if (persistMissing) await saveMeta()
  }

  async function saveMeta() {
    if (isMemoryPreview.value) return
    if (!meta.value) return
    await vaultStore.writeVaultText(`${DEV_WORKSPACE_DIR}/${META_FILE}`, JSON.stringify(meta.value, null, 2))
  }

  async function loadWorkspaceData(options: { persistMissing?: boolean } = {}) {
    const { persistMissing = true } = options
    let currentWorkspaceRaw: unknown

    try {
      currentWorkspaceRaw = await readEncryptedWorkspaceFile(`${DEV_WORKSPACE_DIR}/${WORKSPACE_FILE}`, 'dev-workspace-v2')
    } catch {}

    if (currentWorkspaceRaw !== undefined) {
      const migrated = migrateDevWorkspaceData(currentWorkspaceRaw)
      workspaceData.value = normalizeWorkspaceData(migrated.data)
      syncCustomTemplates()
      if (migrated.migrated) {
        await saveWorkspaceData('immediate')
      }
      return
    }

    workspaceData.value = createEmptyWorkspaceData()
    syncCustomTemplates()
    if (persistMissing) {
      meta.value = createMetaFromWorkspace(workspaceData.value, meta.value?.recentProjectIds || [])
      await saveWorkspaceData()
      await saveMeta()
    }
  }

  async function saveWorkspaceData(flush?: 'immediate' | 'debounced') {
    if (isMemoryPreview.value) return
    if (!workspaceData.value) return
    await writeEncryptedWorkspaceFile(`${DEV_WORKSPACE_DIR}/${WORKSPACE_FILE}`, 'dev-workspace-v2', workspaceData.value, flush)
  }

  async function saveProjectSpace() {
    await saveWorkspaceData()
  }

  async function reloadFromDisk() {
    if (!vaultStore.state.isUnlocked || !vaultStore.state.masterKey) return
    await loadMeta({ persistMissing: false })
    await loadWorkspaceData({ persistMissing: false })
    syncCustomTemplates()
    if (workspaceData.value) {
      meta.value = createMetaFromWorkspace(workspaceData.value, meta.value?.recentProjectIds || [])
    }
  }

  function getPackage(): DevWorkspacePackage {
    const data = workspaceData.value || createEmptyWorkspaceData()
    return {
      kind: DEV_WORKSPACE_PACKAGE_KIND,
      exportedAt: Date.now(),
      meta: meta.value || createMetaFromWorkspace(data),
      workspaceData: data,
    } as DevWorkspacePackage
  }

  function normalizePackage(raw: unknown): DevWorkspacePackage {
    const data = raw && typeof raw === 'object' ? raw as Record<string, any> : {}
    if (data.kind !== DEV_WORKSPACE_PACKAGE_KIND) {
      throw new Error(`Invalid dev workspace package kind: ${String(data.kind)}`)
    }
    if (!data.workspaceData) {
      throw new Error('Invalid dev workspace package: workspaceData is required')
    }
    if (!data.meta) {
      throw new Error('Invalid dev workspace package: meta is required')
    }

    const normalizedData = normalizeWorkspaceData(data.workspaceData)

    return {
      kind: DEV_WORKSPACE_PACKAGE_KIND,
      exportedAt: typeof data.exportedAt === 'number' ? data.exportedAt : Date.now(),
      meta: normalizeMetaData(data.meta),
      workspaceData: normalizedData,
    } as DevWorkspacePackage
  }

  async function replaceWithPackage(raw: unknown) {
    const pkg = normalizePackage(raw)
    const migrated = migrateDevWorkspaceData(pkg.workspaceData)
    workspaceData.value = normalizeWorkspaceData(migrated.data)
    syncCustomTemplates()
    meta.value = createMetaFromWorkspace(workspaceData.value, pkg.meta?.recentProjectIds || [])
    currentProjectId.value = null
    currentProjectModule.value = 'all'
    currentWorkspaceScope.value = 'project'
    await ensureDirectories()
    await saveWorkspaceData()
    await saveMeta()
    await selectDefaultProject()
  }

  async function exportPackage() {
    return getPackage()
  }

  async function importPackage(raw: unknown) {
    await replaceWithPackage(raw)
  }

  async function exportSnapshot() {
    return getPackage()
  }

  async function importSnapshot(raw: unknown) {
    await replaceWithPackage(raw)
  }

  async function addProject(projectId: string, name: string, options: Partial<Pick<Project, 'affiliation' | 'projectType' | 'tags' | 'notes' | 'archived'>> = {}) {
    if (!workspaceData.value) return
    const timestamp = now()
    const newProject: Project = {
      id: projectId || generateId(),
      name,
      affiliation: toText(options.affiliation),
      projectType: options.projectType || 'personal',
      tags: options.tags || [],
      ...(options.notes ? { notes: options.notes } : {}),
      archived: options.archived || false,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    workspaceData.value.projects.push(newProject)
    workspaceData.value.projectItems[newProject.id] = []
    meta.value = createMetaFromWorkspace(workspaceData.value, meta.value?.recentProjectIds || [])
    await saveWorkspaceData()
    await saveMeta()
    return newProject
  }

  async function updateProject(projectId: string, updates: Partial<Pick<Project, 'name' | 'affiliation' | 'projectType' | 'tags' | 'archived'>>) {
    if (!workspaceData.value) return
    const project = workspaceData.value.projects.find((item) => item.id === projectId)
    if (!project) return
    Object.assign(project, updates, {
      ...(updates.affiliation !== undefined ? { affiliation: toText(updates.affiliation) } : {}),
      updatedAt: now(),
    })
    meta.value = createMetaFromWorkspace(workspaceData.value, meta.value?.recentProjectIds || [])
    await saveWorkspaceData()
    await saveMeta()
  }

  async function deleteProject(projectId: string) {
    if (!workspaceData.value) return
    workspaceData.value.projects = workspaceData.value.projects.filter((project) => project.id !== projectId)
    delete workspaceData.value.projectItems[projectId]
    if (meta.value?.recentProjectIds) {
      meta.value.recentProjectIds = meta.value.recentProjectIds.filter((id) => id !== projectId)
    }
    if (currentProjectId.value === projectId) {
      currentProjectId.value = null
      currentProjectModule.value = 'all'
    }
    meta.value = createMetaFromWorkspace(workspaceData.value, meta.value?.recentProjectIds || [])
    await saveWorkspaceData()
    await saveMeta()
    await selectDefaultProject()
  }

  function getCurrentWorkspaceContext(): WorkspaceContext {
    if (currentWorkspaceScope.value === 'personal') {
      return { scope: 'personal', workspaceId: PERSONAL_WORKSPACE_ID, projectId: null }
    }

    return {
      scope: 'project',
      workspaceId: currentProjectId.value ? projectWorkspaceId(currentProjectId.value) : '',
      projectId: currentProjectId.value,
    }
  }

  function getCurrentItems() {
    if (!workspaceData.value) return []
    if (currentWorkspaceScope.value === 'personal') {
      const items = workspaceData.value.personalItems
      if (currentProjectModule.value === 'all') return items
      return items.filter((item) => item.categoryId === currentProjectModule.value || item.type === currentProjectModule.value)
    }

    return currentProjectItems.value
  }

  function getMutableItemsForContext(context: WorkspaceContext) {
    if (!workspaceData.value) return null
    if (context.scope === 'personal') return workspaceData.value.personalItems
    if (!context.projectId) return null
    workspaceData.value.projectItems[context.projectId] ??= []
    return workspaceData.value.projectItems[context.projectId]
  }

  async function addItemToCurrentContext(item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>, options: { id?: string } = {}) {
    const context = getCurrentWorkspaceContext()
    const targetItems = getMutableItemsForContext(context)
    if (!targetItems || !context.workspaceId) return
    const timestamp = now()
    const itemId = options.id || generateId()
    const existingIndex = targetItems.findIndex((entry) => entry.id === itemId)
    const existing = existingIndex >= 0 ? targetItems[existingIndex] : undefined
    const newItem = {
      ...item,
      id: itemId,
      workspaceId: context.workspaceId,
      projectId: context.projectId,
      createdAt: existing?.createdAt || timestamp,
      updatedAt: timestamp,
      lifecycleEvents: existing?.lifecycleEvents || [
        ...(item.lifecycleEvents || []),
        { id: generateId(), type: 'created' as const, timestamp },
      ],
    } as ConfigItem
    if (existingIndex >= 0) targetItems[existingIndex] = newItem
    else targetItems.push(newItem)
    await saveWorkspaceData()
    return newItem
  }

  async function updateItemInCurrentContext(itemId: string, updates: Partial<ConfigItem>) {
    const context = getCurrentWorkspaceContext()
    const targetItems = getMutableItemsForContext(context)
    if (!targetItems) return
    const itemIndex = targetItems.findIndex((item) => item.id === itemId)
    if (itemIndex === -1) return
    targetItems[itemIndex] = {
      ...targetItems[itemIndex],
      ...updates,
      workspaceId: targetItems[itemIndex].workspaceId,
      projectId: targetItems[itemIndex].projectId,
      updatedAt: now(),
    } as ConfigItem
    await saveWorkspaceData()
  }

  async function deleteItemInCurrentContext(itemId: string) {
    const context = getCurrentWorkspaceContext()
    const targetItems = getMutableItemsForContext(context)
    if (!targetItems) return
    const itemIndex = targetItems.findIndex((item) => item.id === itemId)
    if (itemIndex === -1) return
    targetItems.splice(itemIndex, 1)
    await saveWorkspaceData()
  }

  async function moveItemToProject(itemId: string, targetProjectId: string) {
    if (!workspaceData.value) return null
    if (!workspaceData.value.projects.some((project) => project.id === targetProjectId)) return null

    const sourceBuckets = [workspaceData.value.personalItems, ...Object.values(workspaceData.value.projectItems)]
    let item: ConfigItem | undefined
    for (const bucket of sourceBuckets) {
      const index = bucket.findIndex((entry) => entry.id === itemId)
      if (index === -1) continue
      item = bucket.splice(index, 1)[0]
      break
    }
    if (!item) return null

    const movedItem: ConfigItem = {
      ...item,
      workspaceId: projectWorkspaceId(targetProjectId),
      projectId: targetProjectId,
      updatedAt: now(),
    }
    workspaceData.value.projectItems[targetProjectId] ??= []
    workspaceData.value.projectItems[targetProjectId].push(movedItem)
    await saveWorkspaceData()
    return movedItem
  }

  async function addProjectItem(projectId: string, item: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>, options: { id?: string } = {}) {
    if (!workspaceData.value) return
    workspaceData.value.projectItems[projectId] ??= []
    const timestamp = now()
    const itemId = options.id || generateId()
    const items = workspaceData.value.projectItems[projectId]
    const existingIndex = items.findIndex((entry) => entry.id === itemId)
    const existing = existingIndex >= 0 ? items[existingIndex] : undefined
    const newItem = {
      ...item,
      id: itemId,
      workspaceId: projectWorkspaceId(projectId),
      projectId,
      createdAt: existing?.createdAt || timestamp,
      updatedAt: timestamp,
      lifecycleEvents: existing?.lifecycleEvents || [
        ...(item.lifecycleEvents || []),
        { id: generateId(), type: 'created' as const, timestamp },
      ],
    } as ConfigItem
    if (existingIndex >= 0) items[existingIndex] = newItem
    else items.push(newItem)
    await saveWorkspaceData()
    return newItem
  }

  async function addProjectItems(projectId: string, items: Array<Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>>) {
    if (!workspaceData.value || items.length === 0) return []
    workspaceData.value.projectItems[projectId] ??= []
    const timestamp = now()
    const newItems = items.map((item, index) => ({
      ...item,
      id: generateId(),
      workspaceId: projectWorkspaceId(projectId),
      projectId,
      createdAt: timestamp + index,
      updatedAt: timestamp + index,
      lifecycleEvents: [
        ...(item.lifecycleEvents || []),
        { id: generateId(), type: 'created' as const, timestamp: timestamp + index },
      ],
    })) as ConfigItem[]
    workspaceData.value.projectItems[projectId].push(...newItems)
    await saveWorkspaceData()
    return newItems
  }

  async function addItemsToWorkspace(
    context: WorkspaceContext,
    items: Array<Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>>,
    ids: string[],
  ) {
    if (!workspaceData.value || (context.scope === 'project'
      && (!context.projectId || !workspaceData.value.projects.some((project) => project.id === context.projectId)))) {
      throw new Error(t('importWizard.notifications.targetUnavailable'))
    }
    const targetItems = getMutableItemsForContext(context)
    if (!targetItems || !context.workspaceId || ids.length !== items.length) {
      throw new Error(t('importWizard.notifications.targetUnavailable'))
    }
    const timestamp = now()
    const result = items.map((item, index) => {
      const existingIndex = targetItems.findIndex((entry) => entry.id === ids[index])
      const existing = existingIndex >= 0 ? targetItems[existingIndex] : undefined
      const created = {
        ...item,
        id: ids[index],
        workspaceId: context.workspaceId,
        projectId: context.projectId,
        createdAt: existing?.createdAt || timestamp + index,
        updatedAt: timestamp + index,
        lifecycleEvents: existing?.lifecycleEvents || [
          ...(item.lifecycleEvents || []),
          { id: generateId(), type: 'created' as const, timestamp: timestamp + index },
        ],
      } as ConfigItem
      if (existingIndex >= 0) targetItems[existingIndex] = created
      else targetItems.push(created)
      return created
    })
    await saveWorkspaceData()
    return result
  }

  async function updateItemInWorkspace(context: WorkspaceContext, itemId: string, updates: Partial<ConfigItem>) {
    if (!workspaceData.value || (context.scope === 'project'
      && (!context.projectId || !workspaceData.value.projects.some((project) => project.id === context.projectId)))) {
      throw new Error(t('importWizard.notifications.targetUnavailable'))
    }
    const items = getMutableItemsForContext(context)
    const index = items?.findIndex((item) => item.id === itemId) ?? -1
    if (!items || index < 0) throw new Error(t('importWizard.notifications.targetUnavailable'))
    items[index] = { ...items[index], ...updates, workspaceId: items[index].workspaceId, projectId: items[index].projectId, updatedAt: now() }
    await saveWorkspaceData()
  }

  async function updateProjectItem(projectId: string, itemId: string, updates: Partial<ConfigItem>) {
    if (!workspaceData.value) return
    const items = workspaceData.value.projectItems[projectId] || []
    const itemIndex = items.findIndex((item) => item.id === itemId)
    if (itemIndex === -1) return
    items[itemIndex] = {
      ...items[itemIndex],
      ...updates,
      workspaceId: items[itemIndex].workspaceId || projectWorkspaceId(projectId),
      projectId,
      updatedAt: now(),
    } as ConfigItem
    await saveWorkspaceData()
  }

  async function deleteProjectItem(projectId: string, itemId: string) {
    if (!workspaceData.value) return
    const items = workspaceData.value.projectItems[projectId] || []
    const itemIndex = items.findIndex((item) => item.id === itemId)
    if (itemIndex === -1) return
    items.splice(itemIndex, 1)
    await saveWorkspaceData()
  }

  async function touchItem(itemId: string) {
    const item = getItemById(itemId)
    if (!item) return null
    const previous = localUsage.value[itemId]
    localUsage.value = {
      ...localUsage.value,
      [itemId]: {
        lastUsedAt: now(),
        useCount: (previous?.useCount || 0) + 1,
      },
    }
    saveLocalUsage()
    return item
  }

  async function setWorkspaceScope(scope: WorkspaceScope) {
    currentWorkspaceScope.value = scope
    currentProjectModule.value = 'all'
    if (scope === 'project' && !currentProjectId.value) {
      await selectDefaultProject()
    }
  }

  async function setCurrentProject(projectId: string) {
    if (!workspaceData.value || !meta.value) {
      currentProjectId.value = projectId
      currentProjectModule.value = 'all'
      currentWorkspaceScope.value = 'project'
      return
    }
    const project = workspaceData.value.projects.find((item) => item.id === projectId)
    if (!project) return
    currentProjectId.value = projectId
    currentProjectModule.value = 'all'
    currentWorkspaceScope.value = 'project'
    const validProjectIds = new Set(workspaceData.value.projects.map((item) => item.id))
    const nextRecentIds = [
      projectId,
      ...(meta.value.recentProjectIds || []).filter((id) => id !== projectId),
    ].filter((id, index, ids) => validProjectIds.has(id) && ids.indexOf(id) === index)
    meta.value.recentProjectIds = nextRecentIds
    await saveMeta()
  }

  function setCurrentProjectModule(module: ProjectModuleView) {
    currentProjectModule.value = module
  }

  async function selectDefaultProject() {
    if (!workspaceData.value || workspaceData.value.projects.length === 0 || !meta.value) {
      currentProjectId.value = null
      currentProjectModule.value = 'all'
      return null
    }
    const availableProjectIds = new Set(workspaceData.value.projects.map((project) => project.id))
    if (currentProjectId.value && availableProjectIds.has(currentProjectId.value)) {
      return currentProjectId.value
    }
    const preferredProjectId = (recentProjectIds.value || []).find((id) => availableProjectIds.has(id))
      || workspaceData.value.projects.find((project) => !project.archived)?.id
      || workspaceData.value.projects[0]?.id
      || null
    if (!preferredProjectId) {
      currentProjectId.value = null
      currentProjectModule.value = 'all'
      return null
    }
    await setCurrentProject(preferredProjectId)
    return preferredProjectId
  }

  /** 更新条目说明（Tiptap JSON），随条目一起进入加密工作区文件 */
  async function updateConfigNotes(itemId: string, notes: string) {
    const item = getItemById(itemId)
    if (!item) return null
    item.notes = notes
    item.updatedAt = now()
    await saveWorkspaceData()
    return item
  }

  /** 更新项目说明（Tiptap JSON） */
  async function updateProjectNotes(projectId: string, notes: string) {
    if (!workspaceData.value) return null
    const project = workspaceData.value.projects.find((entry) => entry.id === projectId)
    if (!project) return null
    project.notes = notes
    project.updatedAt = now()
    await saveWorkspaceData()
    return project
  }

  function getItemById(itemId: string): ConfigItem | null {
    if (!workspaceData.value) return null
    const buckets = [workspaceData.value.personalItems, ...Object.values(workspaceData.value.projectItems)]
    for (const items of buckets) {
      const item = items.find((entry) => entry.id === itemId)
      if (item) return item
    }
    return null
  }

  async function addCustomTemplate(template: Omit<ConfigTemplateDefinition, 'id' | 'source' | 'createdAt' | 'updatedAt'>) {
    if (!workspaceData.value) return null
    const timestamp = now()
    const created: ConfigTemplateDefinition = {
      ...template,
      id: `custom-${generateId()}`,
      source: 'custom',
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    workspaceData.value.customTemplates.push(created)
    syncCustomTemplates()
    await saveWorkspaceData()
    return created
  }

  async function updateCustomTemplate(templateId: string, updates: Partial<ConfigTemplateDefinition>) {
    if (!workspaceData.value) return null
    const index = workspaceData.value.customTemplates.findIndex((template) => template.id === templateId)
    if (index === -1) return null
    const current = workspaceData.value.customTemplates[index]
    const inUse = [workspaceData.value.personalItems, ...Object.values(workspaceData.value.projectItems)]
      .some((items) => items.some((item) => item.templateId === templateId))
    if (inUse) {
      const nextFields = updates.fields || current.fields
      const fieldsChanged = current.fields.some((field) => {
        const next = nextFields.find((entry) => entry.key === field.key)
        return !next || next.type !== field.type || (field.secret && !next.secret)
      })
      if (fieldsChanged || (updates.formType && updates.formType !== current.formType)
        || (updates.categoryId && updates.categoryId !== current.categoryId)) {
        throw new Error(t('devWorkspace.customTemplate.inUseFieldsChanged'))
      }
    }
    workspaceData.value.customTemplates[index] = {
      ...workspaceData.value.customTemplates[index],
      ...updates,
      id: templateId,
      source: 'custom',
      updatedAt: now(),
    }
    syncCustomTemplates()
    await saveWorkspaceData()
    return workspaceData.value.customTemplates[index]
  }

  async function deleteCustomTemplate(templateId: string) {
    if (!workspaceData.value) return false
    const isInUse = [workspaceData.value.personalItems, ...Object.values(workspaceData.value.projectItems)]
      .some((items) => items.some((item) => item.templateId === templateId))
    if (isInUse) throw new Error('该模板仍被配置使用，无法删除')
    const before = workspaceData.value.customTemplates.length
    workspaceData.value.customTemplates = workspaceData.value.customTemplates.filter((template) => template.id !== templateId)
    if (workspaceData.value.customTemplates.length === before) return false
    syncCustomTemplates()
    await saveWorkspaceData()
    return true
  }

  async function markItemRotated(itemId: string, note = '') {
    const context = getCurrentWorkspaceContext()
    const items = getMutableItemsForContext(context)
    const item = items?.find((entry) => entry.id === itemId)
    if (!item) return null
    const timestamp = now()
    const intervalDays = Number(item.rotationIntervalDays || 0)
    item.lastRotatedAt = timestamp
    item.nextRotationAt = intervalDays > 0 ? timestamp + intervalDays * 24 * 60 * 60 * 1000 : undefined
    item.status = item.expiresAt && item.expiresAt <= timestamp ? 'expired' : 'active'
    item.lifecycleEvents = [
      ...(item.lifecycleEvents || []),
      { id: generateId(), type: 'rotated', timestamp, ...(note ? { note } : {}) },
    ]
    item.updatedAt = timestamp
    await saveWorkspaceData()
    return item
  }

  return {
    meta,
    workspaceData,
    projectSpace,
    isLoading,
    isMemoryPreview,
    currentWorkspaceScope,
    currentWorkspaceId,
    currentWorkspaceContext,
    currentProjectId,
    currentProjectModule,
    localUsage,
    recentProjectIds,
    projects,
    currentProjectItems,
    currentItems,
    customTemplates,
    init,
    initMemoryPreview,
    addProject,
    updateProject,
    deleteProject,
    addProjectItem,
    addProjectItems,
    addItemsToWorkspace,
    updateItemInWorkspace,
    updateProjectItem,
    deleteProjectItem,
    addItemToCurrentContext,
    updateItemInCurrentContext,
    deleteItemInCurrentContext,
    moveItemToProject,
    touchItem,
    getItemLastUsedAt,
    getSearchDocument,
    getPackage,
    exportPackage,
    importPackage,
    getSnapshot: getPackage,
    exportSnapshot,
    importSnapshot,
    reloadFromDisk,
    saveProjectSpace,
    setWorkspaceScope,
    setCurrentProject,
    setCurrentProjectModule,
    selectDefaultProject,
    getCurrentWorkspaceContext,
    getCurrentItems,
    updateConfigNotes,
    updateProjectNotes,
    getItemById,
    addCustomTemplate,
    updateCustomTemplate,
    deleteCustomTemplate,
    markItemRotated,
  }
})
