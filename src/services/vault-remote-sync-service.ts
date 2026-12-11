import { reactive } from 'vue'
import { host } from '@/platform/host'
import { criticalOperationService } from '@/services/critical-operation-service'
import { cryptoService } from '@/utils/crypto'
import type {
  LocalSyncFlushMode,
  LocalSyncFileState,
  LocalSyncOutboxInput,
  LocalSyncOutboxItem,
  LocalSyncState,
  ManifestAssetEntry,
  ManifestDocEntryV2,
  ManifestNodeShape,
  ManifestV2,
  RemoteSyncConflictEntry,
  RemoteSyncStatusEntry,
  VaultState,
} from '@/services/vault-types'
import { VAULT_DOC_INDEX_FILE, docMetaPath } from '@/services/vault-paths'
import type { S3DownloadFileResult } from '@/platform/host/types'
import type { S3Config } from '@/stores/settings'
import type { AccountVaultTransport } from '@/services/account-vault-transport'
import { threeWayMerge } from '@/services/three-way-merge-service'

interface VaultRemoteSyncServiceOptions {
  state: VaultState
  ensureDocRevision: (entry: { revision: number; lastSyncedRevision?: number }) => number
  getS3Config: () => S3Config
  isRemoteSyncActive: () => boolean
  buildS3ObjectKey: (relativePath: string) => string
  accountTransport?: AccountVaultTransport
  canWriteRemoteSync?: () => boolean
  serializeManifest: () => Promise<string>
  parseManifestBase64: (base64: string) => Promise<{ manifest: ManifestV2; docsFromIndex: boolean }>
  parseDocIndexBase64: (base64: string) => Promise<Record<string, ManifestDocEntryV2>>
  parseDocMetaBase64: (base64: string) => Promise<ManifestDocEntryV2 | null>
  writeDocMetaFile: (docId: string) => Promise<void>
  flushManifestIndex: () => Promise<void>
  downloadVaultFile: (relativePath: string) => Promise<boolean>
  refreshVaultConfig: () => Promise<void>
  loadManifest: () => Promise<void>
  saveManifest: (options?: { queueRemote?: boolean; flushIndex?: boolean }) => Promise<void>
  markManifestDirty: () => void
  markDocEntryDirty: (docId: string) => void
  markDocIndexDirty: () => void
  readDocumentContent: (docId: string) => Promise<string>
  writeDocumentContent: (
    docId: string,
    title: string,
    content: string,
    options?: { queueRemote?: boolean; parentRevisionId?: string }
  ) => Promise<void>
  shouldDeferFlush?: () => boolean
  requireNativeHost: () => {
    vaultExists: (relativePath: string) => Promise<boolean>
    vaultReadText: (relativePath: string) => Promise<string>
    vaultReadBinaryBase64: (relativePath: string) => Promise<string>
    vaultWriteText: (relativePath: string, content: string) => Promise<void>
    vaultWriteBinaryBase64: (relativePath: string, base64: string) => Promise<void>
    vaultDelete: (relativePath: string) => Promise<void>
    vaultMkdir: (relativePath: string) => Promise<void>
  }
  docKeyCache: Map<string, Uint8Array>
  hashContent: (content: string) => Promise<string>
  markLocalWrite?: (relativePath: string) => void
}

export interface FullRemoteSyncProgress {
  phase: 'preparing' | 'uploading' | 'downloading' | 'finalizing'
  current: number
  total: number
  path: string
}

type FullRemoteSyncProgressHandler = (progress: FullRemoteSyncProgress) => void

const zeroBytes = (bytes?: Uint8Array | null) => {
  bytes?.fill(0)
}

const REMOTE_SYNC_RETRY_BASE_MS = 1000
const REMOTE_SYNC_RETRY_MAX_MS = 30_000

export const computeRemoteSyncRetryDelayMs = (attempt: number) => {
  const safeAttempt = Math.max(1, Math.floor(attempt))
  return Math.min(
    REMOTE_SYNC_RETRY_BASE_MS * Math.pow(2, safeAttempt - 1),
    REMOTE_SYNC_RETRY_MAX_MS,
  )
}

const deleteCachedKey = (cache: Map<string, Uint8Array>, key: string) => {
  zeroBytes(cache.get(key))
  cache.delete(key)
}

