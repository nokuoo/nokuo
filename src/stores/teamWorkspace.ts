import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useAccountStore } from '@/stores/account'
import { useDevWorkspaceStore, type ConfigItem, type Project, type ProjectModuleView } from '@/stores/devWorkspace'
import { useVaultStore } from '@/stores/vault'
import { browserStorage } from '@/services/browser-storage'
import { t } from '@/i18n'
import { createLogger } from '@/services/logger-service'
import { setCustomConfigTemplates, type ConfigTemplateDefinition } from '@/components/features/dev-workspace/templates'
import { teamCryptoService } from '@/services/team-crypto-service'
import { generateRecoveryMaterial, openRecoveryEnvelope, signRecoveryChallenge } from '@/services/team-recovery-service'
import { fetchAllPages } from '@/services/team-sync-service'
import { teamWorkspaceService, type BatchRecordPayload } from '@/services/team-workspace-service'
import {
  isTeamApiError,
  TeamApiError,
  type TeamKeyEnvelopeInput,
  type TeamRecordKind,
  type TeamWorkspaceContext,
  type TeamWorkspaceData,
  type TeamWorkspaceRecord,
} from '@/types/team-workspace'

const logger = createLogger('TeamWorkspaceStore')
const LAST_TEAM_KEY = 'nokuo-team-workspace-last-team'
const lastProjectKey = (teamId: string) => `nokuo-team-workspace-last-project:${teamId}`
const POLL_INTERVAL_MS = 15000

export type TeamWorkspaceStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'offline'
  | 'rotating'
  | 'awaiting-approval'
  | 'revoked'
  | 'error'

export interface TeamConflictState {
  recordId: string
  projectId: string | null
  draft: ConfigItem
}

const emptyData = (): TeamWorkspaceData => ({
  projects: [],
  sharedItems: [],
  projectItems: {},
  customTemplates: [],
})

const generateId = () => crypto.randomUUID()
const now = () => Date.now()

