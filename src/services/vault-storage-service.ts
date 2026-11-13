import { cryptoService } from '@/utils/crypto'
import type {
  LocalSyncFlushMode,
  LocalSyncOutboxInput,
  ManifestDocEntryV2,
  ManifestV1,
  ManifestV2,
  VaultConfigV1,
  VaultManifest,
  VaultState,
} from '@/services/vault-types'
import {
  MANIFEST_SCHEMA_VERSION,
  VAULT_DOC_INDEX_FILE,
  VAULT_DOC_PENDING_FILE,
  VAULT_META_DIR,
  docMetaPath,
} from '@/services/vault-paths'

const SUPPORTED_VAULT_CONFIG_VERSION = 1
const SUPPORTED_MANIFEST_VERSION = 1

// 索引只是「快速解锁用的快照」；单篇元数据文件才是权威。
// 索引写入延后合并，避免每次保存正文都重写整个文档索引。
const DOC_INDEX_WRITE_DEBOUNCE_MS = 250

export interface ParsedManifest {
  manifest: VaultManifest
  /** manifest.enc 是 schemaVersion 3（树），文档条目需要从 meta/index.enc 读取。 */
  docsFromIndex: boolean
}

interface DocIndexPayload {
  version: 1
  docs: Record<string, ManifestDocEntryV2>
}

interface DocMetaPayload {
  version: 1
  entry: ManifestDocEntryV2
}

interface PendingDocPayload {
  version: 1
  docIds: string[]
  updatedAt: number
}

interface VaultStorageServiceOptions {
  state: VaultState
  encoder: TextEncoder
  decoder: TextDecoder
  bytesToBase64: (bytes: Uint8Array) => string
  base64ToBytes: (base64: string) => Uint8Array
  defaultEmptyManifest: () => VaultManifest
  normalizeManifest: (manifest: ManifestV1 | ManifestV2) => VaultManifest
  ensureDocRevision: (entry: { revision: number }) => number
  createRevisionId: () => string
  getDeviceId: () => string
  hashContent: (content: string) => Promise<string>
  requireNativeHost: () => {
    vaultExists: (relativePath: string) => Promise<boolean>
    vaultReadText: (relativePath: string) => Promise<string>
    vaultWriteText: (relativePath: string, content: string) => Promise<void>
    vaultReadBinaryBase64: (relativePath: string) => Promise<string>
    vaultWriteBinaryBase64: (relativePath: string, base64: string) => Promise<void>
    vaultRename: (fromRelativePath: string, toRelativePath: string) => Promise<void>
    vaultDelete: (relativePath: string) => Promise<void>
    vaultMkdir: (relativePath: string) => Promise<void>
  }
  docKeyCache: Map<string, Uint8Array>
  syncOutbox: {
    enqueueUpload: (operation: Omit<LocalSyncOutboxInput, 'kind'>) => Promise<void>
    enqueueDelete: (relativePath: string, flush?: LocalSyncFlushMode) => Promise<void>
    enqueueManifest: (flush?: LocalSyncFlushMode) => Promise<void>
    enqueueDocMeta: (docId: string, flush?: LocalSyncFlushMode) => Promise<void>
    enqueueDocIndex: (flush?: LocalSyncFlushMode) => Promise<void>
  }
  markLocalWrite?: (relativePath: string) => void
}

const zeroBytes = (bytes?: Uint8Array | null) => {
  bytes?.fill(0)
}

const clearKeyCache = (cache: Map<string, Uint8Array>) => {
  for (const key of cache.values()) {
    zeroBytes(key)
  }
  cache.clear()
}

const deleteCachedKey = (cache: Map<string, Uint8Array>, key: string) => {
  zeroBytes(cache.get(key))
  cache.delete(key)
}