export const createVaultRemoteSyncService = ({
  state,
  ensureDocRevision,
  getS3Config,
  isRemoteSyncActive,
  buildS3ObjectKey,
  accountTransport,
  canWriteRemoteSync = () => true,
  serializeManifest,
  parseManifestBase64,
  parseDocIndexBase64,
  parseDocMetaBase64,
  writeDocMetaFile,
  flushManifestIndex,
  downloadVaultFile,
  refreshVaultConfig,
  loadManifest,
  saveManifest,
  markManifestDirty,
  markDocEntryDirty,
  markDocIndexDirty,
  readDocumentContent,
  writeDocumentContent,
  shouldDeferFlush = () => false,
  requireNativeHost,
  docKeyCache,
  hashContent,
  markLocalWrite,
}: VaultRemoteSyncServiceOptions) => {
  const remoteSyncStatus = reactive<Record<string, RemoteSyncStatusEntry>>({})
  const remoteSyncConflicts = reactive<Record<string, RemoteSyncConflictEntry>>({})
  let isFlushingOutbox = false
  let remoteSyncRetryTimer: ReturnType<typeof setTimeout> | null = null
  let remoteSyncRetryAttempt = 0
  let localSyncStatePromise: Promise<LocalSyncState> | null = null
  let pendingLegacyLocalSyncStateCleanup = false
  let lastUploadedManifestBase64: string | null = null
  let lastUploadedDocIndexBase64: string | null = null
  let debounceFlushTimer: ReturnType<typeof setTimeout> | null = null
  let outboxWritePromise: Promise<void> = Promise.resolve()
  let syncStateWritePromise: Promise<void> = Promise.resolve()
  const textEncoder = new TextEncoder()
  const textDecoder = new TextDecoder()
  const auxiliarySyncFiles = [
    'dev-workspace/meta.json',
    'dev-workspace/workspace.enc',
  ]

  const bytesToBase64 = (bytes: Uint8Array) => {
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
  }

  const base64ToBytes = (base64: string) => {
    const binary = atob(base64)
    return Uint8Array.from(binary, (char) => char.charCodeAt(0))
  }

  const getVaultId = () => state.vaultConfig?.vaultId || 'unknown'

  // Account-bound team vaults sync through the account server; the BYO-S3
  // branch below stays for unbound personal vaults. Bound wins, never both.
  const getAccountBinding = () => {
    const sharing = state.vaultConfig?.sharing
    if (!accountTransport || !state.vaultConfig || sharing?.mode !== 'team' || !sharing.teamId) return null
    return { teamId: sharing.teamId, vaultId: state.vaultConfig.vaultId }
  }

  const getLocalSyncStateKey = () => `nokuo-local-sync-state:${getVaultId()}`
  const getLegacyLocalSyncStateKey = () => `melon-local-sync-state:${getVaultId()}`

  const createLocalSyncState = (): LocalSyncState => ({
    version: 1,
    vaultId: getVaultId(),
    deviceId: state.manifest?.deviceId || crypto.randomUUID(),
    lastPulledAt: 0,
    lastPushedAt: 0,
    docs: {},
    files: {},
    outbox: [],
  })

  // 本地同步状态只应保留「还没同步完」的部分：
  // 已同步文档的明文基线、已清理文档的残留条目都会让状态文件无限增长。
  const compactLocalSyncState = (localState: LocalSyncState) => {
    const pendingDocIds = new Set(
      (localState.outbox || [])
        .map((item) => item.docId)
        .filter((docId): docId is string => Boolean(docId)),
    )

    for (const [docId, docState] of Object.entries(localState.docs || {})) {
      if (state.manifest && !state.manifest.docs[docId]) {
        delete localState.docs[docId]
        continue
      }
      if (!docState.dirty && !pendingDocIds.has(docId)) {
        // 干净文档的 base 就是磁盘上的当前正文，需要时重新读取即可。
        delete docState.baseContent
      }
    }

    const pendingPaths = new Set((localState.outbox || []).map((item) => item.relativePath))
    for (const [relativePath, fileState] of Object.entries(localState.files || {})) {
      if (!fileState.dirty && !pendingPaths.has(relativePath)) {
        delete localState.files[relativePath]
      }
    }
  }

  const loadLocalSyncState = async () => {
    if (!localSyncStatePromise) {
      localSyncStatePromise = (async () => {
        const fromBlob = await host.storage.getBlobValue(getLocalSyncStateKey())
        const legacyStored = fromBlob
          ? null
          : await host.storage.getValue(getLocalSyncStateKey())
            || await host.storage.getValue(getLegacyLocalSyncStateKey())
        if (!fromBlob && legacyStored) {
          pendingLegacyLocalSyncStateCleanup = true
        }
        const stored = fromBlob || legacyStored
        const saved = stored?.encrypted && stored?.payload && state.masterKey
          ? JSON.parse(textDecoder.decode(await cryptoService.decryptBytes(base64ToBytes(stored.payload), state.masterKey)))
          : stored

        if (saved && saved.version === 1 && saved.vaultId === getVaultId()) {
          return {
          ...createLocalSyncState(),
          ...saved,
          docs: saved.docs || {},
          files: saved.files || {},
          outbox: Array.isArray(saved.outbox) ? saved.outbox : [],
        } as LocalSyncState
        }
        return createLocalSyncState()
      })()
    }

    return localSyncStatePromise
  }

  const persistLocalSyncState = async (nextState?: LocalSyncState) => {
    const localState = nextState || await loadLocalSyncState()
    compactLocalSyncState(localState)
    const snapshot = JSON.stringify(localState)
    const storageKey = getLocalSyncStateKey()
    const legacyKey = getLegacyLocalSyncStateKey()
    const masterKey = state.masterKey ? new Uint8Array(state.masterKey) : null
    const cleanLegacy = pendingLegacyLocalSyncStateCleanup
    const write = syncStateWritePromise.catch(() => undefined).then(async () => {
      try {
        if (!masterKey) {
          await host.storage.setBlobValue(storageKey, JSON.parse(snapshot))
          return
        }
        const encrypted = await cryptoService.encryptBytes(textEncoder.encode(snapshot), masterKey)
        await host.storage.setBlobValue(storageKey, {
          version: 1,
          vaultId: localState.vaultId,
          encrypted: true,
          payload: bytesToBase64(encrypted),
        })
        if (cleanLegacy) {
          await host.storage.setValue(storageKey, null).catch(() => undefined)
          await host.storage.setValue(legacyKey, null).catch(() => undefined)
          if (getLocalSyncStateKey() === storageKey) pendingLegacyLocalSyncStateCleanup = false
        }
      } finally {
        masterKey?.fill(0)
      }
    })
    syncStateWritePromise = write
    await write
  }

  const waitForPendingOutboxWrites = async () => {
    await outboxWritePromise.catch(() => undefined)
  }

  const waitForActiveFlushToSettle = async () => {
    while (isFlushingOutbox) {
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
  }

  const clearRemoteSyncRetryTimer = () => {
    if (remoteSyncRetryTimer) {
      clearTimeout(remoteSyncRetryTimer)
      remoteSyncRetryTimer = null
    }
  }

  const resetRemoteSyncRetryBackoff = () => {
    remoteSyncRetryAttempt = 0
    clearRemoteSyncRetryTimer()
  }

  const scheduleRemoteSyncRetry = (reason: string) => {
    if (!isRemoteSyncActive()) return
    if (remoteSyncRetryTimer) return

    remoteSyncRetryAttempt += 1
    const delay = computeRemoteSyncRetryDelayMs(remoteSyncRetryAttempt)

    remoteSyncRetryTimer = setTimeout(() => {
      remoteSyncRetryTimer = null
      void flushOutbox().catch((error) => console.warn(`[S3 Sync] Retry flush failed (${reason})`, error))
    }, delay)
  }

  // 只有所有文档 revision 都确认已上传后，才发布 manifest，避免云端指向尚未上传的正文版本。
  const canPublishCurrentManifest = (localState: LocalSyncState) => {
    if (!state.manifest) return false

    return Object.entries(state.manifest.docs || {}).every(([docId, entry]) => {
      const docState = localState.docs[docId]
      if (docState?.dirty) return false
      if (docState?.baseRevisionId) {
        return docState.baseRevisionId === entry.revisionId
      }

      return entry.lastSyncedRevision !== undefined && entry.lastSyncedRevision >= entry.revision
    })
  }

  const resetLocalSyncStateCache = () => {
    localSyncStatePromise = null
    pendingLegacyLocalSyncStateCleanup = false
    lastUploadedManifestBase64 = null
    lastUploadedDocIndexBase64 = null
  }

  const getRemoteSyncStatusEntry = (relativePath: string) => {
    if (!remoteSyncStatus[relativePath]) {
      remoteSyncStatus[relativePath] = { state: 'idle' }
    }
    return remoteSyncStatus[relativePath]
  }

  const updateRemoteSyncStatus = (relativePath: string, patch: Partial<RemoteSyncStatusEntry>) => {
    Object.assign(getRemoteSyncStatusEntry(relativePath), patch)
  }

  const textToBase64 = (value: string) => {
    const bytes = textEncoder.encode(value)
    let binary = ''
    for (const byte of bytes) {
      binary += String.fromCharCode(byte)
    }
    return btoa(binary)
  }

  const base64ToText = (value: string) => {
    return textDecoder.decode(base64ToBytes(value))
  }

  const downloadS3Object = async (key: string): Promise<S3DownloadFileResult> => {
    const binding = getAccountBinding()
    if (binding && accountTransport) {
      const prefix = `${state.vaultConfig?.sharing?.storagePrefix || `teams/${binding.teamId}/vaults/${binding.vaultId}`}/`
      const relativePath = key.startsWith(prefix) ? key.slice(prefix.length) : key
      const result = await accountTransport.get(binding.teamId, binding.vaultId, relativePath)
      return {
        success: result.success,
        base64: result.base64 || '',
        ...(result.error ? { message: result.error } : {}),
      }
    }
    const config = getS3Config()
    return host.s3.downloadFile(key, JSON.parse(JSON.stringify(config)))
  }

  const uploadToS3Now = async (relativePath: string, base64Data: string) => {
    if (!isRemoteSyncActive() || !canWriteRemoteSync()) return false

    const binding = getAccountBinding()
    if (binding && accountTransport) {
      await accountTransport.put(binding.teamId, binding.vaultId, relativePath, base64Data)
      return true
    }

    const config = getS3Config()
    const key = buildS3ObjectKey(relativePath)
    await host.s3.upload({
      name: relativePath,
      type: 'application/octet-stream',
      buffer: Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)).buffer,
      key,
    }, JSON.parse(JSON.stringify(config)))
    return true
  }

  // manifest 是整个库的元数据，重复上传成本高；内容没变时跳过。
  const uploadManifestIfChanged = async () => {
    const manifestBase64 = await serializeManifest()
    if (manifestBase64 === lastUploadedManifestBase64) return
    if (await uploadToS3Now('manifest.enc', manifestBase64)) {
      lastUploadedManifestBase64 = manifestBase64
    }
  }

  const uploadDocIndexIfChanged = async () => {
    const api = requireNativeHost()
    if (!await api.vaultExists(VAULT_DOC_INDEX_FILE)) return
    const indexBase64 = await api.vaultReadBinaryBase64(VAULT_DOC_INDEX_FILE)
    if (indexBase64 === lastUploadedDocIndexBase64) return
    if (await uploadToS3Now(VAULT_DOC_INDEX_FILE, indexBase64)) {
      lastUploadedDocIndexBase64 = indexBase64
    }
  }

  const deleteFromS3Now = async (relativePath: string) => {
    if (!isRemoteSyncActive() || !canWriteRemoteSync()) return
    const binding = getAccountBinding()
    if (binding && accountTransport) {
      await accountTransport.delete(binding.teamId, binding.vaultId, relativePath)
      return
    }
    const config = getS3Config()
    await host.s3.deleteFile(buildS3ObjectKey(relativePath), JSON.parse(JSON.stringify(config)))
  }

  const readRemoteDocIndex = async (): Promise<Record<string, ManifestDocEntryV2> | null> => {
    try {
      const result = await downloadS3Object(buildS3ObjectKey(VAULT_DOC_INDEX_FILE))
      if (!result.success || !result.base64) return null
      return await parseDocIndexBase64(result.base64)
    } catch (error) {
      console.warn('[S3 Sync] Failed to read remote document index', error)
      return null
    }
  }

  const readRemoteDocEntry = async (docId: string): Promise<ManifestDocEntryV2 | null> => {
    try {
      const result = await downloadS3Object(buildS3ObjectKey(docMetaPath(docId)))
      if (result.success && result.base64) {
        const entry = await parseDocMetaBase64(result.base64)
        if (entry) return entry
      }
    } catch (error) {
      console.warn('[S3 Sync] Failed to read remote document metadata', error)
    }

    const index = await readRemoteDocIndex()
    if (index) return index[docId] || null

    // 兼容尚未升级到拆分布局的远端：文档条目还在 manifest.enc 里。
    try {
      const legacy = await downloadS3Object(buildS3ObjectKey('manifest.enc'))
      if (legacy.success && legacy.base64) {
        const parsed = await parseManifestBase64(legacy.base64)
        if (!parsed.docsFromIndex) {
          return parsed.manifest.docs[docId] || null
        }
      }
    } catch (error) {
      console.warn('[S3 Sync] Failed to read legacy remote manifest', error)
    }
    return null
  }

  const readRemoteManifest = async (): Promise<ManifestV2 | null> => {
    if (!state.isUnlocked || !state.vaultConfig || !isRemoteSyncActive()) return null

    try {
      const result = await downloadS3Object(buildS3ObjectKey('manifest.enc'))
      if (!result.success || !result.base64) return null
      const parsed = await parseManifestBase64(result.base64)
      if (parsed.docsFromIndex) {
        const docs = await readRemoteDocIndex()
        // 索引读不到时不能当成「远端没有文档」，否则 pull 会误删本地条目。
        if (!docs) return null
        parsed.manifest.docs = docs
      }
      return parsed.manifest
    } catch (error) {
      console.warn('[S3 Sync] Failed to read remote manifest', error)
      return null
    }
  }

  const recordRemoteConflict = (
    docId: string,
    relativePath: string,
    localRevision: number | string,
    remoteRevision: number | string,
    localContent = '',
    remoteContent = '',
    reason?: string,
  ) => {
    remoteSyncConflicts[docId] = {
      docId,
      relativePath,
      localRevision,
      remoteRevision,
      localContent,
      remoteContent,
      detectedAt: Date.now(),
      reason: reason || `Conflict on ${relativePath}: remote revision ${remoteRevision} differs from local revision ${localRevision}`,
    }
  }

  const cloneManifest = (manifest: ManifestV2): ManifestV2 => JSON.parse(JSON.stringify(manifest))

  const ensureParentDirectory = async (relativePath: string) => {
    const parts = relativePath.split(/[\\/]/)
    if (parts.length <= 1) return
    const dir = parts.slice(0, -1).join('/')
    if (dir) {
      await requireNativeHost().vaultMkdir(dir)
    }
  }

  const applyNodesMerge = (
    localNodes: ManifestNodeShape[] = [],
    remoteNodes: ManifestNodeShape[] = [],
    dirtyDocIds: Set<string>,
    baseNodes?: ManifestNodeShape[],
  ) => {
    const cloneNodes = (nodes: ManifestNodeShape[]) => JSON.parse(JSON.stringify(nodes || [])) as ManifestNodeShape[]

    // 无基线（旧同步状态）：保持原行为——本地树优先，只追加远端新增节点。
    if (!baseNodes) {
      const merged = cloneNodes(localNodes)
      const localIds = new Set(merged.map((node) => node?.id).filter(Boolean))
      for (const remoteNode of remoteNodes || []) {
        const nodeId = remoteNode?.id
        if (!nodeId || localIds.has(nodeId) || dirtyDocIds.has(nodeId)) continue
        merged.push(remoteNode)
      }
      return merged
    }

    // 三方合并：本地未改的节点采用远端版本（含删除与改名/移动）；
    // 本地新增、本地删除过的节点不因远端残留而复活；双方都改时本地优先。
    const baseById = new Map(baseNodes.map((node) => [node?.id, node] as const))
    const remoteById = new Map((remoteNodes || []).map((node) => [node?.id, node] as const))
    const merged: ManifestNodeShape[] = []

    for (const localNode of cloneNodes(localNodes)) {
      const nodeId = localNode?.id
      if (!nodeId || dirtyDocIds.has(nodeId)) {
        merged.push(localNode)
        continue
      }
      const baseNode = baseById.get(nodeId)
      const remoteNode = remoteById.get(nodeId)
      if (!remoteNode) {
        const locallyChanged = !baseNode || JSON.stringify(baseNode) !== JSON.stringify(localNode)
        if (locallyChanged) merged.push(localNode)
        continue
      }
      // 基线里有且本地未改 → 采用远端版本（远端改名/移动/删除生效）；
      // 基线里没有（本地新建或刚同步的）或本地改过 → 本地优先。
      if (baseNode && JSON.stringify(baseNode) === JSON.stringify(localNode)) {
        merged.push(remoteNode)
      } else {
        merged.push(localNode)
      }
    }

    const localIds = new Set((localNodes || []).map((node) => node?.id).filter(Boolean))
    for (const remoteNode of remoteNodes || []) {
      const nodeId = remoteNode?.id
      if (!nodeId || localIds.has(nodeId) || dirtyDocIds.has(nodeId)) continue
      // 基线里有、本地没有 = 本地删过，不能被远端残留节点复活。
      if (baseById.has(nodeId)) continue
      merged.push(remoteNode)
    }
    return merged
  }

  const applyAssetsMerge = (localAssets: Record<string, any> = {}, remoteAssets: Record<string, any> = {}) => {
    return {
      ...remoteAssets,
      ...localAssets,
    }
  }

  const clearDocOutbox = (localState: LocalSyncState, docId: string) => {
    localState.outbox = localState.outbox.filter((item) => item.docId !== docId)
  }

  const hasQueuedPathChange = (localState: LocalSyncState, relativePath: string) => {
    return localState.outbox.some((item) => item.relativePath === relativePath)
  }

  const hasAnyPendingLocalChange = (localState: LocalSyncState) => {
    return (
      localState.outbox.length > 0 ||
      Object.values(localState.docs).some((doc) => doc.dirty) ||
      Object.values(localState.files || {}).some((file) => file.dirty)
    )
  }

  const readLocalTextFile = async (relativePath: string) => {
    try {
      return await requireNativeHost().vaultReadText(relativePath)
    } catch {
      return null
    }
  }

  const updateCleanFileState = (
    localState: LocalSyncState,
    relativePath: string,
    hash: string,
    patch: Partial<LocalSyncFileState> = {},
  ) => {
    localState.files[relativePath] = {
      baseContentHash: hash,
      localContentHash: hash,
      dirty: false,
      lastSyncedAt: Date.now(),
      ...patch,
    }
  }

  const downloadRemoteDocBase64 = async (relativePath: string) => {
    const result = await downloadS3Object(buildS3ObjectKey(relativePath))
    if (!result.success || !result.base64) {
      throw new Error(`Failed to download remote document: ${relativePath}`)
    }
    return result.base64
  }

  const readRemoteDocumentContentFromBase64 = async (
    remoteEntry: ManifestV2['docs'][string],
    base64: string,
  ) => {
    if (!state.masterKey) throw new Error('Vault is locked')
    const docKey = await cryptoService.decryptBytes(base64ToBytes(remoteEntry.docKeyEnc), state.masterKey)
    try {
      const decrypted = await cryptoService.decryptBytes(base64ToBytes(base64), docKey)
      const json = JSON.parse(textDecoder.decode(decrypted)) as { content?: string }
      return typeof json?.content === 'string' ? json.content : ''
    } finally {
      zeroBytes(docKey)
    }
  }

  const stageRemoteDocument = async (docId: string, remoteEntry: ManifestV2['docs'][string]) => {
    if (remoteEntry.deleted) {
      return {
        docId,
        remoteEntry,
        base64: '',
        content: '',
      }
    }

    const base64 = await downloadRemoteDocBase64(remoteEntry.file)
    const content = await readRemoteDocumentContentFromBase64(remoteEntry, base64)
    return {
      docId,
      remoteEntry,
      base64,
      content,
    }
  }

  const uploadVersionSnapshot = async (relativePath: string, revisionId: string | undefined, base64Data: string) => {
    if (!revisionId || !relativePath.startsWith('docs/')) return
    const docId = relativePath.replace(/^docs\/d_/, '').replace(/\.enc$/, '')
    const safeRevisionId = revisionId.replace(/[\\/:\s]/g, '_')
    await uploadToS3Now(`versions/docs/${docId}/${safeRevisionId}.enc`, base64Data)
  }

  const scheduleFlushOutbox = () => {
    if (debounceFlushTimer) clearTimeout(debounceFlushTimer)
    debounceFlushTimer = setTimeout(() => {
      debounceFlushTimer = null
      void flushOutbox().catch((error) => console.warn('[S3 Sync] Debounced flush failed', error))
    }, 1200)
  }

  const flushOutbox = async () => {
    if (isFlushingOutbox) {
      await waitForActiveFlushToSettle()
      return
    }
    if (!isRemoteSyncActive()) return

    if (shouldDeferFlush()) {
      scheduleRemoteSyncRetry('deferred')
      return
    }

    if (criticalOperationService.isActive.value) {
      scheduleRemoteSyncRetry('critical-operation')
      return
    }

    isFlushingOutbox = true
    let stoppedByError = false
    let hasDeferredConflicts = false

    try {
      await waitForPendingOutboxWrites()
      const localState = await loadLocalSyncState()
      // 冲突项留在持久化队列中，仅在本轮跳过。
      const deferredDocIds = new Set<string>()
      const deferredPaths = new Set<string>()

      while (isRemoteSyncActive()) {
        const operation = localState.outbox.find((item) => !hasDeferredConflicts || (
          item.kind !== 'sync-manifest'
          && item.kind !== 'sync-doc-index'
          && !(item.docId && deferredDocIds.has(item.docId))
          && !deferredPaths.has(item.relativePath)
        ))
        if (!operation) break

        updateRemoteSyncStatus(operation.relativePath, {
          state: 'syncing',
          lastError: undefined,
        })

        try {
          if (operation.kind === 'upload') {
            const base64Data = operation.base64Data || await requireNativeHost().vaultReadBinaryBase64(operation.relativePath)
            if (!base64Data) {
              throw new Error(`Missing payload for ${operation.relativePath}`)
            }

            if (operation.docId) {
              const localEntry = state.manifest?.docs[operation.docId]
              const baseRevisionId = operation.baseRevisionId || localState.docs[operation.docId]?.baseRevisionId
              const remoteEntry = await readRemoteDocEntry(operation.docId)
              const remoteRevisionId = remoteEntry?.revisionId
              const expectedRemoteRevisionIds = new Set(
                [
                  baseRevisionId,
                  localEntry?.parentRevisionId,
                  operation.revisionId,
                ].filter(Boolean) as string[],
              )

              if (remoteRevisionId && expectedRemoteRevisionIds.size > 0 && !expectedRemoteRevisionIds.has(remoteRevisionId)) {
                const localContent = operation.content || await readDocumentContent(operation.docId)
                const remoteContent = remoteEntry ? (await stageRemoteDocument(operation.docId, remoteEntry)).content : ''
                recordRemoteConflict(
                  operation.docId,
                  operation.relativePath,
                  operation.revisionId || operation.revision || 'local',
                  remoteRevisionId,
                  localContent,
                  remoteContent,
                  'Remote changed before local upload could be flushed',
                )
                updateRemoteSyncStatus(operation.relativePath, {
                  state: 'error',
                  lastError: `Remote conflict detected for ${operation.relativePath}: remote revision ${remoteRevisionId}, local base ${baseRevisionId}`,
                })
                deferredDocIds.add(operation.docId)
                deferredPaths.add(operation.relativePath)
                hasDeferredConflicts = true
                continue
              }

              if (localEntry) {
                await uploadVersionSnapshot(operation.relativePath, operation.revisionId || localEntry.revisionId, base64Data)
              }
            }

            await uploadToS3Now(operation.relativePath, base64Data)
            if (operation.docId && operation.revision && state.manifest?.docs[operation.docId]) {
              const uploadedEntry = state.manifest.docs[operation.docId]
              const uploadedRevisionId = operation.revisionId || uploadedEntry.revisionId
              const uploadedContentHash = operation.contentHash || uploadedEntry.contentHash
              const currentEntryStillUploadedOperation = uploadedEntry.revisionId === uploadedRevisionId
              const hasQueuedNewerDocChange = localState.outbox.some((item) => (
                item.kind === 'upload' &&
                item.docId === operation.docId &&
                item.revisionId !== uploadedRevisionId
              ))

              if (currentEntryStillUploadedOperation) {
                uploadedEntry.lastSyncedRevision = operation.revision
              }
              localState.docs[operation.docId] = {
                ...localState.docs[operation.docId],
                baseRevisionId: uploadedRevisionId,
                baseContentHash: uploadedContentHash,
                baseContent: operation.content,
                localContentHash: currentEntryStillUploadedOperation
                  ? uploadedContentHash
                  : localState.docs[operation.docId]?.localContentHash,
                dirty: !currentEntryStillUploadedOperation || hasQueuedNewerDocChange,
              }
              if (currentEntryStillUploadedOperation && !hasQueuedNewerDocChange) {
                delete remoteSyncConflicts[operation.docId]
              }
            } else if (!operation.docId) {
              const uploadedHash = operation.contentHash
                || await hashContent(base64ToText(base64Data))
              updateCleanFileState(localState, operation.relativePath, uploadedHash)
            }
          } else if (operation.kind === 'sync-manifest') {
            await saveManifest({ queueRemote: false })
            await uploadManifestIfChanged()
          } else if (operation.kind === 'sync-doc-meta') {
            const docId = operation.docId
            if (docId && state.manifest?.docs[docId]) {
              // 元数据文件在保存正文时已经落盘，这里只补一个缺失的情况。
              const relativePath = docMetaPath(docId)
              if (!await requireNativeHost().vaultExists(relativePath)) {
                await writeDocMetaFile(docId)
              }
              const metaBase64 = await requireNativeHost().vaultReadBinaryBase64(relativePath)
              await uploadToS3Now(relativePath, metaBase64)
            } else if (docId) {
              await deleteFromS3Now(docMetaPath(docId))
            }
          } else if (operation.kind === 'sync-doc-index') {
            await flushManifestIndex()
            await uploadDocIndexIfChanged()
          } else {
            await deleteFromS3Now(operation.relativePath)
            delete localState.files[operation.relativePath]
          }

          updateRemoteSyncStatus(operation.relativePath, {
            state: 'idle',
            lastError: undefined,
            lastSyncedAt: Date.now(),
            lastSyncedRevision: operation.revision,
          })
          // 同一路径若在上传期间又有新改动，只确认实际上传的这一项。
          const completedIndex = localState.outbox.indexOf(operation)
          if (completedIndex >= 0) localState.outbox.splice(completedIndex, 1)
          try {
            await persistLocalSyncState(localState)
          } catch (error) {
            if (completedIndex >= 0 && !localState.outbox.some((item) => (
              item.kind === operation.kind
              && item.relativePath === operation.relativePath
              && item.docId === operation.docId
            ))) {
              localState.outbox.splice(completedIndex, 0, operation)
            }
            throw error
          }
        } catch (error: unknown) {
          updateRemoteSyncStatus(operation.relativePath, {
            state: 'error',
            lastError: error instanceof Error ? error.message : String(error),
          })
          scheduleRemoteSyncRetry('error')
          stoppedByError = true
          break
        }
      }

      await waitForPendingOutboxWrites()
      if (localState.outbox.length === 0 && isRemoteSyncActive() && state.manifest && canPublishCurrentManifest(localState)) {
        await saveManifest({ queueRemote: false, flushIndex: true })
        // 先发布索引再发布树 manifest：远端 manifest 切到 v3 之后，
        // 读取方依赖 meta/index.enc 才能看到文档条目。
        await uploadDocIndexIfChanged()
        await uploadManifestIfChanged()
        localState.lastPushedAt = Date.now()
        // 发布成功后把当前树记为三方合并基线。
        localState.lastSyncedNodes = JSON.parse(JSON.stringify(state.manifest.nodes || []))
        await persistLocalSyncState(localState)
      }
    } finally {
      isFlushingOutbox = false

      const localState = await loadLocalSyncState()
      if (!stoppedByError && !hasDeferredConflicts && localState.outbox.length > 0 && isRemoteSyncActive()) {
        resetRemoteSyncRetryBackoff()
        void flushOutbox().catch((error) => console.warn('[S3 Sync] Follow-up flush failed', error))
      } else if (localState.outbox.length === 0) {
        resetRemoteSyncRetryBackoff()
      }
    }
  }

  const enqueueOutboxItem = (operation: LocalSyncOutboxInput) => {
    if (!isRemoteSyncActive() || !canWriteRemoteSync()) return Promise.resolve()

    const task = outboxWritePromise.catch(() => undefined).then(async () => {
      const localState = await loadLocalSyncState()
      const now = Date.now()
      const item: LocalSyncOutboxItem = {
        id: `${now}:${operation.relativePath}:${operation.docId || operation.kind}`,
        kind: operation.kind,
        relativePath: operation.relativePath,
        docId: operation.docId,
        revision: operation.revision,
        revisionId: operation.revisionId,
        contentHash: operation.contentHash,
        content: operation.content,
        baseRevisionId: operation.baseRevisionId,
        baseContent: operation.baseContent,
        baseContentHash: operation.baseContentHash,
        base64Data: operation.base64Data,
        queuedAt: now,
      }

      const existingIndex = localState.outbox.findIndex((queued) => (
        queued.kind === item.kind &&
        queued.relativePath === item.relativePath &&
        queued.docId === item.docId
      ))
      const existingItem = existingIndex >= 0 ? localState.outbox[existingIndex] : undefined

      if (existingItem?.docId) {
        item.baseRevisionId = existingItem.baseRevisionId ?? item.baseRevisionId
        item.baseContent = existingItem.baseContent ?? item.baseContent
        item.baseContentHash = existingItem.baseContentHash ?? item.baseContentHash
      }

      if (existingIndex >= 0) {
        localState.outbox.splice(existingIndex, 1)
      }
      localState.outbox.push(item)
      if (operation.kind === 'upload' && operation.docId) {
        // 只有正文上传才维护文档同步基线；单篇元数据上传不改变基线。
        const previousDocState = localState.docs[operation.docId]
        localState.docs[operation.docId] = {
          ...previousDocState,
          baseRevisionId: previousDocState?.baseRevisionId ?? item.baseRevisionId,
          baseContent: previousDocState?.baseContent ?? item.baseContent,
          baseContentHash: previousDocState?.baseContentHash ?? item.baseContentHash,
          localContentHash: operation.contentHash,
          dirty: true,
        }
      } else if (operation.kind === 'upload') {
        localState.files[operation.relativePath] = {
          ...localState.files[operation.relativePath],
          localContentHash: operation.contentHash,
          dirty: true,
        }
      } else if (operation.kind === 'delete') {
        delete localState.files[operation.relativePath]
      }
      await persistLocalSyncState(localState)

      updateRemoteSyncStatus(operation.relativePath, {
        state: 'pending',
        lastError: undefined,
        lastQueuedAt: now,
        lastQueuedRevision: operation.revision,
      })

      if (operation.flush !== 'immediate') {
        scheduleFlushOutbox()
      }
    })

    outboxWritePromise = task
    if (operation.flush !== 'immediate') return task

    // 不能在 task 内 await flushOutbox：flushOutbox 会等待 outboxWritePromise，
    // 否则会形成自等待。先完成队列持久化，再由返回 Promise 等待实际上传完成。
    return task.then(() => flushOutbox())
  }

  const syncOutbox = {
    enqueueUpload: (operation: Omit<LocalSyncOutboxInput, 'kind'>) => {
      return enqueueOutboxItem({ ...operation, kind: 'upload' })
    },
    enqueueDelete: (relativePath: string, flush: LocalSyncFlushMode = 'debounced') => {
      return enqueueOutboxItem({ kind: 'delete', relativePath, flush })
    },
    enqueueManifest: (flush: LocalSyncFlushMode = 'debounced') => {
      if (!state.manifest) return Promise.resolve()
      return enqueueOutboxItem({ kind: 'sync-manifest', relativePath: 'manifest.enc', flush })
    },
    enqueueDocMeta: (docId: string, flush: LocalSyncFlushMode = 'debounced') => {
      return enqueueOutboxItem({ kind: 'sync-doc-meta', relativePath: docMetaPath(docId), docId, flush })
    },
    enqueueDocIndex: (flush: LocalSyncFlushMode = 'debounced') => {
      return enqueueOutboxItem({ kind: 'sync-doc-index', relativePath: VAULT_DOC_INDEX_FILE, flush })
    },
  }

  const downloadVaultFileFromS3 = async (relativePath: string) => {
    if (!state.isUnlocked || !state.vaultConfig) throw new Error('Vault is locked')
    return downloadVaultFile(relativePath)
  }

  const uploadDocToS3 = async (docId: string) => {
    if (!state.isUnlocked || !state.manifest) throw new Error('Vault is locked')
    const entry = state.manifest.docs[docId]
    if (!entry) throw new Error('Document not found in manifest')

    const api = requireNativeHost()
    const base64 = await api.vaultReadBinaryBase64(entry.file)
    await uploadToS3Now(entry.file, base64)
  }

  const downloadDocFromS3 = async (docId: string) => {
    if (!state.isUnlocked || !state.manifest || !state.vaultConfig) throw new Error('Vault is locked')
    const entry = state.manifest.docs[docId]
    if (!entry) throw new Error('Document not found in manifest')
    return downloadVaultFile(entry.file)
  }

  const hasQueuedDocChange = (localState: LocalSyncState, docId: string) => {
    return localState.outbox.some((item) => item.docId === docId)
  }

  const getNodeTitle = (docId: string) => {
    const node = state.manifest?.nodes?.find((item) => item?.id === docId)
    return node?.name || ''
  }

  const stageAuxiliaryFiles = async (localState: LocalSyncState) => {
    const stagedFiles: Array<{ relativePath: string; content: string; contentHash: string }> = []
    const unchangedFiles: Array<{ relativePath: string; contentHash: string }> = []

    for (const relativePath of auxiliarySyncFiles) {
      if (hasQueuedPathChange(localState, relativePath) || localState.files[relativePath]?.dirty) {
        continue
      }

      const result = await downloadS3Object(buildS3ObjectKey(relativePath))
      if (!result.success || !result.base64) {
        continue
      }

      const remoteContent = base64ToText(result.base64)
      const remoteHash = await hashContent(remoteContent)
      const localContent = await readLocalTextFile(relativePath)
      const localHash = localContent === null ? undefined : await hashContent(localContent)

      if (localHash === remoteHash) {
        unchangedFiles.push({ relativePath, contentHash: remoteHash })
        continue
      }

      stagedFiles.push({ relativePath, content: remoteContent, contentHash: remoteHash })
    }

    return { stagedFiles, unchangedFiles }
  }

  const applyStagedAuxiliaryFiles = async (
    localState: LocalSyncState,
    staged: Awaited<ReturnType<typeof stageAuxiliaryFiles>>,
  ) => {
    for (const file of staged.unchangedFiles) {
      updateCleanFileState(localState, file.relativePath, file.contentHash)
      updateRemoteSyncStatus(file.relativePath, {
        state: 'idle',
        lastError: undefined,
        lastSyncedAt: Date.now(),
      })
    }

    const api = requireNativeHost()
    for (const file of staged.stagedFiles) {
      await ensureParentDirectory(file.relativePath)
      markLocalWrite?.(file.relativePath)
      await api.vaultWriteText(file.relativePath, file.content)
      updateCleanFileState(localState, file.relativePath, file.contentHash)
      updateRemoteSyncStatus(file.relativePath, {
        state: 'idle',
        lastError: undefined,
        lastSyncedAt: Date.now(),
      })
    }
  }

  const pullRemoteChanges = async (_reason: string = 'manual') => {
    if (!state.isUnlocked || !state.manifest || !state.vaultConfig || !isRemoteSyncActive()) return

    await waitForActiveFlushToSettle()
    await waitForPendingOutboxWrites()
    const localState = await loadLocalSyncState()
    const stagedAuxiliaryFiles = await stageAuxiliaryFiles(localState)

    const remoteManifest = await readRemoteManifest()
    if (!remoteManifest) {
      await applyStagedAuxiliaryFiles(localState, stagedAuxiliaryFiles)
      localState.lastPulledAt = Date.now()
      await persistLocalSyncState(localState)
      return
    }
    const currentManifest = state.manifest
    const nextManifest = cloneManifest(currentManifest)
    const dirtyDocIds = new Set(Object.keys(localState.docs).filter((docId) => localState.docs[docId]?.dirty))
    for (const item of localState.outbox) {
      if (item.docId) dirtyDocIds.add(item.docId)
    }
    const pendingBeforePull = hasAnyPendingLocalChange(localState)
    const preservedLocalOnlyDocIds = new Set(Object.keys(currentManifest.docs).filter((docId) => {
      const docState = localState.docs[docId]
      const entry = currentManifest.docs[docId]
      const wasSynced = Boolean(docState?.baseRevisionId)
        || (entry.lastSyncedRevision ?? 0) >= entry.revision
      return !remoteManifest.docs[docId] && !hasQueuedDocChange(localState, docId)
        && (docState?.dirty || !wasSynced)
    }))
    const localNodesById = new Map((currentManifest.nodes || []).map((node) => [node?.id, node]))
    const remoteNodeIds = new Set((remoteManifest.nodes || []).map((node) => node?.id))
    for (const docId of preservedLocalOnlyDocIds) {
      dirtyDocIds.add(docId)
      let parentId = localNodesById.get(docId)?.parentId
      while (parentId && !remoteNodeIds.has(parentId) && !dirtyDocIds.has(parentId)) {
        dirtyDocIds.add(parentId)
        parentId = localNodesById.get(parentId)?.parentId
      }
    }
    const hasPendingLocalChange = pendingBeforePull || preservedLocalOnlyDocIds.size > 0
    const stagedWrites: Array<{ docId: string; relativePath: string; base64: string; content: string; entry: ManifestV2['docs'][string] }> = []
    const mergeWrites: Array<{ docId: string; title: string; content: string; remoteEntry: ManifestV2['docs'][string]; remoteContent: string }> = []
    const removedDocIds: string[] = []
    const api = requireNativeHost()

    nextManifest.nodes = hasPendingLocalChange
      ? applyNodesMerge(
        currentManifest.nodes,
        remoteManifest.nodes || [],
        dirtyDocIds,
        localState.lastSyncedNodes ?? (pendingBeforePull ? undefined : currentManifest.nodes),
      )
      : remoteManifest.nodes || []
    nextManifest.expandedFolders = hasPendingLocalChange
      ? currentManifest.expandedFolders || []
      : remoteManifest.expandedFolders || []
    nextManifest.assets = hasPendingLocalChange
      ? applyAssetsMerge(currentManifest.assets || {}, remoteManifest.assets || {})
      : remoteManifest.assets || {}

    for (const [docId, remoteEntry] of Object.entries(remoteManifest.docs || {})) {
      const localEntry = currentManifest.docs[docId]
      const localDocState = localState.docs[docId]
      const dirty = Boolean(localDocState?.dirty || hasQueuedDocChange(localState, docId))
      const sameRevision = localEntry?.revisionId === remoteEntry.revisionId

      if (sameRevision) {
        if (!localDocState?.baseRevisionId) {
          localState.docs[docId] = {
            baseRevisionId: remoteEntry.revisionId,
            baseContentHash: remoteEntry.contentHash,
            localContentHash: remoteEntry.contentHash,
            dirty: false,
          }
        }
        continue
      }

      if (!localEntry || !dirty) {
        nextManifest.docs[docId] = remoteEntry
        if (remoteEntry.deleted) {
          localState.docs[docId] = {
            baseRevisionId: remoteEntry.revisionId,
            baseContentHash: remoteEntry.contentHash,
            localContentHash: remoteEntry.contentHash,
            dirty: false,
          }
          removedDocIds.push(docId)
        } else {
          const staged = await stageRemoteDocument(docId, remoteEntry)
          stagedWrites.push({
            docId,
            relativePath: remoteEntry.file,
            base64: staged.base64,
            content: staged.content,
            entry: remoteEntry,
          })
          localState.docs[docId] = {
            baseRevisionId: remoteEntry.revisionId,
            baseContentHash: remoteEntry.contentHash,
            localContentHash: remoteEntry.contentHash,
            dirty: false,
          }
        }
        delete remoteSyncConflicts[docId]
        continue
      }

      const queuedDocChange = localState.outbox.find((item) => item.docId === docId)
      const localContent = queuedDocChange?.content || await readDocumentContent(docId)
      const staged = await stageRemoteDocument(docId, remoteEntry)
      const remoteContent = staged.content
      const baseContent = localDocState?.baseContent ?? queuedDocChange?.baseContent

      if (baseContent === undefined || baseContent === null || remoteEntry.deleted) {
        recordRemoteConflict(
          docId,
          remoteEntry.file,
          localEntry.revisionId,
          remoteEntry.revisionId,
          localContent,
          remoteContent,
          remoteEntry.deleted ? 'Remote deleted while local document has edits' : 'Missing base content for three-way merge',
        )
        continue
      }

      const mergeResult = threeWayMerge(baseContent, localContent, remoteContent)
      if (mergeResult.conflict) {
        recordRemoteConflict(
          docId,
          remoteEntry.file,
          localEntry.revisionId,
          remoteEntry.revisionId,
          localContent,
          remoteContent,
          'Automatic three-way merge failed',
        )
        continue
      }

      mergeWrites.push({
        docId,
        title: getNodeTitle(docId),
        content: mergeResult.merged,
        remoteEntry,
        remoteContent,
      })
      delete remoteSyncConflicts[docId]
    }

    for (const docId of Object.keys(currentManifest.docs)) {
      if (remoteManifest.docs[docId] || hasQueuedDocChange(localState, docId)) continue
      // 从未同步成功（无基线）或本地有未推改动的文档是本机新建的内容，不能按
      // 「远端没有」当删除处理，否则离线新建会第一次同步时消失。
      if (preservedLocalOnlyDocIds.has(docId)) {
        localState.docs[docId] = { ...localState.docs[docId], dirty: true }
      } else {
        delete nextManifest.docs[docId]
        deleteCachedKey(docKeyCache, docId)
        delete localState.docs[docId]
        removedDocIds.push(docId)
      }
    }

    for (const staged of stagedWrites) {
      await ensureParentDirectory(staged.relativePath)
      markLocalWrite?.(staged.relativePath)
      await api.vaultWriteBinaryBase64(staged.relativePath, staged.base64)
      deleteCachedKey(docKeyCache, staged.docId)
    }

    await applyStagedAuxiliaryFiles(localState, stagedAuxiliaryFiles)

    for (const merge of mergeWrites) {
      await writeDocumentContent(merge.docId, merge.title, merge.content, {
        queueRemote: true,
        parentRevisionId: merge.remoteEntry.revisionId,
      })
      if (state.manifest?.docs[merge.docId]) {
        nextManifest.docs[merge.docId] = state.manifest.docs[merge.docId]
        localState.docs[merge.docId] = {
          baseRevisionId: merge.remoteEntry.revisionId,
          baseContentHash: merge.remoteEntry.contentHash,
          baseContent: merge.remoteContent,
          localContentHash: await hashContent(merge.content),
          dirty: true,
        }
      }
    }

    state.manifest.nodes = nextManifest.nodes
    state.manifest.expandedFolders = nextManifest.expandedFolders
    state.manifest.assets = nextManifest.assets
    state.manifest.docs = nextManifest.docs
    markManifestDirty()
    markDocIndexDirty()
    for (const staged of stagedWrites) {
      markDocEntryDirty(staged.docId)
    }

    if (removedDocIds.length > 0) {
      state.manifest.nodes = (state.manifest.nodes || []).filter((node) => !removedDocIds.includes(node?.id))
    }

    // 保留下来的本地独有文档补排队上传，否则远端清单（即将发布的索引）会指向不存在的内容文件。
    for (const docId of preservedLocalOnlyDocIds) {
      const entry = state.manifest.docs[docId]
      if (!entry) continue
      const content = await readDocumentContent(docId).catch(() => null)
      if (content === null) {
        console.warn(`[S3 Sync] Preserved local-only document could not be read for upload: ${docId}`)
        continue
      }
      const docState = localState.docs[docId]
      await syncOutbox.enqueueUpload({
        relativePath: entry.file,
        docId,
        revision: entry.revision,
        revisionId: entry.revisionId,
        content,
        contentHash: entry.contentHash,
        baseRevisionId: docState?.baseRevisionId,
        baseContent: docState?.baseContent,
        baseContentHash: docState?.baseContentHash,
      })
    }

    // 下一次拉取使用本轮实际读到的远端树，避免把本轮采纳的远端改动当成本地编辑。
    localState.lastSyncedNodes = JSON.parse(JSON.stringify(remoteManifest.nodes || []))

    localState.lastPulledAt = Date.now()
    await persistLocalSyncState(localState)
    await saveManifest({ queueRemote: false })
  }

  const syncNow = async (reason = 'manual') => {
    await pullRemoteChanges(reason)
    await flushOutbox()
    await pullRemoteChanges(reason)
  }

  const resolveRemoteSyncConflict = async (docId: string, choice: 'local' | 'remote') => {
    if (!state.isUnlocked || !state.manifest || !state.vaultConfig) throw new Error('Vault is locked')
    const conflict = remoteSyncConflicts[docId]
    if (!conflict) return
    const remoteManifest = await readRemoteManifest()
    // 读不到远端时不能当成「远端没有这篇文档」，否则选择 remote 会误删本地条目。
    if (!remoteManifest) throw new Error('Remote vault state is unavailable')
    const remoteEntry = remoteManifest.docs[docId]
    const localState = await loadLocalSyncState()

    if (choice === 'local') {
      const localEntry = state.manifest.docs[docId]
      if (!localEntry) throw new Error('Document not found in manifest')

      const remoteContent = remoteEntry
        ? (remoteEntry.deleted ? '' : (await stageRemoteDocument(docId, remoteEntry)).content)
        : conflict.remoteContent || ''
      const localContent = conflict.localContent || await readDocumentContent(docId)

      clearDocOutbox(localState, docId)
      await writeDocumentContent(docId, getNodeTitle(docId), localContent, {
        queueRemote: false,
        parentRevisionId: remoteEntry?.revisionId,
      })

      const rebasedEntry = state.manifest.docs[docId]
      if (!rebasedEntry) throw new Error('Document not found in manifest after rebase')

      const api = requireNativeHost()
      const base64 = await api.vaultReadBinaryBase64(rebasedEntry.file)
      localState.docs[docId] = {
        baseRevisionId: remoteEntry?.revisionId || localState.docs[docId]?.baseRevisionId,
        baseContentHash: remoteEntry?.contentHash || localState.docs[docId]?.baseContentHash,
        baseContent: remoteContent,
        localContentHash: rebasedEntry.contentHash,
        dirty: true,
      }
      await persistLocalSyncState(localState)
      await syncOutbox.enqueueUpload({
        relativePath: rebasedEntry.file,
        base64Data: base64,
        docId,
        revision: rebasedEntry.revision,
        revisionId: rebasedEntry.revisionId,
        content: localContent,
        contentHash: rebasedEntry.contentHash,
      })
      await syncOutbox.enqueueManifest()
      delete remoteSyncConflicts[docId]
      updateRemoteSyncStatus(rebasedEntry.file, {
        state: 'pending',
        lastError: undefined,
      })
      return
    }

    if (!remoteEntry) {
      clearDocOutbox(localState, docId)
      delete state.manifest.docs[docId]
      markDocEntryDirty(docId)
      deleteCachedKey(docKeyCache, docId)
      delete localState.docs[docId]
      await persistLocalSyncState(localState)
      await saveManifest({ queueRemote: false })
      delete remoteSyncConflicts[docId]
      return
    }

    clearDocOutbox(localState, docId)
    state.manifest.docs[docId] = remoteEntry
    markDocEntryDirty(docId)
    deleteCachedKey(docKeyCache, docId)

    if (remoteEntry.deleted) {
      localState.docs[docId] = {
        baseRevisionId: remoteEntry.revisionId,
        baseContentHash: remoteEntry.contentHash,
        localContentHash: remoteEntry.contentHash,
        dirty: false,
      }
      state.manifest.nodes = (state.manifest.nodes || []).filter((node) => node?.id !== docId)
      markManifestDirty()
    } else {
      const staged = await stageRemoteDocument(docId, remoteEntry)
      await ensureParentDirectory(remoteEntry.file)
      markLocalWrite?.(remoteEntry.file)
      await requireNativeHost().vaultWriteBinaryBase64(remoteEntry.file, staged.base64)
      localState.docs[docId] = {
        baseRevisionId: remoteEntry.revisionId,
        baseContentHash: remoteEntry.contentHash,
        localContentHash: remoteEntry.contentHash,
        dirty: false,
      }
    }

    await persistLocalSyncState(localState)
    await saveManifest({ queueRemote: false })
    delete remoteSyncConflicts[docId]
  }

  const uploadAllToS3 = async (onProgress?: FullRemoteSyncProgressHandler) => {
    if (!state.isUnlocked || !state.manifest || !state.vaultConfig) return
    if (!canWriteRemoteSync()) throw new Error('Current team role does not allow uploading to this Vault')
    const api = requireNativeHost()
    const docs = Object.entries(state.manifest.docs)
    const assets = state.manifest.assets
      ? Object.values(state.manifest.assets).filter(entry => Boolean(entry.file))
      : []
    const devWorkspaceTextFiles = [
      'dev-workspace/meta.json',
      'dev-workspace/workspace.enc',
    ]
    const total = 5 + devWorkspaceTextFiles.length + docs.length + assets.length
    let current = 0
    let failedCount = 0
    const report = (phase: FullRemoteSyncProgress['phase'], path: string) => {
      current += 1
      onProgress?.({ phase, current, total, path })
    }

    report('uploading', 'vault.json')
    const vaultJsonBase64 = await api.vaultReadBinaryBase64('vault.json')
    await uploadToS3Now('vault.json', vaultJsonBase64)

    for (const relativePath of devWorkspaceTextFiles) {
      report('uploading', relativePath)
      try {
        if (!await api.vaultExists(relativePath)) continue
        const base64 = await api.vaultReadBinaryBase64(relativePath)
        if (!await uploadToS3Now(relativePath, base64)) throw new Error('Upload skipped')
      } catch (error) {
        failedCount += 1
        console.warn(`Failed to sync dev workspace file ${relativePath}`, error)
      }
    }

    report('uploading', 'manifest.enc')
    const manifestBase64 = await serializeManifest()
    await uploadToS3Now('manifest.enc', manifestBase64)

    for (const [docId, entry] of docs) {
      report('uploading', entry.file)
      try {
        const base64 = await api.vaultReadBinaryBase64(entry.file)
        if (!await uploadToS3Now(entry.file, base64)) throw new Error('Upload skipped')
        entry.lastSyncedRevision = entry.revision
        markDocEntryDirty(docId)
      } catch (error) {
        failedCount += 1
        console.warn(`Failed to sync document ${entry.file}`, error)
      }
    }

    for (const entry of assets) {
      if (entry.file) {
        report('uploading', entry.file)
        try {
          const base64 = await api.vaultReadBinaryBase64(entry.file)
          if (!await uploadToS3Now(entry.file, base64)) throw new Error('Upload skipped')
        } catch (error) {
          failedCount += 1
          console.warn(`Failed to sync asset ${entry.file}`, error)
        }
      }
    }

    // lastSyncedRevision 更新后再发布索引与 manifest。
    await saveManifest({ queueRemote: false, flushIndex: true })

    report('finalizing', VAULT_DOC_INDEX_FILE)
    await uploadDocIndexIfChanged()

    report('finalizing', 'manifest.enc')
    const finalManifestBase64 = await serializeManifest()
    await uploadToS3Now('manifest.enc', finalManifestBase64)

    if (failedCount > 0) {
      throw new Error(`Failed to upload ${failedCount} file(s); remote vault is incomplete`)
    }

    const localState = await loadLocalSyncState()
    localState.lastSyncedNodes = JSON.parse(JSON.stringify(state.manifest.nodes || []))
    await persistLocalSyncState(localState)
  }

  const downloadAllFromS3 = async (onProgress?: FullRemoteSyncProgressHandler) => {
    if (!state.isUnlocked || !state.vaultConfig) return

    const api = requireNativeHost()
    const binding = getAccountBinding()
    let prefix: string
    let remoteFiles: Array<{ key: string }>
    if (binding && accountTransport) {
      prefix = `${state.vaultConfig.sharing?.storagePrefix || `teams/${binding.teamId}/vaults/${binding.vaultId}`}/`
      const entries = await accountTransport.list(binding.teamId, binding.vaultId)
      remoteFiles = entries.map((entry) => ({ key: `${prefix}${entry.relativePath}` }))
    } else {
      prefix = `vaults/${state.vaultConfig.vaultId}/`
      const result = await host.s3.listFiles(prefix, JSON.parse(JSON.stringify(getS3Config())))
      if (!result.success) throw new Error('Failed to list S3 files')
      remoteFiles = result.files
    }

    let current = 0
    const total = remoteFiles.length
    for (const s3File of remoteFiles) {
      const relativePath = s3File.key.substring(prefix.length)
      if (!relativePath) continue

      const downloadResult = await downloadS3Object(s3File.key)
      current += 1
      onProgress?.({ phase: 'downloading', current, total, path: relativePath })
      if (downloadResult.success) {
        const parts = relativePath.split('/')
        if (parts.length > 1) {
          await api.vaultMkdir(parts.slice(0, -1).join('/'))
        }
        markLocalWrite?.(relativePath)
        await api.vaultWriteBinaryBase64(relativePath, downloadResult.base64)
      }
    }

    await refreshVaultConfig()
    await loadManifest()
  }

  const resetRemoteSyncState = () => {
    resetRemoteSyncRetryBackoff()
    if (debounceFlushTimer) {
      clearTimeout(debounceFlushTimer)
      debounceFlushTimer = null
    }
    resetLocalSyncStateCache()
    outboxWritePromise = Promise.resolve()
    Object.keys(remoteSyncStatus).forEach(key => delete remoteSyncStatus[key])
    Object.keys(remoteSyncConflicts).forEach(key => delete remoteSyncConflicts[key])
  }

  // 供设置页总览展示：待传条数与最近一次成功上传/拉取时间。锁定状态下读不到加密状态则返回 0。
  const getRemoteSyncSummary = async () => {
    const localState = await loadLocalSyncState()
    return {
      outboxCount: Array.isArray(localState.outbox) ? localState.outbox.length : 0,
      lastPushedAt: localState.lastPushedAt || 0,
      lastPulledAt: localState.lastPulledAt || 0,
    }
  }
  return {
    remoteSyncStatus,
    remoteSyncConflicts,
    syncOutbox,
    uploadToS3Now,
    readRemoteManifest,
    recordRemoteConflict,
    downloadS3Object,
    pullRemoteChanges,
    flushOutbox,
    syncNow,
    downloadVaultFileFromS3,
    uploadDocToS3,
    downloadDocFromS3,
    resolveRemoteSyncConflict,
    uploadAllToS3,
    downloadAllFromS3,
    getRemoteSyncSummary,
    resetRemoteSyncState,
  }
}