export const useTeamWorkspaceStore = defineStore('teamWorkspace', () => {
  const accountStore = useAccountStore()
  const vaultStore = useVaultStore()

  const isTeamScopeActive = ref(false)
  const context = ref<TeamWorkspaceContext | null>(null)
  const data = ref<TeamWorkspaceData>(emptyData())
  const revisions = ref<Record<string, number>>({})
  const cursor = ref('0')
  const status = ref<TeamWorkspaceStatus>('idle')
  const errorMessage = ref('')
  const conflict = ref<TeamConflictState | null>(null)
  const currentProjectId = ref<string | null>(null)
  const currentModule = ref<ProjectModuleView>('all')
  const isSaving = ref(false)

  // 密钥仅存在于闭包中，不进入响应式/持久化状态（规格 §13.2）
  let teamMasterKey: Uint8Array | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let abortController: AbortController | null = null
  let lastAttemptedTeamId: string | null = null
  // 打开团队的代次：切换/清理时递增，在途异步结果据此丢弃，避免跨团队串写
  let openGeneration = 0
  const isCurrentGeneration = (generation: number) => generation === openGeneration
  const pendingOperationIds = new Map<string, string>()

  const role = computed(() => context.value?.role ?? null)
  const canEdit = computed(() => role.value === 'owner' || role.value === 'admin' || role.value === 'editor')
  const canManage = computed(() => role.value === 'owner' || role.value === 'admin')
  const isViewer = computed(() => role.value === 'viewer')
  const currentItems = computed(() => {
    const items = currentProjectId.value === null
      ? data.value.sharedItems
      : (data.value.projectItems[currentProjectId.value] ?? [])
    if (currentModule.value === 'all') return items
    return items.filter((item) => item.categoryId === currentModule.value || item.type === currentModule.value)
  })
  const allItems = computed(() => [
    ...data.value.sharedItems,
    ...Object.values(data.value.projectItems).flat(),
  ])
  const stats = computed(() => {
    const items = allItems.value
    const soon = now() + 30 * 24 * 60 * 60 * 1000
    return {
      totalConfigs: items.length,
      totalProjects: data.value.projects.filter((project) => !project.archived).length,
      expiringSoon: items.filter((item) => item.expiresAt && item.expiresAt > now() && item.expiresAt <= soon).length,
      rotationDue: items.filter((item) => item.status === 'rotation-due' || (item.nextRotationAt !== undefined && item.nextRotationAt <= now())).length,
      recentItems: [...items].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5),
    }
  })

  const getFreshToken = async (): Promise<string> => {
    const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
    if (!token) throw new Error(t('team.loginRequired'))
    return token
  }

  const requireVaultMasterKey = () => {
    if (!vaultStore.state.isUnlocked || !vaultStore.state.masterKey) throw new Error(t('settings.security.locked'))
    return vaultStore.state.masterKey
  }

  const hashSignature = (input: string): string => {
    let hash = 2166136261
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
    return (hash >>> 0).toString(36)
  }

  const operationIdFor = (recordId: string, expectedRevision: number, signature = '') => {
    const key = `${recordId}:${expectedRevision}:${signature ? hashSignature(signature) : ''}`
    const existing = pendingOperationIds.get(key)
    if (existing) return existing
    const created = generateId()
    pendingOperationIds.set(key, created)
    return created
  }

  const clearPendingOperation = (recordId: string, expectedRevision: number, signature = '') => {
    pendingOperationIds.delete(`${recordId}:${expectedRevision}:${signature ? hashSignature(signature) : ''}`)
  }

  const advanceCursorAfterLocalWrite = (resultSequence: string) => {
    try {
      const current = BigInt(cursor.value || '0')
      const next = BigInt(resultSequence)
      // 仅当无并发外部写入插入时才直接前移游标；若序号有跳跃，保持原游标以便下次增量拉取补齐
      if (next === current + 1n) {
        cursor.value = resultSequence
      }
    } catch {
      // ignore invalid sequence
    }
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  function startPolling() {
    stopPolling()
    pollTimer = setInterval(() => {
      if (!isTeamScopeActive.value || typeof document !== 'undefined' && document.hidden) return
      if (status.value === 'awaiting-approval' || (status.value === 'offline' && !context.value)) {
        const targetId = context.value?.teamId ?? lastAttemptedTeamId
        if (targetId) void openTeam(targetId).catch(() => undefined)
        return
      }
      void refreshChanges().catch(() => undefined)
    }, POLL_INTERVAL_MS)
  }

  function zeroMasterKey() {
    if (teamMasterKey) {
      teamMasterKey.fill(0)
      teamMasterKey = null
    }
  }

  function restoreLocalTemplates() {
    try {
      const local = useDevWorkspaceStore()
      setCustomConfigTemplates(local.customTemplates ?? [])
    } catch {
      setCustomConfigTemplates([])
    }
  }

  function clearTeamData() {
    openGeneration += 1
    zeroMasterKey()
    abortController?.abort()
    abortController = null
    stopPolling()
    context.value = null
    data.value = emptyData()
    revisions.value = {}
    cursor.value = '0'
    conflict.value = null
    currentProjectId.value = null
    errorMessage.value = ''
    pendingOperationIds.clear()
    restoreLocalTemplates()
  }

  function clearAll() {
    clearTeamData()
    lastAttemptedTeamId = null
    isTeamScopeActive.value = false
    status.value = 'idle'
  }

  // Vault 锁定 / 退出登录立即清除团队明文、密钥与草稿（规格 §10.5）
  watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked && (context.value || isTeamScopeActive.value)) clearAll()
  })
  watch(() => accountStore.isAuthenticated, (authenticated) => {
    if (!authenticated) {
      browserStorage.setString(LAST_TEAM_KEY, '')
      if (context.value || isTeamScopeActive.value) clearAll()
    }
  })
  if (typeof window !== 'undefined') {
    const resumeActiveSync = () => {
      if (!isTeamScopeActive.value) return
      if (context.value && teamMasterKey && status.value !== 'awaiting-approval') {
        void refreshChanges().catch(() => undefined)
        return
      }
      const targetId = context.value?.teamId ?? lastAttemptedTeamId ?? browserStorage.getString(LAST_TEAM_KEY)
      if (targetId) void openTeam(targetId).catch(() => undefined)
      else void enterTeamScope().catch(() => undefined)
    }
    window.addEventListener('focus', resumeActiveSync)
    window.addEventListener('online', resumeActiveSync)
  }

  const teamWorkspaceId = (projectId: string | null) =>
    projectId === null ? `team:${context.value?.teamId ?? ''}` : `team-project:${projectId}`

  function findItem(itemId: string): ConfigItem | null {
    if (data.value.sharedItems.some((item) => item.id === itemId)) {
      return data.value.sharedItems.find((item) => item.id === itemId) ?? null
    }
    for (const items of Object.values(data.value.projectItems)) {
      const found = items.find((item) => item.id === itemId)
      if (found) return found
    }
    return null
  }

  function bucketFor(projectId: string | null): ConfigItem[] {
    if (projectId === null) return data.value.sharedItems
    data.value.projectItems[projectId] ??= []
    return data.value.projectItems[projectId]
  }

  function removeItemLocally(itemId: string) {
    data.value.sharedItems = data.value.sharedItems.filter((item) => item.id !== itemId)
    for (const projectId of Object.keys(data.value.projectItems)) {
      data.value.projectItems[projectId] = data.value.projectItems[projectId].filter((item) => item.id !== itemId)
    }
  }

  function upsertItemLocally(item: ConfigItem) {
    removeItemLocally(item.id)
    bucketFor(item.projectId).push(item)
  }

  async function decryptRecordPayload<T>(row: TeamWorkspaceRecord): Promise<T> {
    if (!teamMasterKey || !context.value) throw new Error(t('team.keyUnavailable'))
    return teamCryptoService.decryptRecord<T>(teamMasterKey, {
      teamId: context.value.teamId,
      vaultId: context.value.vaultId,
      recordId: row.recordId,
      kind: row.kind,
      projectId: row.projectId,
      revision: row.revision,
      keyVersion: row.keyVersion,
    }, row)
  }

  async function applyRecord(row: TeamWorkspaceRecord) {
    revisions.value[row.recordId] = row.revision
    if (row.deleted) {
      if (row.kind === 'project') {
        data.value.projects = data.value.projects.filter((project) => project.id !== row.recordId)
        delete data.value.projectItems[row.recordId]
        if (currentProjectId.value === row.recordId) currentProjectId.value = null
      } else if (row.kind === 'config') {
        removeItemLocally(row.recordId)
      } else {
        data.value.customTemplates = data.value.customTemplates.filter((template) => template.id !== row.recordId)
        if (isTeamScopeActive.value) setCustomConfigTemplates(data.value.customTemplates)
      }
      return
    }
    if (row.kind === 'project') {
      const payload = await decryptRecordPayload<{ project: Project }>(row)
      const project = payload.project
      const index = data.value.projects.findIndex((entry) => entry.id === project.id)
      if (index >= 0) data.value.projects[index] = project
      else data.value.projects.push(project)
      data.value.projectItems[project.id] ??= []
    } else if (row.kind === 'config') {
      const payload = await decryptRecordPayload<{ item: ConfigItem }>(row)
      upsertItemLocally({
        ...payload.item,
        workspaceId: teamWorkspaceId(row.projectId),
        projectId: row.projectId,
      })
    } else {
      const payload = await decryptRecordPayload<{ template: ConfigTemplateDefinition }>(row)
      const index = data.value.customTemplates.findIndex((entry) => entry.id === payload.template.id)
      if (index >= 0) data.value.customTemplates[index] = payload.template
      else data.value.customTemplates.push(payload.template)
      if (isTeamScopeActive.value) setCustomConfigTemplates(data.value.customTemplates)
    }
  }

  async function applyRecords(rows: TeamWorkspaceRecord[], generation?: number) {
    for (const row of rows) {
      if (generation !== undefined && !isCurrentGeneration(generation)) return
      await applyRecord(row)
    }
  }

  async function loadMemberMasterKey(teamId: string, signal?: AbortSignal): Promise<Uint8Array> {
    const accountId = accountStore.user?.id
    if (!accountId) throw new Error(t('team.loginRequired'))
    const masterKey = requireVaultMasterKey()
    const keyPair = await teamCryptoService.createMemberKeyPair(masterKey, accountId, teamId)
    try {
      const token = await getFreshToken()
      const envelope = await teamWorkspaceService.getKeyEnvelope(token, teamId, signal)
      return await teamCryptoService.openTeamKeyEnvelope(keyPair.privateKey, envelope.envelope)
    } finally {
      keyPair.privateKey.fill(0)
    }
  }

  async function openTeam(teamId: string) {
    clearTeamData()
    lastAttemptedTeamId = teamId
    const generation = ++openGeneration
    status.value = 'loading'
    errorMessage.value = ''
    abortController = new AbortController()
    const signal = abortController.signal
    try {
      const token = await getFreshToken()
      const state = await teamWorkspaceService.getState(token, teamId, signal)
      if (!isCurrentGeneration(generation)) return
      context.value = {
        scope: 'team',
        teamId,
        vaultId: state.state.vaultId,
        teamVaultId: state.state.teamVaultId,
        projectId: null,
        role: state.state.role,
        keyVersion: state.state.keyVersion,
      }
      browserStorage.setString(LAST_TEAM_KEY, teamId)
      if (!state.state.keyApproved) {
        status.value = 'awaiting-approval'
        startPolling()
        return
      }
      teamMasterKey = await loadMemberMasterKey(teamId, signal)
      if (!isCurrentGeneration(generation)) return

      const { records, headSequence } = await fetchAllPages(async (pageCursor, until) =>
        teamWorkspaceService.listRecords(await getFreshToken(), teamId, { cursor: pageCursor, until, limit: 200, signal }))
      await applyRecords(records, generation)
      if (!isCurrentGeneration(generation)) return
      cursor.value = headSequence
      status.value = state.state.rotating ? 'rotating' : 'ready'

      const lastProjectId = browserStorage.getString(lastProjectKey(teamId))
      currentProjectId.value = lastProjectId && data.value.projects.some((project) => project.id === lastProjectId)
        ? lastProjectId
        : null
      if (isTeamScopeActive.value) {
        setCustomConfigTemplates(data.value.customTemplates)
      }
      startPolling()
    } catch (error: any) {
      if (!isCurrentGeneration(generation)) return
      if (error?.name === 'AbortError') return
      if (isTeamApiError(error, 'TEAM_ACCESS_REVOKED')) {
        clearTeamData()
        status.value = 'revoked'
        return
      }
      if (isTeamApiError(error, 'KEY_APPROVAL_REQUIRED')) {
        status.value = 'awaiting-approval'
        startPolling()
        return
      }
      if (error instanceof TeamApiError && error.status === 0) {
        status.value = 'offline'
        errorMessage.value = error.message
        startPolling()
        return
      }
      status.value = 'error'
      errorMessage.value = error?.message || 'Failed to load team workspace'
      logger.warn('Failed to open team workspace', error)
    }
  }

  async function refreshChanges() {
    if (!context.value || !teamMasterKey) return
    const generation = openGeneration
    const teamId = context.value.teamId
    const signal = abortController?.signal
    try {
      const stateResult = await teamWorkspaceService.getState(await getFreshToken(), teamId, signal)
      if (!isCurrentGeneration(generation)) return
      const state = stateResult.state
      if (!state.keyApproved) {
        zeroMasterKey()
        status.value = 'awaiting-approval'
        startPolling()
        return
      }
      if (state.keyVersion !== context.value.keyVersion) {
        await openTeam(teamId)
        return
      }
      context.value = { ...context.value, role: state.role }
      const since = cursor.value
      const { records, headSequence } = await fetchAllPages(async (pageCursor, until) => {
        const token = await getFreshToken()
        if (pageCursor === '0') {
          return teamWorkspaceService.getChanges(token, teamId, since, undefined, signal, until)
        }
        return teamWorkspaceService.getChanges(token, teamId, since, pageCursor, signal, until)
      })
      await applyRecords(records, generation)
      if (!isCurrentGeneration(generation)) return
      cursor.value = headSequence
      status.value = state.rotating ? 'rotating' : 'ready'
      errorMessage.value = ''
    } catch (error: any) {
      if (!isCurrentGeneration(generation)) return
      if (error?.name === 'AbortError') return
      if (isTeamApiError(error, 'TEAM_ACCESS_REVOKED')) {
        clearTeamData()
        status.value = 'revoked'
        return
      }
      if (isTeamApiError(error, 'KEY_APPROVAL_REQUIRED')) {
        zeroMasterKey()
        status.value = 'awaiting-approval'
        startPolling()
        return
      }
      if (isTeamApiError(error, 'UNAUTHORIZED')) {
        clearTeamData()
        status.value = 'error'
        errorMessage.value = error.message
        return
      }
      if (error instanceof TeamApiError && error.status === 0) {
        status.value = 'offline'
        errorMessage.value = error.message || 'Network unavailable'
        return
      }
      status.value = 'error'
      errorMessage.value = error?.message || 'Failed to sync team workspace'
    }
  }

  async function enterTeamScope() {
    isTeamScopeActive.value = true
    status.value = 'loading'
    const { useTeamsStore } = await import('@/stores/teams')
    const teamsStore = useTeamsStore()
    try {
      await Promise.all([teamsStore.loadTeams(), teamsStore.loadMyJoinRequests()])
    } catch (error: any) {
      if (error instanceof TeamApiError && error.status === 0) {
        status.value = 'offline'
        errorMessage.value = error.message
        startPolling()
        return
      }
    }
    const shared = teamsStore.sharedTeams
    const lastTeamId = browserStorage.getString(LAST_TEAM_KEY)
    const target = shared.find((team) => team.id === lastTeamId) ?? shared[0]
    if (!target) {
      status.value = teamsStore.myPendingRequest ? 'awaiting-approval' : 'ready'
      if (status.value === 'awaiting-approval') startPolling()
      return
    }
    await openTeam(target.id)
  }

  function exitTeamScope() {
    isTeamScopeActive.value = false
    stopPolling()
    restoreLocalTemplates()
  }

  async function switchTeam(teamId: string) {
    await openTeam(teamId)
  }

  function setCurrentProject(projectId: string | null) {
    currentProjectId.value = projectId
    currentModule.value = 'all'
    if (context.value) {
      if (projectId === null) browserStorage.setString(lastProjectKey(context.value.teamId), '')
      else browserStorage.setString(lastProjectKey(context.value.teamId), projectId)
    }
  }

  function setCurrentModule(module: ProjectModuleView) {
    currentModule.value = module
  }

  const requireWriteContext = (options: { allowRotating?: boolean } = {}) => {
    if (!context.value || !teamMasterKey) throw new Error(t('team.workspaceNotOpen'))
    if (!options.allowRotating && status.value === 'rotating') throw new TeamApiError(t('team.rotatingTitle'), 409, 'TEAM_ROTATING')
    if (!canEdit.value) throw new TeamApiError(t('team.viewerCannotEdit'), 403, 'TEAM_READ_ONLY')
    return { ctx: context.value, key: teamMasterKey }
  }

  const encryptFor = async (kind: TeamRecordKind, recordId: string, projectId: string | null, revision: number, payload: unknown) => {
    const { ctx, key } = requireWriteContext()
    return teamCryptoService.encryptRecord(key, {
      teamId: ctx.teamId,
      vaultId: ctx.vaultId,
      recordId,
      kind,
      projectId,
      revision,
      keyVersion: ctx.keyVersion,
    }, payload)
  }

  const scrubConfigItem = (item: ConfigItem, projectId: string | null): ConfigItem => {
    const { lastAccessedAt: _dropped, ...rest } = item
    return {
      ...rest,
      workspaceId: teamWorkspaceId(projectId),
      projectId,
      updatedAt: now(),
    } as ConfigItem
  }

  async function saveConfig(item: ConfigItem, projectId: string | null): Promise<{ conflict: boolean }> {
    const { ctx } = requireWriteContext()
    const generation = openGeneration
    const scrubbed = scrubConfigItem(item, projectId)
    const expectedRevision = revisions.value[scrubbed.id] ?? 0
    const opSig = JSON.stringify({ projectId, name: scrubbed.name, fields: scrubbed.fields, notes: scrubbed.notes, status: scrubbed.status, tags: scrubbed.tags })
    isSaving.value = true
    try {
      const encrypted = await encryptFor('config', scrubbed.id, projectId, expectedRevision + 1, { item: scrubbed })
      const result = await teamWorkspaceService.putRecord(await getFreshToken(), ctx.teamId, scrubbed.id, {
        operationId: operationIdFor(scrubbed.id, expectedRevision, opSig),
        kind: 'config',
        projectId,
        expectedRevision,
        keyVersion: ctx.keyVersion,
        nonce: encrypted.nonce,
        ciphertext: encrypted.ciphertext,
      })
      clearPendingOperation(scrubbed.id, expectedRevision, opSig)
      if (!isCurrentGeneration(generation) || context.value?.teamId !== ctx.teamId) {
        return { conflict: false }
      }
      revisions.value[scrubbed.id] = result.revision
      advanceCursorAfterLocalWrite(result.changeSequence)
      upsertItemLocally(scrubbed)
      return { conflict: false }
    } catch (error: any) {
      if (isTeamApiError(error, 'REVISION_CONFLICT')) {
        clearPendingOperation(scrubbed.id, expectedRevision, opSig)
        conflict.value = { recordId: scrubbed.id, projectId, draft: scrubbed }
        return { conflict: true }
      }
      if (isTeamApiError(error, 'KEY_VERSION_CHANGED')) {
        await openTeam(ctx.teamId)
      }
      throw error
    } finally {
      isSaving.value = false
    }
  }

  async function createConfig(
    payload: Omit<ConfigItem, 'id' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'projectId'>,
    projectId: string | null = currentProjectId.value,
  ): Promise<ConfigItem> {
    const timestamp = now()
    const item: ConfigItem = {
      ...payload,
      id: generateId(),
      workspaceId: teamWorkspaceId(projectId),
      projectId,
      createdAt: timestamp,
      updatedAt: timestamp,
      lifecycleEvents: [
        ...(payload.lifecycleEvents || []),
        { id: generateId(), type: 'created' as const, timestamp },
      ],
    }
    const result = await saveConfig(item, projectId)
    if (result.conflict) throw new Error(t('team.conflictTitle'))
    return item
  }

  async function updateConfig(itemId: string, updates: Partial<ConfigItem>): Promise<{ conflict: boolean }> {
    const existing = findItem(itemId)
    if (!existing) throw new Error(t('team.itemNotFound'))
    return saveConfig({ ...existing, ...updates, id: existing.id }, existing.projectId)
  }

  async function deleteConfig(itemId: string) {
    const { ctx } = requireWriteContext()
    const generation = openGeneration
    const existing = revisions.value[itemId]
    if (existing === undefined) throw new Error(t('team.revisionUnavailable'))
    const result = await teamWorkspaceService.deleteRecord(await getFreshToken(), ctx.teamId, itemId, {
      operationId: operationIdFor(itemId, existing, 'delete'),
      expectedRevision: existing,
      keyVersion: ctx.keyVersion,
    })
    clearPendingOperation(itemId, existing, 'delete')
    if (!isCurrentGeneration(generation) || context.value?.teamId !== ctx.teamId) return
    revisions.value[itemId] = result.revision
    advanceCursorAfterLocalWrite(result.changeSequence)
    removeItemLocally(itemId)
  }

  async function moveConfig(itemId: string, targetProjectId: string | null) {
    const existing = findItem(itemId)
    if (!existing) throw new Error(t('team.itemNotFound'))
    return saveConfig(existing, targetProjectId)
  }

  async function cloneConfig(item: ConfigItem): Promise<ConfigItem> {
    const timestamp = now()
    const cloned: ConfigItem = {
      ...structuredClone(item),
      id: generateId(),
      workspaceId: teamWorkspaceId(item.projectId),
      createdAt: timestamp,
      updatedAt: timestamp,
      lifecycleEvents: [
        ...(item.lifecycleEvents || []),
        { id: generateId(), type: 'created' as const, timestamp },
      ],
    }
    const result = await saveConfig(cloned, item.projectId)
    if (result.conflict) throw new Error(t('team.conflictTitle'))
    return cloned
  }

  async function markConfigRotated(itemId: string, note = '') {
    const item = findItem(itemId)
    if (!item) throw new Error(t('team.itemNotFound'))
    const timestamp = now()
    const intervalDays = Number(item.rotationIntervalDays || 0)
    const updated: ConfigItem = {
      ...item,
      lastRotatedAt: timestamp,
      nextRotationAt: intervalDays > 0 ? timestamp + intervalDays * 24 * 60 * 60 * 1000 : undefined,
      status: item.expiresAt && item.expiresAt <= timestamp ? 'expired' : 'active',
      lifecycleEvents: [
        ...(item.lifecycleEvents || []),
        { id: generateId(), type: 'rotated' as const, timestamp, ...(note ? { note } : {}) },
      ],
    }
    return saveConfig(updated, item.projectId)
  }

  async function resolveConflictReload() {
    if (!conflict.value || !context.value) return
    const recordId = conflict.value.recordId
    conflict.value = null
    const result = await teamWorkspaceService.getRecord(await getFreshToken(), context.value.teamId, recordId)
    await applyRecord(result.record)
  }

  async function resolveConflictSaveAsNew() {
    if (!conflict.value) return
    const draft = conflict.value.draft
    conflict.value = null
    const cloned = await cloneConfig(draft)
    return cloned
  }

  async function saveProject(project: Project, expectedRevision: number) {
    const { ctx } = requireWriteContext()
    const generation = openGeneration
    const opSig = JSON.stringify({ name: project.name, archived: project.archived, notes: project.notes, tags: project.tags, affiliation: project.affiliation })
    try {
      const encrypted = await encryptFor('project', project.id, null, expectedRevision + 1, { project })
      const result = await teamWorkspaceService.putRecord(await getFreshToken(), ctx.teamId, project.id, {
        operationId: operationIdFor(project.id, expectedRevision, opSig),
        kind: 'project',
        projectId: null,
        expectedRevision,
        keyVersion: ctx.keyVersion,
        nonce: encrypted.nonce,
        ciphertext: encrypted.ciphertext,
      })
      clearPendingOperation(project.id, expectedRevision, opSig)
      if (!isCurrentGeneration(generation) || context.value?.teamId !== ctx.teamId) return project
      revisions.value[project.id] = result.revision
      advanceCursorAfterLocalWrite(result.changeSequence)
      const index = data.value.projects.findIndex((entry) => entry.id === project.id)
      if (index >= 0) data.value.projects[index] = project
      else data.value.projects.push(project)
      data.value.projectItems[project.id] ??= []
      return project
    } catch (error: any) {
      if (isTeamApiError(error, 'REVISION_CONFLICT')) {
        clearPendingOperation(project.id, expectedRevision, opSig)
        await refreshChanges()
      } else if (isTeamApiError(error, 'KEY_VERSION_CHANGED')) {
        await openTeam(ctx.teamId)
      }
      throw error
    }
  }

  async function createProject(name: string, options: Partial<Pick<Project, 'affiliation' | 'projectType' | 'tags' | 'notes'>> = {}): Promise<Project> {
    const timestamp = now()
    const project: Project = {
      id: generateId(),
      name,
      affiliation: options.affiliation ?? '',
      projectType: options.projectType ?? 'internal',
      tags: options.tags ?? [],
      ...(options.notes ? { notes: options.notes } : {}),
      archived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    await saveProject(project, 0)
    return project
  }

  async function updateProject(projectId: string, updates: Partial<Project>) {
    const existing = data.value.projects.find((project) => project.id === projectId)
    if (!existing) throw new Error(t('team.itemNotFound'))
    const expected = revisions.value[projectId] ?? 0
    await saveProject({ ...existing, ...updates, id: projectId, updatedAt: now() }, expected)
  }

  async function deleteProject(projectId: string) {
    const { ctx } = requireWriteContext()
    const records: BatchRecordPayload[] = []
    const configRecords = bucketFor(projectId)
    for (const item of configRecords) {
      const expected = revisions.value[item.id]
      if (expected === undefined) throw new Error(t('team.revisionUnavailable'))
      records.push({
        op: 'delete',
        recordId: item.id,
        expectedRevision: expected,
        keyVersion: ctx.keyVersion,
      })
    }
    const projectRevision = revisions.value[projectId]
    if (projectRevision === undefined) throw new Error(t('team.revisionUnavailable'))
    records.push({ op: 'delete', recordId: projectId, expectedRevision: projectRevision, keyVersion: ctx.keyVersion })

    const generation = openGeneration
    for (let offset = 0; offset < records.length; offset += 200) {
      const chunk = records.slice(offset, offset + 200)
      const opKey = `delete-project:${projectId}:${offset}`
      const result = await teamWorkspaceService.batchWrite(await getFreshToken(), ctx.teamId, {
        operationId: operationIdFor(opKey, projectRevision, String(chunk.length)),
        records: chunk,
      })
      clearPendingOperation(opKey, projectRevision, String(chunk.length))
      if (!isCurrentGeneration(generation) || context.value?.teamId !== ctx.teamId) return
      for (const applied of result.results) {
        revisions.value[applied.recordId] = applied.revision
        advanceCursorAfterLocalWrite(applied.changeSequence)
      }
    }
    data.value.projects = data.value.projects.filter((project) => project.id !== projectId)
    delete data.value.projectItems[projectId]
    if (currentProjectId.value === projectId) currentProjectId.value = null
  }

  async function saveTemplate(template: ConfigTemplateDefinition, expectedRevision: number) {
    const { ctx } = requireWriteContext()
    const opSig = JSON.stringify(template)
    try {
      const encrypted = await encryptFor('template', template.id, null, expectedRevision + 1, { template })
      const result = await teamWorkspaceService.putRecord(await getFreshToken(), ctx.teamId, template.id, {
        operationId: operationIdFor(template.id, expectedRevision, opSig),
        kind: 'template',
        projectId: null,
        expectedRevision,
        keyVersion: ctx.keyVersion,
        nonce: encrypted.nonce,
        ciphertext: encrypted.ciphertext,
      })
      clearPendingOperation(template.id, expectedRevision, opSig)
      revisions.value[template.id] = result.revision
      advanceCursorAfterLocalWrite(result.changeSequence)
      const index = data.value.customTemplates.findIndex((entry) => entry.id === template.id)
      if (index >= 0) data.value.customTemplates[index] = template
      else data.value.customTemplates.push(template)
      if (isTeamScopeActive.value) setCustomConfigTemplates(data.value.customTemplates)
      return template
    } catch (error: any) {
      if (isTeamApiError(error, 'REVISION_CONFLICT')) {
        clearPendingOperation(template.id, expectedRevision, opSig)
        await refreshChanges()
      } else if (isTeamApiError(error, 'KEY_VERSION_CHANGED')) {
        await openTeam(ctx.teamId)
      }
      throw error
    }
  }

  async function addCustomTemplate(template: Omit<ConfigTemplateDefinition, 'id' | 'source' | 'createdAt' | 'updatedAt'>) {
    const timestamp = now()
    const created: ConfigTemplateDefinition = {
      ...template,
      id: generateId(),
      source: 'custom',
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    await saveTemplate(created, 0)
    return created
  }

  async function updateCustomTemplate(templateId: string, updates: Partial<ConfigTemplateDefinition>) {
    const current = data.value.customTemplates.find((entry) => entry.id === templateId)
    if (!current) return null
    const expected = revisions.value[templateId] ?? 0
    const next: ConfigTemplateDefinition = {
      ...current,
      ...updates,
      id: current.id,
      source: 'custom',
      createdAt: current.createdAt,
      updatedAt: now(),
    }
    await saveTemplate(next, expected)
    return next
  }

  async function deleteCustomTemplate(templateId: string) {
    const { ctx } = requireWriteContext()
    const generation = openGeneration
    const expected = revisions.value[templateId]
    if (expected === undefined) throw new Error(t('team.revisionUnavailable'))
    const result = await teamWorkspaceService.deleteRecord(await getFreshToken(), ctx.teamId, templateId, {
      operationId: operationIdFor(templateId, expected, 'delete'),
      expectedRevision: expected,
      keyVersion: ctx.keyVersion,
    })
    clearPendingOperation(templateId, expected, 'delete')
    if (!isCurrentGeneration(generation) || context.value?.teamId !== ctx.teamId) return
    revisions.value[templateId] = result.revision
    advanceCursorAfterLocalWrite(result.changeSequence)
    data.value.customTemplates = data.value.customTemplates.filter((template) => template.id !== templateId)
    if (isTeamScopeActive.value) setCustomConfigTemplates(data.value.customTemplates)
  }

  /** 管理员审批时使用当前团队主密钥为申请人生成专属信封 */
  async function sealForMember(memberPublicKeyB64: string): Promise<TeamKeyEnvelopeInput> {
    if (!teamMasterKey) throw new Error(t('team.keyUnavailable'))
    return teamCryptoService.sealTeamKey(teamMasterKey, memberPublicKeyB64)
  }

  /**
   * 密钥轮换（规格 §11）：支持中断续传（从同管理员暂存信封恢复新密钥并跳过已重加密记录）与完整重启。
   */
  async function runKeyRotation(
    input?: string | { reason?: string; restart?: boolean },
  ): Promise<{ newRecoveryCode: string | null; keyVersion: number }> {
    const opts = typeof input === 'string' ? { reason: input } : (input ?? {})
    const { ctx } = requireWriteContext({ allowRotating: true })
    const token = await getFreshToken()
    const teamId = ctx.teamId
    const oldKeyVersion = ctx.keyVersion
    const accountId = accountStore.user?.id
    if (!accountId) throw new Error(t('team.loginRequired'))

    const memberKeyPair = await teamCryptoService.createMemberKeyPair(requireVaultMasterKey(), accountId, teamId)
    let newMasterKey: Uint8Array | null = null
    let recoverySeed: Uint8Array | null = null

    try {
      const existingRotation = await teamWorkspaceService.getRotation(token, teamId)
      const active = existingRotation.rotation
      let migratedIds = new Set<string>()
      let rotation

      if (
        active
        && active.status === 'in_progress'
        && active.fromKeyVersion === oldKeyVersion
        && !opts.restart
        && active.stagedEnvelope
        && active.stagedEnvelope.userId === accountId
      ) {
        // 中断恢复：解封暂存的同批次新密钥，跳过已提交的记录
        newMasterKey = await teamCryptoService.openTeamKeyEnvelope(memberKeyPair.privateKey, active.stagedEnvelope)
        migratedIds = new Set(active.migratedRecordIds ?? [])
        rotation = active
      } else {
        newMasterKey = await teamCryptoService.generateTeamMasterKey()
        const stagedEnvelope = await teamCryptoService.sealTeamKey(newMasterKey, memberKeyPair.publicKey)
        const needsRestart = Boolean(active && active.status === 'in_progress' && active.fromKeyVersion === oldKeyVersion)
        const rotationResult = await teamWorkspaceService.startRotation(token, teamId, {
          reason: opts.reason,
          stagedEnvelope,
          restart: opts.restart || needsRestart,
        })
        rotation = rotationResult.rotation
      }

      const newKeyVersion = rotation.toKeyVersion
      const { records } = await fetchAllPages(async (pageCursor, until) =>
        teamWorkspaceService.listRecords(await getFreshToken(), teamId, { cursor: pageCursor, until, limit: 200 }))
      const activeRecords = records.filter(
        (record) => !record.deleted && record.keyVersion === oldKeyVersion && !migratedIds.has(record.recordId),
      )

      const batchSize = 100
      for (let offset = 0; offset < activeRecords.length; offset += batchSize) {
        const slice = activeRecords.slice(offset, offset + batchSize)
        const prepared: Array<{ recordId: string; kind: string; projectId: string | null; expectedRevision: number; nonce: string; ciphertext: string }> = []
        for (const row of slice) {
          const plaintext = await teamCryptoService.decryptRecord<unknown>(teamMasterKey as Uint8Array, {
            teamId,
            vaultId: ctx.vaultId,
            recordId: row.recordId,
            kind: row.kind,
            projectId: row.projectId,
            revision: row.revision,
            keyVersion: row.keyVersion,
          }, row)
          const encrypted = await teamCryptoService.encryptRecord(newMasterKey, {
            teamId,
            vaultId: ctx.vaultId,
            recordId: row.recordId,
            kind: row.kind,
            projectId: row.projectId,
            revision: row.revision,
            keyVersion: newKeyVersion,
          }, plaintext)
          prepared.push({
            recordId: row.recordId,
            kind: row.kind,
            projectId: row.projectId,
            expectedRevision: row.revision,
            nonce: encrypted.nonce,
            ciphertext: encrypted.ciphertext,
          })
        }
        if (prepared.length > 0) {
          await teamWorkspaceService.submitRotationBatch(await getFreshToken(), teamId, {
            toKeyVersion: newKeyVersion,
            records: prepared,
          })
        }
      }

      const { useTeamsStore } = await import('@/stores/teams')
      const teamsStore = useTeamsStore()
      await teamsStore.loadMembers(teamId)
      const approvedMembers = teamsStore.members.filter((member) => member.keyApproved && member.publicKey)
      const envelopes: Array<{ userId: string } & TeamKeyEnvelopeInput> = []
      for (const member of approvedMembers) {
        const sealed = await teamCryptoService.sealTeamKey(newMasterKey, member.publicKey as string)
        envelopes.push({ userId: member.userId, ...sealed })
      }

      let recoveryEnvelope: TeamKeyEnvelopeInput
      let recoveryPublicKey: string | undefined
      let signPublicKey: string | null | undefined
      let newRecoveryCode: string | null = null
      try {
        const existing = await teamWorkspaceService.getRecoveryEnvelope(await getFreshToken(), teamId)
        recoveryPublicKey = existing.recoveryEnvelope.recoveryPublicKey
        signPublicKey = existing.recoveryEnvelope.signPublicKey
        recoveryEnvelope = await teamCryptoService.sealTeamKey(newMasterKey, recoveryPublicKey)
      } catch (error: any) {
        const notFound = error?.code === 'RECORD_NOT_FOUND'
          || error?.code === 'NOT_FOUND'
          || error?.status === 404
          || /not found/i.test(error?.message || '')
        if (!notFound) throw error
        const material = await generateRecoveryMaterial(newMasterKey)
        recoverySeed = material.seed
        recoveryEnvelope = material.envelope
        recoveryPublicKey = material.boxPublicKey
        signPublicKey = material.signPublicKey
        newRecoveryCode = material.code
      }

      await teamWorkspaceService.completeRotation(await getFreshToken(), teamId, {
        envelopes,
        recoveryEnvelope,
        recoveryPublicKey,
        signPublicKey,
      })

      if (context.value?.teamId === teamId) {
        await openTeam(teamId)
      }
      return { newRecoveryCode, keyVersion: newKeyVersion }
    } finally {
      memberKeyPair.privateKey.fill(0)
      newMasterKey?.fill(0)
      recoverySeed?.fill(0)
    }
  }

  /**
   * 为任意目标团队加密一批新记录（复制到团队）：不切换当前工作区，
   * 按目标团队 state 加载其密钥信封解密后立即加密并销毁临时密钥。
   */
  async function encryptBatchForTeam(
    teamId: string,
    prepared: Array<{ recordId: string; kind: TeamRecordKind; projectId: string | null; payload: unknown }>,
  ): Promise<BatchRecordPayload[]> {
    const token = await getFreshToken()
    const stateResult = await teamWorkspaceService.getState(token, teamId)
    const state = stateResult.state
    if (!state.keyApproved) {
      throw new TeamApiError(t('team.keyPending'), 403, 'KEY_APPROVAL_REQUIRED')
    }
    const targetKey = await loadMemberMasterKey(teamId)
    try {
      const records: BatchRecordPayload[] = []
      for (const entry of prepared) {
        const encrypted = await teamCryptoService.encryptRecord(targetKey, {
          teamId,
          vaultId: state.vaultId,
          recordId: entry.recordId,
          kind: entry.kind,
          projectId: entry.projectId,
          revision: 1,
          keyVersion: state.keyVersion,
        }, entry.payload)
        records.push({
          op: 'upsert',
          recordId: entry.recordId,
          kind: entry.kind,
          projectId: entry.projectId,
          expectedRevision: 0,
          keyVersion: state.keyVersion,
          nonce: encrypted.nonce,
          ciphertext: encrypted.ciphertext,
        } as BatchRecordPayload)
      }
      return records
    } finally {
      targetKey.fill(0)
    }
  }

  async function submitBatchToTeam(teamId: string, operationId: string, records: BatchRecordPayload[]) {
    return teamWorkspaceService.batchWrite(await getFreshToken(), teamId, { operationId, records })
  }

  /** 所有权接受：用当前团队主密钥生成新的恢复材料与恢复信封 */
  async function buildOwnershipAcceptance(teamId?: string) {
    if (!teamMasterKey) throw new Error(t('team.keyUnavailable'))
    if (teamId && context.value?.teamId !== teamId) {
      throw new Error(t('team.openTeamWorkspaceFirst'))
    }
    const material = await generateRecoveryMaterial(teamMasterKey)
    material.seed.fill(0)
    return {
      recoveryPublicKey: material.boxPublicKey,
      signPublicKey: material.signPublicKey,
      recoveryEnvelope: material.envelope,
      recoveryCode: material.code,
    }
  }

  /** 读取目标团队的项目与模板摘要（解密名称与模板定义），供复制前重名校验与模板去重 */
  async function loadTeamSummary(teamId: string): Promise<{ projects: Project[]; templates: ConfigTemplateDefinition[] }> {
    const token = await getFreshToken()
    const stateResult = await teamWorkspaceService.getState(token, teamId)
    const state = stateResult.state
    if (!state.keyApproved) {
      throw new TeamApiError(t('team.keyPending'), 403, 'KEY_APPROVAL_REQUIRED')
    }
    const key = await loadMemberMasterKey(teamId)
    try {
      const decryptKind = async <T>(kind: TeamRecordKind): Promise<T[]> => {
        const { records } = await fetchAllPages(async (pageCursor, until) =>
          teamWorkspaceService.listRecords(await getFreshToken(), teamId, { cursor: pageCursor, until, kind, limit: 200 }))
        const payloads: T[] = []
        for (const row of records) {
          if (row.deleted) continue
          payloads.push(await teamCryptoService.decryptRecord<T>(key, {
            teamId,
            vaultId: state.vaultId,
            recordId: row.recordId,
            kind: row.kind,
            projectId: row.projectId,
            revision: row.revision,
            keyVersion: row.keyVersion,
          }, row))
        }
        return payloads
      }
      const projectPayloads = await decryptKind<{ project: Project }>('project')
      const templatePayloads = await decryptKind<{ template: ConfigTemplateDefinition }>('template')
      return {
        projects: projectPayloads.map((payload) => payload.project),
        templates: templatePayloads.map((payload) => payload.template),
      }
    } finally {
      key.fill(0)
    }
  }

  /** 所有者重置团队恢复码：生成新恢复材料并更新服务端恢复信封 */
  async function resetRecoveryCode(): Promise<string> {
    if (!teamMasterKey) throw new Error(t('team.keyUnavailable'))
    if (!context.value) throw new Error(t('team.selectTeamFirst'))
    const material = await generateRecoveryMaterial(teamMasterKey)
    try {
      await teamWorkspaceService.putRecoveryEnvelope(await getFreshToken(), context.value.teamId, {
        recoveryPublicKey: material.boxPublicKey,
        signPublicKey: material.signPublicKey,
        envelope: material.envelope,
      })
      return material.code
    } finally {
      material.seed.fill(0)
    }
  }

  /** 团队恢复码恢复（规格 §9.2）：验签 → 解信封 → 新成员密钥重新授权 → 轮换恢复码 */
  async function recoverWithCode(code: string, explicitTeamId?: string): Promise<{ pendingApproval: boolean; newRecoveryCode: string | null }> {
    const { useTeamsStore } = await import('@/stores/teams')
    const teamsStore = useTeamsStore()
    const teamId = explicitTeamId ?? context.value?.teamId ?? teamsStore.selectedTeamId
    if (!teamId) throw new Error(t('team.selectTeamFirst'))
    const token = await getFreshToken()
    const recovery = await teamWorkspaceService.getRecoveryEnvelope(token, teamId)
    const { teamMasterKey: recoveredKey, seed } = await openRecoveryEnvelope(code, recovery.recoveryEnvelope)
    let keyPair: Awaited<ReturnType<typeof teamCryptoService.createMemberKeyPair>> | null = null
    try {
      const challenge = await teamWorkspaceService.createRecoveryChallenge(token, teamId)
      const signature = await signRecoveryChallenge(seed, challenge.nonce)
      await teamWorkspaceService.confirmRecovery(await getFreshToken(), teamId, {
        challengeId: challenge.challengeId,
        nonce: challenge.nonce,
        signature,
      })

      const accountId = accountStore.user?.id
      if (!accountId) throw new Error(t('team.loginRequired'))
      keyPair = await teamCryptoService.createMemberKeyPair(requireVaultMasterKey(), accountId, teamId)
      const requestResult = await teamWorkspaceService.requestReauthorization(await getFreshToken(), teamId, {
        publicKey: keyPair.publicKey,
        keyFingerprint: keyPair.keyFingerprint,
      })

      const teamRole = role.value ?? teamsStore.sharedTeams.find((entry) => entry.id === teamId)?.role ?? null
      const isManager = teamRole === 'owner' || teamRole === 'admin'
      let pendingApproval = true
      let newRecoveryCode: string | null = null
      if (isManager) {
        const envelope = await teamCryptoService.sealTeamKey(recoveredKey, keyPair.publicKey)
        await teamWorkspaceService.approveJoinRequest(await getFreshToken(), teamId, requestResult.request.id, envelope)
        pendingApproval = false
        if (teamRole === 'owner') {
          // 撤销旧 Vault 持有过的团队密钥：重新加载恢复后的密钥 → 轮换主密钥 → 轮换恢复码（规格 §9.2）
          await openTeam(teamId)
          const rotated = await runKeyRotation({ reason: 'recovery', restart: true })
          newRecoveryCode = rotated.newRecoveryCode ?? await resetRecoveryCode()
        }
      }
      if (!pendingApproval) await openTeam(teamId)
      return { pendingApproval, newRecoveryCode }
    } finally {
      recoveredKey.fill(0)
      seed.fill(0)
      keyPair?.privateKey.fill(0)
    }
  }

  return {
    isTeamScopeActive,
    context,
    data,
    revisions,
    cursor,
    status,
    errorMessage,
    conflict,
    currentProjectId,
    currentModule,
    isSaving,
    role,
    canEdit,
    canManage,
    isViewer,
    currentItems,
    allItems,
    stats,
    enterTeamScope,
    exitTeamScope,
    switchTeam,
    openTeam,
    refreshChanges,
    clearAll,
    setCurrentProject,
    setCurrentModule,
    findItem,
    createConfig,
    updateConfig,
    deleteConfig,
    moveConfig,
    cloneConfig,
    markConfigRotated,
    saveConfig,
    resolveConflictReload,
    resolveConflictSaveAsNew,
    createProject,
    updateProject,
    deleteProject,
    addCustomTemplate,
    updateCustomTemplate,
    deleteCustomTemplate,
    sealForMember,
    loadTeamSummary,
    encryptBatchForTeam,
    submitBatchToTeam,
    buildOwnershipAcceptance,
    resetRecoveryCode,
    runKeyRotation,
    recoverWithCode,
  }
})
