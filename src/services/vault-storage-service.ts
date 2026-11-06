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

const SUPPORTED_VAULT_CONFIG_VERSION = 1
const SUPPORTED_MANIFEST_VERSION = 1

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

  const serializeManifest = async () => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const plain = encoder.encode(JSON.stringify(state.manifest))
    const encrypted = await cryptoService.encryptBytes(plain, state.masterKey)
    return bytesToBase64(encrypted)
  }

  const parseManifestBase64 = async (base64: string) => {
    if (!state.masterKey) throw new Error('No master key')
    const bytes = base64ToBytes(base64)
    const decrypted = await cryptoService.decryptBytes(bytes, state.masterKey)
    const manifest = JSON.parse(decoder.decode(decrypted)) as ManifestV1 | ManifestV2
    assertSupportedManifestVersion(manifest)
    return normalizeManifest(manifest)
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

  const loadManifest = async () => {
    if (!state.masterKey) throw new Error('No master key')
    const api = requireNativeHost()

    if (!await api.vaultExists('manifest.enc')) {
      state.manifest = defaultEmptyManifest()
      clearKeyCache(docKeyCache)
      await saveManifest()
      return
    }

    const manifestBase64 = await api.vaultReadBinaryBase64('manifest.enc')
    const manifestBytes = base64ToBytes(manifestBase64)
    const decrypted = await cryptoService.decryptBytes(manifestBytes, state.masterKey)
    const rawManifest = JSON.parse(decoder.decode(decrypted)) as ManifestV1 | ManifestV2
    assertSupportedManifestVersion(rawManifest)
    const wasLegacy = (rawManifest as any).schemaVersion !== 2
    state.manifest = normalizeManifest(rawManifest)
    clearKeyCache(docKeyCache)

    if (wasLegacy) {
      await backupLegacyManifest(manifestBase64)
      await saveManifest({ queueRemote: false })
    }
  }

  const saveManifest = async (options: { queueRemote?: boolean } = {}) => {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const api = requireNativeHost()
    markLocalWrite?.('manifest.enc')
    await api.vaultWriteBinaryBase64('manifest.enc', await serializeManifest())
    if (options.queueRemote !== false) {
      await syncOutbox.enqueueManifest()
    }
  }

  const ensureDocumentEntry = async (docId: string, queueRemote = true) => {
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
    docKeyCache.set(docId, docKey)

    const emptyDoc = {
      version: 1,
      meta: { title: '', createdAt: Date.now(), updatedAt: Date.now() },
      content: emptyContent,
    }
    const base64 = bytesToBase64(await cryptoService.encryptBytes(encoder.encode(JSON.stringify(emptyDoc)), docKey))
    markLocalWrite?.(entry.file)
    await api.vaultWriteBinaryBase64(entry.file, base64)
    await saveManifest({ queueRemote: false })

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
      await syncOutbox.enqueueManifest()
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
    const entry = await ensureDocumentEntry(docId, false)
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
      await syncOutbox.enqueueManifest()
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
    await syncOutbox.enqueueManifest()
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
    await syncOutbox.enqueueManifest()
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
    deleteCachedKey(docKeyCache, docId)
    await saveManifest({ queueRemote: false })
    await syncOutbox.enqueueDelete(deletedFile)
    await syncOutbox.enqueueManifest()
  }

  const copyDocument = async (sourceDocId: string, targetDocId: string) => {
    await writeDocumentContent(targetDocId, '', await readDocumentContent(sourceDocId))
  }

  const updateIndex = async (nodes: any[], expandedFolders?: string[]) => {
    if (!state.isUnlocked || !state.masterKey) throw new Error('Vault is locked')
    if (!state.manifest) {
      state.manifest = defaultEmptyManifest()
    }
    state.manifest.nodes = nodes
    if (expandedFolders) {
      state.manifest.expandedFolders = expandedFolders
    }
    await saveManifest()
  }

  const createVaultDirectories = async () => {
    const api = requireNativeHost()
    await api.vaultMkdir('docs')
    await api.vaultMkdir('assets')
    await api.vaultMkdir('trash')
    await api.vaultMkdir('locks')
  }

  return {
    serializeManifest,
    parseManifestBase64,
    writeVaultConfig,
    writeVaultText,
    refreshVaultConfig,
    loadManifest,
    saveManifest,
    ensureDocumentEntry,
    getDocKey,
    readDocumentContent,
    writeDocumentContent,
    deleteDocument,
    restoreDocument,
    purgeDocument,
    copyDocument,
    updateIndex,
    createVaultDirectories,
  }
}
