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
  ManifestNodeShape,
  ManifestV2,
  RemoteSyncConflictEntry,
  RemoteSyncStatusEntry,
  VaultState,
} from '@/services/vault-types'
import type { S3DownloadFileResult } from '@/platform/host/types'
import type { S3Config } from '@/stores/settings'
import { threeWayMerge } from '@/services/three-way-merge-service'

interface VaultRemoteSyncServiceOptions {
  state: VaultState
  ensureDocRevision: (entry: { revision: number; lastSyncedRevision?: number }) => number
  getS3Config: () => S3Config
  isS3SyncActive: () => boolean
  buildS3ObjectKey: (relativePath: string) => string
  canWriteRemoteSync?: () => boolean
  serializeManifest: () => Promise<string>
  parseManifestBase64: (base64: string) => Promise<ManifestV2>
  downloadVaultFile: (relativePath: string) => Promise<boolean>
  refreshVaultConfig: () => Promise<void>
  loadManifest: () => Promise<void>
  saveManifest: (options?: { queueRemote?: boolean }) => Promise<void>
  readDocumentContent: (docId: string) => Promise<string>
  writeDocumentContent: (
    docId: string,
    title: string,
    content: string,
    options?: { queueRemote?: boolean; parentRevisionId?: string }
  ) => Promise<void>
  shouldDeferFlush?: () => boolean
  requireNativeHost: () => {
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
  isS3SyncActive,
  buildS3ObjectKey,
  canWriteRemoteSync = () => true,
  serializeManifest,
  parseManifestBase64,
  downloadVaultFile,
  refreshVaultConfig,
  loadManifest,
  saveManifest,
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
  let debounceFlushTimer: ReturnType<typeof setTimeout> | null = null
  let outboxWritePromise: Promise<void> = Promise.resolve()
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

  const loadLocalSyncState = async () => {
    if (!localSyncStatePromise) {
      localSyncStatePromise = (async () => {
        const stored = await host.storage.getValue(getLocalSyncStateKey())
          || await host.storage.getValue(getLegacyLocalSyncStateKey())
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
    if (state.masterKey) {
      const encrypted = await cryptoService.encryptBytes(textEncoder.encode(JSON.stringify(localState)), state.masterKey)
      await host.storage.setValue(getLocalSyncStateKey(), {
        version: 1,
        vaultId: localState.vaultId,
        encrypted: true,
        payload: bytesToBase64(encrypted),
      })
      return
    }

    await host.storage.setValue(getLocalSyncStateKey(), JSON.parse(JSON.stringify(localState)))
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
    if (!isS3SyncActive()) return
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
    const config = getS3Config()
    return host.s3.downloadFile(key, JSON.parse(JSON.stringify(config)))
  }

  const uploadToS3Now = async (relativePath: string, base64Data: string) => {
    const config = getS3Config()
    if (!isS3SyncActive() || !canWriteRemoteSync()) return

    const key = buildS3ObjectKey(relativePath)
    await host.s3.upload({
      name: relativePath,
      type: 'application/octet-stream',
      buffer: Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)).buffer,
      key,
    }, JSON.parse(JSON.stringify(config)))
  }

  const deleteFromS3Now = async (relativePath: string) => {
    const config = getS3Config()
    if (!isS3SyncActive() || !canWriteRemoteSync()) return
    await host.s3.deleteFile(buildS3ObjectKey(relativePath), JSON.parse(JSON.stringify(config)))
  }

  const readRemoteManifest = async (): Promise<ManifestV2 | null> => {
    if (!state.isUnlocked || !state.vaultConfig || !isS3SyncActive()) return null

    try {
      const result = await downloadS3Object(buildS3ObjectKey('manifest.enc'))
      if (!result.success || !result.base64) return null
      return await parseManifestBase64(result.base64)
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
    preferLocalTree = false,
  ) => {
    if (dirtyDocIds.size === 0 && !preferLocalTree) return remoteNodes

    const merged = JSON.parse(JSON.stringify(localNodes || [])) as ManifestNodeShape[]
    const localIds = new Set(merged.map((node) => node?.id).filter(Boolean))
    for (const remoteNode of remoteNodes || []) {
      const nodeId = remoteNode?.id
      if (!nodeId || localIds.has(nodeId) || dirtyDocIds.has(nodeId)) continue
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
    if (!isS3SyncActive()) return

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

    try {
      await waitForPendingOutboxWrites()
      const localState = await loadLocalSyncState()

      while (localState.outbox.length > 0) {
        if (!isS3SyncActive()) break

        const operation = localState.outbox.shift()
        if (!operation) continue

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
              const remoteManifest = await readRemoteManifest()
              const remoteEntry = remoteManifest?.docs[operation.docId]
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
                throw new Error(
                  `Remote conflict detected for ${operation.relativePath}: remote revision ${remoteRevisionId}, local base ${baseRevisionId}`
                )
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
            const manifestBase64 = await serializeManifest()
            await uploadToS3Now('manifest.enc', manifestBase64)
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
          await persistLocalSyncState(localState)
        } catch (error: unknown) {
          updateRemoteSyncStatus(operation.relativePath, {
            state: 'error',
            lastError: error instanceof Error ? error.message : String(error),
          })
          localState.outbox.unshift(operation)
          await persistLocalSyncState(localState)
          scheduleRemoteSyncRetry('error')
          stoppedByError = true
          break
        }
      }

      await waitForPendingOutboxWrites()
      if (localState.outbox.length === 0 && isS3SyncActive() && state.manifest && canPublishCurrentManifest(localState)) {
        await saveManifest({ queueRemote: false })
        const manifestBase64 = await serializeManifest()
        await uploadToS3Now('manifest.enc', manifestBase64)
        localState.lastPushedAt = Date.now()
        await persistLocalSyncState(localState)
      }
    } finally {
      isFlushingOutbox = false

      const localState = await loadLocalSyncState()
      if (!stoppedByError && localState.outbox.length > 0 && isS3SyncActive()) {
        resetRemoteSyncRetryBackoff()
        void flushOutbox().catch((error) => console.warn('[S3 Sync] Follow-up flush failed', error))
      } else if (localState.outbox.length === 0) {
        resetRemoteSyncRetryBackoff()
      }
    }
  }

  const enqueueOutboxItem = (operation: LocalSyncOutboxInput) => {
    if (!isS3SyncActive() || !canWriteRemoteSync()) return Promise.resolve()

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
      if (operation.docId) {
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
    if (!state.isUnlocked || !state.manifest || !state.vaultConfig || !isS3SyncActive()) return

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
    const hasPendingManifestChange = Boolean(localState.files['manifest.enc']?.dirty)
      || localState.outbox.some((item) => item.kind === 'sync-manifest' || item.relativePath === 'manifest.enc')
    const hasPendingLocalChange = hasAnyPendingLocalChange(localState)
    const stagedWrites: Array<{ docId: string; relativePath: string; base64: string; content: string; entry: ManifestV2['docs'][string] }> = []
    const mergeWrites: Array<{ docId: string; title: string; content: string; remoteEntry: ManifestV2['docs'][string]; remoteContent: string }> = []
    const removedDocIds: string[] = []
    const api = requireNativeHost()

    nextManifest.nodes = hasPendingLocalChange
      ? applyNodesMerge(currentManifest.nodes, remoteManifest.nodes || [], dirtyDocIds, hasPendingManifestChange)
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
          const content = await readDocumentContent(docId).catch(() => '')
          localState.docs[docId] = {
            baseRevisionId: remoteEntry.revisionId,
            baseContentHash: remoteEntry.contentHash,
            baseContent: content,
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
            baseContent: '',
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
            baseContent: staged.content,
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
      if (!remoteManifest.docs[docId] && !hasQueuedDocChange(localState, docId)) {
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

    if (removedDocIds.length > 0) {
      state.manifest.nodes = (state.manifest.nodes || []).filter((node) => !removedDocIds.includes(node?.id))
    }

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
    const remoteEntry = remoteManifest?.docs[docId]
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
      deleteCachedKey(docKeyCache, docId)
      delete localState.docs[docId]
      await persistLocalSyncState(localState)
      await saveManifest({ queueRemote: false })
      delete remoteSyncConflicts[docId]
      return
    }

    clearDocOutbox(localState, docId)
    state.manifest.docs[docId] = remoteEntry
    deleteCachedKey(docKeyCache, docId)

    if (remoteEntry.deleted) {
      localState.docs[docId] = {
        baseRevisionId: remoteEntry.revisionId,
        baseContentHash: remoteEntry.contentHash,
        baseContent: '',
        localContentHash: remoteEntry.contentHash,
        dirty: false,
      }
      state.manifest.nodes = (state.manifest.nodes || []).filter((node) => node?.id !== docId)
    } else {
      const staged = await stageRemoteDocument(docId, remoteEntry)
      await ensureParentDirectory(remoteEntry.file)
      markLocalWrite?.(remoteEntry.file)
      await requireNativeHost().vaultWriteBinaryBase64(remoteEntry.file, staged.base64)
      localState.docs[docId] = {
        baseRevisionId: remoteEntry.revisionId,
        baseContentHash: remoteEntry.contentHash,
        baseContent: staged.content,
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
    const docs = Object.values(state.manifest.docs)
    const assets = state.manifest.assets
      ? Object.values(state.manifest.assets).filter(entry => Boolean(entry.file))
      : []
    const devWorkspaceTextFiles = [
      'dev-workspace/meta.json',
      'dev-workspace/workspace.enc',
    ]
    const total = 3 + devWorkspaceTextFiles.length + docs.length + assets.length
    let current = 0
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
        const content = await api.vaultReadText(relativePath)
        await uploadToS3Now(relativePath, textToBase64(content))
      } catch (error) {
        console.warn(`Failed to sync dev workspace file ${relativePath}`, error)
      }
    }

    report('uploading', 'manifest.enc')
    const manifestBase64 = await api.vaultReadBinaryBase64('manifest.enc')
    await uploadToS3Now('manifest.enc', manifestBase64)

    for (const entry of docs) {
      report('uploading', entry.file)
      try {
        const base64 = await api.vaultReadBinaryBase64(entry.file)
        await uploadToS3Now(entry.file, base64)
        entry.lastSyncedRevision = entry.revision
      } catch (error) {
        console.warn(`Failed to sync document ${entry.file}`, error)
      }
    }

    for (const entry of assets) {
      if (entry.file) {
        report('uploading', entry.file)
        try {
          const base64 = await api.vaultReadBinaryBase64(entry.file)
          await uploadToS3Now(entry.file, base64)
        } catch (error) {
          console.warn(`Failed to sync asset ${entry.file}`, error)
        }
      }
    }

    report('finalizing', 'manifest.enc')
    const finalManifestBase64 = await serializeManifest()
    await uploadToS3Now('manifest.enc', finalManifestBase64)
  }

  const downloadAllFromS3 = async (onProgress?: FullRemoteSyncProgressHandler) => {
    if (!state.isUnlocked || !state.vaultConfig) return

    const prefix = `vaults/${state.vaultConfig.vaultId}/`
    const api = requireNativeHost()
    const result = await host.s3.listFiles(prefix, JSON.parse(JSON.stringify(getS3Config())))
    if (!result.success) throw new Error('Failed to list S3 files')

    let current = 0
    const total = result.files.length
    for (const s3File of result.files) {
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
    resetRemoteSyncState,
  }
}