export const createVaultStorageService = ({
  state,
  encoder,
  decoder,
  bytesToBase64,
  base64ToBytes,
  defaultEmptyManifest,
  normalizeManifest,
  ensureDocRevision,
  createRevisionId,
  getDeviceId,
  hashContent,
  requireNativeHost,
  docKeyCache,
  syncOutbox,
  markLocalWrite,
}: VaultStorageServiceOptions) => {
  const documentWriteQueues = new Map<string, Promise<void>>()

  // manifest.enc 只装树结构：只有增删/移动节点时才写。
  let manifestVersion = 0
  let manifestGeneration = 0
  let persistedManifestVersion = -1
  let cachedManifestVersion = -1
  let cachedManifestBase64: string | null = null
  let pendingManifestWrite: Promise<string> | null = null

  // 文档条目按单篇落盘，索引合并写入。
  let docIndexVersion = 0
  let persistedDocIndexVersion = -1
  let dirtyDocIds = new Set<string>()
  let pendingDocIds = new Set<string>()
  let docIndexFlushTimer: ReturnType<typeof setTimeout> | null = null
  let pendingDocIndexWrite: Promise<void> | null = null

  const markManifestDirty = () => {
    manifestVersion += 1
  }

  const markDocIndexDirty = () => {
    docIndexVersion += 1
  }

  const markDocEntryDirty = (docId: string) => {
    dirtyDocIds.add(docId)
    markDocIndexDirty()
  }

  const clearDocIndexFlushTimer = () => {
    if (docIndexFlushTimer) {
      clearTimeout(docIndexFlushTimer)
      docIndexFlushTimer = null
    }
  }

  const resetManifestCache = () => {
    // generation 防止切换 / 重置 vault 之后，旧的加密结果回填到新库的缓存。
    manifestGeneration += 1
    manifestVersion = 0
    persistedManifestVersion = -1
    cachedManifestVersion = -1
    cachedManifestBase64 = null
    pendingManifestWrite = null

    docIndexVersion = 0
    persistedDocIndexVersion = -1
    dirtyDocIds = new Set()
    pendingDocIds = new Set()
    clearDocIndexFlushTimer()
    pendingDocIndexWrite = null
  }

  const markManifestPersisted = () => {
    persistedManifestVersion = manifestVersion
  }

  // 同一篇文档的保存必须串行，否则频繁保存时 revision 和加密内容可能错配。
  const queueDocumentWrite = async <T>(docId: string, task: () => Promise<T>) => {
    const previous = documentWriteQueues.get(docId) || Promise.resolve()
    const current = previous.catch(() => undefined).then(task)
    const tail = current.then(() => undefined, () => undefined)
    documentWriteQueues.set(docId, tail)

    try {
      return await current
    } finally {
      if (documentWriteQueues.get(docId) === tail) {
        documentWriteQueues.delete(docId)
      }
    }
  }

  const assertSupportedVaultConfigVersion = (config: VaultConfigV1) => {
    if (config.version !== SUPPORTED_VAULT_CONFIG_VERSION) {
      throw new Error(`Unsupported vault config version: ${config.version}`)
    }
  }

  const assertSupportedManifestVersion = (manifest: ManifestV1) => {
    if (manifest.version !== SUPPORTED_MANIFEST_VERSION) {
      throw new Error(`Unsupported manifest version: ${manifest.version}`)
    }
  }

  const encryptJsonToBase64 = async (value: unknown, key: Uint8Array) => {
    const plain = encoder.encode(JSON.stringify(value))
    return bytesToBase64(await cryptoService.encryptBytes(plain, key))
  }

  const decryptJsonFromBase64 = async <T>(base64: string, key: Uint8Array): Promise<T> => {
    const decrypted = await cryptoService.decryptBytes(base64ToBytes(base64), key)
    return JSON.parse(decoder.decode(decrypted)) as T
  }

  const requireMasterKey = () => {
    if (!state.isUnlocked || !state.masterKey) throw new Error('Vault is locked')
    return state.masterKey
  }

  const buildTreePayload = () => {
    const manifest = state.manifest
    if (!manifest) throw new Error('Vault is locked')
    return {
      version: SUPPORTED_MANIFEST_VERSION,
      schemaVersion: MANIFEST_SCHEMA_VERSION,
      deviceId: manifest.deviceId,
      nodes: manifest.nodes,
      expandedFolders: manifest.expandedFolders,
      assets: manifest.assets,
    }
  }

  const serializeManifestSnapshot = async () => {
    const masterKey = requireMasterKey()
    if (!state.manifest) throw new Error('Vault is locked')
    if (cachedManifestBase64 !== null && cachedManifestVersion === manifestVersion) {
      return { base64: cachedManifestBase64, version: manifestVersion, generation: manifestGeneration }
    }
    const version = manifestVersion
    const generation = manifestGeneration
    const base64 = await encryptJsonToBase64(buildTreePayload(), masterKey)
    if (generation === manifestGeneration) {
      cachedManifestBase64 = base64
      cachedManifestVersion = version
    }
    return { base64, version, generation }
  }

  const serializeManifest = async () => (await serializeManifestSnapshot()).base64

  const parseManifestBase64 = async (base64: string): Promise<ParsedManifest> => {
    const masterKey = requireMasterKey()
    const raw = await decryptJsonFromBase64<ManifestV1 | ManifestV2>(base64, masterKey)
    assertSupportedManifestVersion(raw)
    const docsFromIndex = (raw as { schemaVersion?: number }).schemaVersion === MANIFEST_SCHEMA_VERSION
    return { manifest: normalizeManifest(raw), docsFromIndex }
  }

  const parseDocIndexBase64 = async (base64: string) => {
    const masterKey = requireMasterKey()
    const payload = await decryptJsonFromBase64<DocIndexPayload>(base64, masterKey)
    return payload?.docs || {}
  }

  const parseDocMetaBase64 = async (base64: string) => {
    const masterKey = requireMasterKey()
    const payload = await decryptJsonFromBase64<DocMetaPayload>(base64, masterKey)
    return payload?.entry || null
  }

  const ensureParentDirectory = async (relativePath: string) => {
    const api = requireNativeHost()
    const dir = relativePath.split(/[\\/]/).slice(0, -1).join('/')
    if (dir) {
      await api.vaultMkdir(dir)
    }
  }

  const writeVaultConfig = async () => {
    if (!state.vaultConfig) throw new Error('Vault config unavailable')
    const api = requireNativeHost()
    const configStr = JSON.stringify(state.vaultConfig, null, 2)
    markLocalWrite?.('vault.json')
    await api.vaultWriteText('vault.json', configStr)
    await syncOutbox.enqueueUpload({
      relativePath: 'vault.json',
      base64Data: bytesToBase64(encoder.encode(configStr)),
      contentHash: await hashContent(configStr),
      flush: 'immediate',
    })
  }

  const writeVaultText = async (relativePath: string, content: string, options: { queueRemote?: boolean; flush?: LocalSyncFlushMode } = {}) => {
    if (!state.vaultRoot) throw new Error('Vault root unavailable')
    const api = requireNativeHost()
    await ensureParentDirectory(relativePath)
    markLocalWrite?.(relativePath)
    await api.vaultWriteText(relativePath, content)
    if (options.queueRemote !== false) {
      await syncOutbox.enqueueUpload({
        relativePath,
        base64Data: bytesToBase64(encoder.encode(content)),
        contentHash: await hashContent(content),
        flush: options.flush ?? 'immediate',
      })
    }
  }

  const refreshVaultConfig = async () => {
    if (!state.vaultRoot) {
      state.vaultConfig = null
      return
    }

    const api = requireNativeHost()
    if (!await api.vaultExists('vault.json')) {
      state.vaultConfig = null
      return
    }

    const parsed = JSON.parse(await api.vaultReadText('vault.json')) as VaultConfigV1
    assertSupportedVaultConfigVersion(parsed)
    state.vaultConfig = parsed
  }

  const backupLegacyManifest = async (base64: string) => {
    const api = requireNativeHost()
    const backupDir = 'backups'
    await api.vaultMkdir(backupDir)
    await api.vaultWriteBinaryBase64(`${backupDir}/manifest-v1-${Date.now()}.enc`, base64)
  }

  const writePendingDocIdsFile = async () => {
    const api = requireNativeHost()
    if (pendingDocIds.size === 0) {
      if (await api.vaultExists(VAULT_DOC_PENDING_FILE)) {
        await api.vaultDelete(VAULT_DOC_PENDING_FILE).catch(() => undefined)
      }
      return
    }
    await api.vaultMkdir(VAULT_META_DIR)
    const payload: PendingDocPayload = {
      version: 1,
      docIds: [...pendingDocIds],
      updatedAt: Date.now(),
    }
    await api.vaultWriteText(VAULT_DOC_PENDING_FILE, JSON.stringify(payload))
  }

  const writeDocMetaFile = async (docId: string, entryOverride?: ManifestDocEntryV2) => {
    const masterKey = requireMasterKey()
    if (!state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const entry = entryOverride ?? state.manifest.docs[docId]
    const relativePath = docMetaPath(docId)

    if (!entry) {
      await api.vaultDelete(relativePath).catch(() => undefined)
      pendingDocIds.delete(docId)
      return
    }

    await api.vaultMkdir(VAULT_META_DIR)
    const payload: DocMetaPayload = { version: 1, entry }
    markLocalWrite?.(relativePath)
    await api.vaultWriteBinaryBase64(relativePath, await encryptJsonToBase64(payload, masterKey))
    pendingDocIds.add(docId)
    markDocIndexDirty()
  }

  const writeDocIndexNow = async () => {
    if (pendingDocIndexWrite) {
      await pendingDocIndexWrite.catch(() => undefined)
      if (persistedDocIndexVersion === docIndexVersion) return
    }
    const masterKey = requireMasterKey()
    if (!state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()

    const version = docIndexVersion
    const idsAtSnapshot = new Set(pendingDocIds)
    const docsAtSnapshot = { ...state.manifest.docs }

    const task = (async () => {
      await api.vaultMkdir(VAULT_META_DIR)
      const payload: DocIndexPayload = { version: 1, docs: docsAtSnapshot }
      markLocalWrite?.(VAULT_DOC_INDEX_FILE)
      await api.vaultWriteBinaryBase64(VAULT_DOC_INDEX_FILE, await encryptJsonToBase64(payload, masterKey))
      for (const id of idsAtSnapshot) {
        pendingDocIds.delete(id)
      }
      await writePendingDocIdsFile()
      if (version > persistedDocIndexVersion) {
        persistedDocIndexVersion = version
      }
    })()

    pendingDocIndexWrite = task
    try {
      await task
    } finally {
      if (pendingDocIndexWrite === task) {
        pendingDocIndexWrite = null
      }
    }
  }

  const scheduleDocIndexFlush = () => {
    if (docIndexFlushTimer) return
    docIndexFlushTimer = setTimeout(() => {
      docIndexFlushTimer = null
      void writeDocIndexNow().catch((error) => {
        console.warn('[Vault] Failed to flush document index', error)
      })
    }, DOC_INDEX_WRITE_DEBOUNCE_MS)
  }

  const flushManifestIndex = async () => {
    clearDocIndexFlushTimer()
    if (pendingDocIndexWrite) {
      await pendingDocIndexWrite.catch(() => undefined)
    }
    if (pendingDocIds.size === 0 && persistedDocIndexVersion === docIndexVersion) return
    await writeDocIndexNow()
  }

  const loadDocIndex = async () => {
    const masterKey = requireMasterKey()
    const api = requireNativeHost()
    let docs: Record<string, ManifestDocEntryV2> = {}

    if (await api.vaultExists(VAULT_DOC_INDEX_FILE)) {
      const base64 = await api.vaultReadBinaryBase64(VAULT_DOC_INDEX_FILE)
      const payload = await decryptJsonFromBase64<DocIndexPayload>(base64, masterKey)
      docs = payload?.docs || {}
    }

    if (await api.vaultExists(VAULT_DOC_PENDING_FILE)) {
      const pending = JSON.parse(await api.vaultReadText(VAULT_DOC_PENDING_FILE)) as PendingDocPayload
      const docIds = Array.isArray(pending?.docIds) ? pending.docIds : []
      for (const docId of docIds) {
        const relativePath = docMetaPath(docId)
        if (!await api.vaultExists(relativePath)) {
          delete docs[docId]
          continue
        }
        const base64 = await api.vaultReadBinaryBase64(relativePath)
        const payload = await decryptJsonFromBase64<DocMetaPayload>(base64, masterKey)
        if (payload?.entry) {
          docs[docId] = payload.entry
        }
      }
      pendingDocIds = new Set(docIds)
      markDocIndexDirty()
    }

    return docs
  }

  const migrateToSplitLayout = async () => {
    if (!state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    await api.vaultMkdir(VAULT_META_DIR)

    for (const docId of Object.keys(state.manifest.docs)) {
      await writeDocMetaFile(docId)
    }

    pendingDocIds = new Set()
    markDocIndexDirty()
    await writeDocIndexNow()
    markManifestDirty()
  }

  const loadManifest = async () => {
    if (!state.masterKey) throw new Error('No master key')
    const api = requireNativeHost()
    resetManifestCache()

    if (!await api.vaultExists('manifest.enc')) {
      state.manifest = defaultEmptyManifest()
      clearKeyCache(docKeyCache)
      markManifestDirty()
      await flushManifestIndex()
      await saveManifest()
      markManifestPersisted()
      return
    }

    const manifestBase64 = await api.vaultReadBinaryBase64('manifest.enc')
    const raw = await decryptJsonFromBase64<ManifestV1 | ManifestV2 & { schemaVersion?: number }>(manifestBase64, state.masterKey)
    assertSupportedManifestVersion(raw as ManifestV1)
    const isSplitLayout = (raw as { schemaVersion?: number }).schemaVersion === MANIFEST_SCHEMA_VERSION
    clearKeyCache(docKeyCache)

    if (isSplitLayout) {
      const docs = await loadDocIndex()
      state.manifest = normalizeManifest({ ...(raw as ManifestV2), docs })
      markManifestPersisted()
      if (pendingDocIds.size > 0) {
        await flushManifestIndex()
      }
      return
    }

    // 旧布局：文档条目还在 manifest.enc 里，一次性拆成 meta/ 目录。
    state.manifest = normalizeManifest(raw as ManifestV1 | ManifestV2)
    await backupLegacyManifest(manifestBase64)
    await migrateToSplitLayout()
    await saveManifest({ queueRemote: false })
    markManifestPersisted()
  }

  const writeManifestToDisk = async () => {
    const api = requireNativeHost()
    const snapshot = await serializeManifestSnapshot()
    markLocalWrite?.('manifest.enc')
    await api.vaultWriteBinaryBase64('manifest.enc', snapshot.base64)
    if (snapshot.generation === manifestGeneration && snapshot.version === manifestVersion) {
      persistedManifestVersion = snapshot.version
    }
    return snapshot.base64
  }

  const saveManifest = async (options: { queueRemote?: boolean; flushIndex?: boolean } = {}) => {
    requireMasterKey()
    if (!state.manifest) throw new Error('Vault is locked')

    // 只有 manifest 真的变了才写盘；并发调用共享同一次写入。
    if (persistedManifestVersion !== manifestVersion) {
      if (pendingManifestWrite) {
        await pendingManifestWrite.catch(() => undefined)
      }
      if (persistedManifestVersion !== manifestVersion) {
        const task = writeManifestToDisk()
        pendingManifestWrite = task
        try {
          await task
        } finally {
          if (pendingManifestWrite === task) {
            pendingManifestWrite = null
          }
        }
      }
    }

    if (dirtyDocIds.size > 0) {
      const ids = [...dirtyDocIds]
      for (const docId of ids) {
        dirtyDocIds.delete(docId)
        pendingDocIds.add(docId)
      }
      // 先把 docId 记进 pending 再写单篇文件：
      // 任何时刻崩溃，解锁回放都只会读到「旧条目」或「新条目」，不会漏掉这次修改。
      await writePendingDocIdsFile()
      for (const docId of ids) {
        await writeDocMetaFile(docId)
      }
    }

    if (options.flushIndex) {
      await flushManifestIndex()
    } else if (docIndexVersion !== persistedDocIndexVersion) {
      scheduleDocIndexFlush()
    }

    if (options.queueRemote !== false) {
      await syncOutbox.enqueueManifest()
    }
  }

  const ensureDocumentEntry = async (
    docId: string,
    queueRemote = true,
    options: { saveManifest?: boolean } = {},
  ) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()

    const existing = state.manifest.docs[docId]
    if (existing) return existing

    const docKey = await cryptoService.generateKey()
    const wrapped = await cryptoService.encryptBytes(docKey, state.masterKey)
    const emptyContent = ''
    const revisionId = createRevisionId()
    const entry: ManifestDocEntryV2 = {
      file: `docs/d_${docId}.enc`,
      updatedAt: Date.now(),
      revision: 1,
      lastSyncedRevision: 0,
      revisionId,
      contentHash: await hashContent(emptyContent),
      lastWriterDeviceId: getDeviceId(),
      docKeyEnc: bytesToBase64(wrapped),
    }
    state.manifest.docs[docId] = entry
    markDocEntryDirty(docId)
    docKeyCache.set(docId, docKey)

    const emptyDoc = {
      version: 1,
      meta: { title: '', createdAt: Date.now(), updatedAt: Date.now() },
      content: emptyContent,
    }
    const base64 = bytesToBase64(await cryptoService.encryptBytes(encoder.encode(JSON.stringify(emptyDoc)), docKey))
    markLocalWrite?.(entry.file)
    await api.vaultWriteBinaryBase64(entry.file, base64)
    // writeDocumentContent 会在写完正文后统一落盘，这里可以省掉一次全量 manifest 写入。
    if (options.saveManifest !== false) {
      await saveManifest({ queueRemote: false })
    }

    if (queueRemote) {
      await syncOutbox.enqueueUpload({
        relativePath: entry.file,
        base64Data: base64,
        docId,
        revision: entry.revision,
        revisionId: entry.revisionId,
        content: emptyContent,
        contentHash: entry.contentHash,
        baseRevisionId: revisionId,
        baseContent: emptyContent,
        baseContentHash: entry.contentHash,
      })
      await syncOutbox.enqueueDocMeta(docId)
      await syncOutbox.enqueueDocIndex()
    }

    return entry
  }

  const getDocKey = async (docId: string) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const cached = docKeyCache.get(docId)
    if (cached) return cached
    const entry = state.manifest.docs[docId]
    if (!entry) throw new Error('Document not found in manifest')
    const decrypted = await cryptoService.decryptBytes(base64ToBytes(entry.docKeyEnc), state.masterKey)
    docKeyCache.set(docId, decrypted)
    return decrypted
  }

  const readDocumentContent = async (docId: string) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const entry = state.manifest.docs[docId]
    if (!entry) return ''
    const docKey = await getDocKey(docId)
    const decrypted = await cryptoService.decryptBytes(base64ToBytes(await api.vaultReadBinaryBase64(entry.file)), docKey)
    const json = JSON.parse(decoder.decode(decrypted)) as any
    return typeof json?.content === 'string' ? json.content : ''
  }

  const writeDocumentContent = async (
    docId: string,
    title: string,
    content: string,
    options: { queueRemote?: boolean; preserveRevisionId?: boolean; parentRevisionId?: string } = {},
  ) => queueDocumentWrite(docId, async () => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const entry = await ensureDocumentEntry(docId, false, { saveManifest: false })
    const docKey = await getDocKey(docId)
    const previousRevisionId = entry.revisionId
    const baseContent = await readDocumentContent(docId).catch(() => '')
    const baseContentHash = await hashContent(baseContent)
    const now = Date.now()
    const base64 = bytesToBase64(await cryptoService.encryptBytes(
      encoder.encode(JSON.stringify({ version: 1, meta: { title, updatedAt: now }, content })),
      docKey
    ))
    markLocalWrite?.(entry.file)
    await api.vaultWriteBinaryBase64(entry.file, base64)

    entry.updatedAt = now
    entry.revision = ensureDocRevision(entry) + 1
    if (!options.preserveRevisionId) {
      entry.parentRevisionId = options.parentRevisionId || previousRevisionId
      entry.revisionId = createRevisionId()
    }
    entry.contentHash = await hashContent(content)
    entry.lastWriterDeviceId = getDeviceId()
    entry.deleted = false
    markDocEntryDirty(docId)
    await saveManifest({ queueRemote: false })

    if (options.queueRemote !== false) {
      await syncOutbox.enqueueUpload({
        relativePath: entry.file,
        base64Data: base64,
        docId,
        revision: entry.revision,
        revisionId: entry.revisionId,
        content,
        contentHash: entry.contentHash,
        baseRevisionId: previousRevisionId,
        baseContent,
        baseContentHash,
      })
      await syncOutbox.enqueueDocMeta(docId)
      await syncOutbox.enqueueDocIndex()
    }
  })

  const deleteDocument = async (docId: string) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const entry = state.manifest.docs[docId]
    if (!entry) return

    const from = entry.file
    const to = `trash/d_${docId}.enc`
    if (from !== to) {
      markLocalWrite?.(from)
      markLocalWrite?.(to)
      await api.vaultRename(from, to)
      entry.file = to
    }
    entry.deleted = true
    entry.deletedAt = Date.now()
    entry.updatedAt = Date.now()
    entry.revision = ensureDocRevision(entry) + 1
    entry.parentRevisionId = entry.revisionId
    entry.revisionId = createRevisionId()
    entry.lastWriterDeviceId = getDeviceId()
    markDocEntryDirty(docId)
    await saveManifest({ queueRemote: false })

    if (from !== to) {
      await syncOutbox.enqueueDelete(from)
    }
    await syncOutbox.enqueueUpload({
      relativePath: to,
      base64Data: await api.vaultReadBinaryBase64(to),
      docId,
      revision: entry.revision,
      revisionId: entry.revisionId,
      contentHash: entry.contentHash,
      baseRevisionId: entry.parentRevisionId,
      baseContent: '',
      baseContentHash: entry.contentHash,
    })
    await syncOutbox.enqueueDocMeta(docId)
    await syncOutbox.enqueueDocIndex()
  }

  const restoreDocument = async (docId: string) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const entry = state.manifest.docs[docId]
    if (!entry) return

    const from = entry.file
    const to = `docs/d_${docId}.enc`
    if (from !== to) {
      markLocalWrite?.(from)
      markLocalWrite?.(to)
      await api.vaultRename(from, to)
      entry.file = to
    }
    entry.deleted = false
    entry.deletedAt = undefined
    entry.updatedAt = Date.now()
    entry.revision = ensureDocRevision(entry) + 1
    entry.parentRevisionId = entry.revisionId
    entry.revisionId = createRevisionId()
    entry.lastWriterDeviceId = getDeviceId()
    markDocEntryDirty(docId)
    await saveManifest({ queueRemote: false })

    if (from !== to) {
      await syncOutbox.enqueueDelete(from)
    }
    await syncOutbox.enqueueUpload({
      relativePath: to,
      base64Data: await api.vaultReadBinaryBase64(to),
      docId,
      revision: entry.revision,
      revisionId: entry.revisionId,
      contentHash: entry.contentHash,
      baseRevisionId: entry.parentRevisionId,
      baseContent: '',
      baseContentHash: entry.contentHash,
    })
    await syncOutbox.enqueueDocMeta(docId)
    await syncOutbox.enqueueDocIndex()
  }

  const purgeDocument = async (docId: string) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const entry = state.manifest.docs[docId]
    if (!entry) return
    const deletedFile = entry.file
    markLocalWrite?.(deletedFile)
    await api.vaultDelete(entry.file)
    delete state.manifest.docs[docId]
    markDocEntryDirty(docId)
    deleteCachedKey(docKeyCache, docId)
    await saveManifest({ queueRemote: false })
    // 先发布已移除该文档的索引，再删对象，避免其他设备读到「索引有、文件没了」的中间态。
    await syncOutbox.enqueueDocIndex()
    await syncOutbox.enqueueDelete(deletedFile)
    await syncOutbox.enqueueDelete(docMetaPath(docId))
  }

  const copyDocument = async (sourceDocId: string, targetDocId: string) => {
    await writeDocumentContent(targetDocId, '', await readDocumentContent(sourceDocId))
  }

  const updateIndex = async (
    nodes: any[],
    expandedFolders?: string[],
    options: { queueRemote?: boolean } = {},
  ) => {
    if (!state.isUnlocked || !state.masterKey) throw new Error('Vault is locked')
    if (!state.manifest) {
      state.manifest = defaultEmptyManifest()
    }
    // 仅展开/收起文件夹时树结构没变，不需要触发远端同步。
    const nodesChanged = JSON.stringify(state.manifest.nodes || []) !== JSON.stringify(nodes || [])
    state.manifest.nodes = nodes
    if (expandedFolders) {
      state.manifest.expandedFolders = expandedFolders
    }
    markManifestDirty()
    await saveManifest({ queueRemote: options.queueRemote ?? nodesChanged })
  }

  /** 清理超过保留期的墓碑（已删除文档），返回被清理的 docId。 */
  const compactManifest = async (retentionMs = 30 * 24 * 60 * 60 * 1000) => {
    if (!state.isUnlocked || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    const now = Date.now()
    const removed: Array<{ docId: string; file?: string }> = []

    for (const [docId, entry] of Object.entries(state.manifest.docs)) {
      if (!entry.deleted) continue
      if (!entry.deletedAt || now - entry.deletedAt < retentionMs) continue
      removed.push({ docId, file: entry.file })
    }

    if (removed.length === 0) return []

    for (const { docId, file } of removed) {
      if (file) {
        markLocalWrite?.(file)
        await api.vaultDelete(file).catch(() => undefined)
      }
      delete state.manifest.docs[docId]
      markDocEntryDirty(docId)
      deleteCachedKey(docKeyCache, docId)
    }

    await saveManifest({ queueRemote: false, flushIndex: true })
    // 先发布移除后的索引，再删除远端对象。
    await syncOutbox.enqueueDocIndex()
    for (const { docId, file } of removed) {
      if (file) await syncOutbox.enqueueDelete(file)
      await syncOutbox.enqueueDelete(docMetaPath(docId))
    }
    return removed.map(({ docId }) => docId)
  }

  const createVaultDirectories = async () => {
    const api = requireNativeHost()
    await api.vaultMkdir('docs')
    await api.vaultMkdir('assets')
    await api.vaultMkdir('trash')
    await api.vaultMkdir('locks')
    await api.vaultMkdir(VAULT_META_DIR)
  }

  return {
    serializeManifest,
    parseManifestBase64,
    parseDocIndexBase64,
    parseDocMetaBase64,
    writeVaultConfig,
    writeVaultText,
    refreshVaultConfig,
    loadManifest,
    saveManifest,
    flushManifestIndex,
    writeDocMetaFile,
    markManifestDirty,
    markDocEntryDirty,
    markDocIndexDirty,
    resetManifestCache,
    ensureDocumentEntry,
    getDocKey,
    readDocumentContent,
    writeDocumentContent,
    deleteDocument,
    restoreDocument,
    purgeDocument,
    copyDocument,
    updateIndex,
    compactManifest,
    createVaultDirectories,
  }
}
