import { defineStore } from 'pinia'
import { reactive } from 'vue'
import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import { createLogger } from '@/services/logger-service'
import { cryptoService } from '../utils/crypto'
import { useSettingsStore } from './settings'
import type { S3Config, S3ConfigInput } from './settings'
import type { S3UploadPayload } from '@/platform/host/types'
import {
  UnsupportedVaultKdfError,
  type ManifestDocEntryV2,
  type ManifestV1,
  type ManifestV2,
  type VaultConfigV1,
  type VaultManifest,
  type VaultState,
} from '@/services/vault-types'
import { createVaultRemoteSyncService, type FullRemoteSyncProgress } from '@/services/vault-remote-sync-service'
import {
  deriveSyncMode,
  isAccountBoundSharing,
  loadSyncModeMap,
  saveSyncMode,
  type VaultSyncMode,
} from '@/services/sync-mode'
import { createVaultStorageService } from '@/services/vault-storage-service'
import { createAccountVaultTransport } from '@/services/account-vault-transport'
import { teamService } from '@/services/team-service'
import { useAccountStore } from './account'
import { toS3DiagnosticError } from '@/utils/s3-diagnostics'
import { useTelemetryStore } from './telemetry'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const logger = createLogger('VaultStore')
const MASTER_KEY_SIZE_BYTES = 32
const SUPPORTED_VAULT_CONFIG_VERSION = 1
const DEVICE_ID_STORAGE_KEY = 'nokuo-sync-device-id'
const LEGACY_DEVICE_ID_STORAGE_KEY = 'melon-sync-device-id'
const AUTO_LOCK_DURATION_STORAGE_KEY = 'nokuo_auto_lock_duration'
const LEGACY_AUTO_LOCK_DURATION_STORAGE_KEY = 'melon_auto_lock_duration'
const RESTORE_REPLACE_TARGETS = [
  'vault.json',
  'manifest.enc',
  'meta',
  'docs',
  'assets',
  'trash',
  'locks',
  'dev-workspace',
] as const

const bytesToBase64 = (bytes: Uint8Array) => {
  const binString = Array.from(bytes, (x) => String.fromCharCode(x)).join("");
  return btoa(binString);
}

const base64ToBytes = (base64: string) => {
  const binString = atob(base64);
  return Uint8Array.from(binString, (m) => m.codePointAt(0)!);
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

const telemetryErrorCode = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error || '').toLowerCase()
  if (message.includes('ciphertext cannot be decrypted')) return 'decrypt_failed'
  if (message.includes('unsupported manifest version')) return 'unsupported_manifest_version'
  if (message.includes('unsupported vault config version')) return 'unsupported_vault_config_version'
  if (message.includes('permission')) return 'permission_denied'
  if (message.includes('not found')) return 'not_found'
  return fallback
}

const requireNativeHost = () => {
  if (!host.runtime.hasNativeHost) throw new Error('native host unavailable')
  return {
    selectVaultDirectory: () => host.dialog.selectVaultDirectory(),
    vaultGetRoot: () => host.vault.getRoot(),
    vaultSetRoot: (vaultPath: string | null) => host.vault.setRoot(vaultPath),
    vaultExists: (relativePath: string) => host.vault.exists(relativePath),
    vaultMkdir: (relativePath: string) => host.vault.mkdir(relativePath),
    vaultReadText: (relativePath: string) => host.vault.readText(relativePath),
    vaultWriteText: (relativePath: string, content: string) => host.vault.writeText(relativePath, content),
    vaultReadBinaryBase64: (relativePath: string) => host.vault.readBinaryBase64(relativePath),
    vaultWriteBinaryBase64: (relativePath: string, base64: string) => host.vault.writeBinaryBase64(relativePath, base64),
    vaultRename: (fromRelativePath: string, toRelativePath: string) => host.vault.rename(fromRelativePath, toRelativePath),
    vaultDelete: (relativePath: string) => host.vault.delete(relativePath),
    s3Upload: (file: S3UploadPayload, config: S3Config) => host.s3.upload(file, config),
    s3DeleteFile: (key: string, config: S3Config) => host.s3.deleteFile(key, config),
    s3ListFiles: (prefix: string, config: S3Config) => host.s3.listFiles(prefix, config),
    s3DownloadFile: (key: string, config: S3Config) => host.s3.downloadFile(key, config),
  }
}

const kdfToLibsodiumParams = (cfg: VaultConfigV1) => {
  const params = cfg.kdf?.params
  if (!params || !Number.isSafeInteger(params.memory)) throw new UnsupportedVaultKdfError()
  return { opslimit: params.iterations, memlimit: params.memory * 1024 }
}

const derivePasswordWrappingKey = async (password: string, config: VaultConfigV1) => {
  return cryptoService.deriveKey(password, config.kdf.salt, kdfToLibsodiumParams(config))
}

const encryptMasterKey = async (masterKey: Uint8Array, wrappingKey: Uint8Array) => {
  return cryptoService.encrypt(bytesToBase64(masterKey), wrappingKey)
}

type MasterKeyEnvelope = Awaited<ReturnType<typeof encryptMasterKey>>

const passwordMatchesVault = async (
  password: string,
  config: VaultConfigV1,
  masterKey: Uint8Array,
) => {
  const { key: passwordKey } = await derivePasswordWrappingKey(password, config)
  let decryptedMk: Uint8Array | null = null

  try {
    if (config.keys) {
      const mkBase64 = await cryptoService.decrypt(
        {
          ciphertext: config.keys.masterKeyEnc,
          nonce: config.keys.masterKeyNonce,
        },
        passwordKey,
      )
      decryptedMk = base64ToBytes(mkBase64)
      const a = await cryptoService.hashKey(decryptedMk)
      const b = await cryptoService.hashKey(masterKey)
      return a === b
    }

    const a = await cryptoService.hashKey(passwordKey)
    const b = await cryptoService.hashKey(masterKey)
    return a === b
  } finally {
    zeroBytes(passwordKey)
    zeroBytes(decryptedMk)
  }
}

const assertSupportedVaultConfigVersion = (config: VaultConfigV1) => {
  if (config.version !== SUPPORTED_VAULT_CONFIG_VERSION) {
    throw new Error(`Unsupported vault config version: ${config.version}`)
  }
}

const generateRecoveryKey = () => {
  const bytes = new Uint8Array(10) // 20 hex chars
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase()
  // Format: VAULT-XXXX-XXXX-XXXX-XXXX
  return `VAULT-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`
}

const defaultVaultConfig = async (password: string): Promise<{ config: VaultConfigV1; masterKey: Uint8Array; recoveryKey: string }> => {
  const config: VaultConfigV1 = {
    version: 1,
    vaultId: crypto.randomUUID(),
    kdf: {
      alg: 'argon2id',
      salt: '', // Will be set by deriveKey
      params: {
        memory: 65536,
        iterations: 3,
        parallelism: 2
      }
    },
    crypto: { alg: 'XChaCha20-Poly1305' },
    createdAt: Date.now()
  }

  // 1. Generate Master Key (DEK)
  const masterKey = await cryptoService.generateKey()
  if (masterKey.length !== MASTER_KEY_SIZE_BYTES) {
    throw new Error('Invalid master key size')
  }

  // 2. Derive Password Key (KEK 1)
  const { key: passwordKey, salt: passwordSalt } = await derivePasswordWrappingKey(password, config)
  config.kdf.salt = passwordSalt

  let recoveryKeyKek: Uint8Array | null = null
  try {
    // 3. Encrypt Master Key with Password Key
    const mkEncPass = await encryptMasterKey(masterKey, passwordKey)

    // 4. Generate Recovery Key
    const recoveryKey = generateRecoveryKey()
    const recoverySaltBytes = crypto.getRandomValues(new Uint8Array(16))
    const recoverySalt = Array.from(recoverySaltBytes).map(b => b.toString(16).padStart(2, '0')).join('')

    // 5. Derive Recovery Key KEK (KEK 2)
    // Use fixed params for recovery key derivation to ensure consistency
    ;({ key: recoveryKeyKek } = await cryptoService.deriveKey(recoveryKey, recoverySalt, kdfToLibsodiumParams(config)))

    // 6. Encrypt Master Key with Recovery Key KEK
    const mkEncRecovery = await encryptMasterKey(masterKey, recoveryKeyKek)

    config.keys = {
      masterKeyEnc: mkEncPass.ciphertext,
      masterKeyNonce: mkEncPass.nonce,
      masterKeyByRecoveryEnc: mkEncRecovery.ciphertext,
      masterKeyByRecoveryNonce: mkEncRecovery.nonce,
      recoverySalt: recoverySalt
    }

    return { config, masterKey, recoveryKey }
  } finally {
    zeroBytes(passwordKey)
    zeroBytes(recoveryKeyKek)
  }
}

const getOrCreateDeviceId = () => {
  let deviceId = browserStorage.getStringWithFallback(DEVICE_ID_STORAGE_KEY, LEGACY_DEVICE_ID_STORAGE_KEY)
  if (!deviceId) {
    deviceId = crypto.randomUUID()
    browserStorage.setString(DEVICE_ID_STORAGE_KEY, deviceId)
  }
  return deviceId
}

const createRevisionId = () => `${Date.now()}:${getOrCreateDeviceId()}:${crypto.randomUUID()}`

const hashContent = async (content: string) => {
  const bytes = encoder.encode(content)
  if (crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
  }

  let hash = 2166136261
  for (const byte of bytes) {
    hash ^= byte
    hash = Math.imul(hash, 16777619)
  }
  return `fnv1a:${(hash >>> 0).toString(16)}`
}

const defaultEmptyManifest = (): VaultManifest => {
  return {
    version: 1,
    schemaVersion: 2,
    deviceId: getOrCreateDeviceId(),
    nodes: [],
    expandedFolders: [],
    docs: {},
    assets: {}
  }
}

export const useVaultStore = defineStore('vault', () => {
  const state = reactive<VaultState>({
    vaultRoot: null,
    vaultConfig: null,
    isUnlocked: false,
    masterKey: null,
    manifest: null,
    currentDocId: null,
    autoLockDuration: parseInt(browserStorage.getStringWithFallback(AUTO_LOCK_DURATION_STORAGE_KEY, LEGACY_AUTO_LOCK_DURATION_STORAGE_KEY) || '0', 10),
    lastVerifiedTime: 0
  })
  const restoreProgress = reactive({
    active: false,
    totalFiles: 0,
    completedFiles: 0,
    currentFile: '',
  })
  
  // Track if we have performed the initial load from the native host.
  let isInitialized = false

  const docKeyCache = new Map<string, Uint8Array>()
  const recentLocalWrites = new Map<string, number>()

  const normalizeLocalWritePath = (relativePath: string) => relativePath.replace(/\\/g, '/')

  const pruneRecentLocalWrites = (ttlMs = 5000) => {
    const now = Date.now()
    for (const [path, writtenAt] of recentLocalWrites.entries()) {
      if (now - writtenAt > ttlMs) {
        recentLocalWrites.delete(path)
      }
    }
  }

  const markLocalWrite = (relativePath: string) => {
    pruneRecentLocalWrites()
    recentLocalWrites.set(normalizeLocalWritePath(relativePath), Date.now())
  }

  const wasRecentlyWrittenLocally = (relativePath: string, ttlMs = 5000) => {
    const normalizedPath = normalizeLocalWritePath(relativePath)
    const now = Date.now()

    pruneRecentLocalWrites(ttlMs)

    const writtenAt = recentLocalWrites.get(normalizedPath)
    return typeof writtenAt === 'number' && now - writtenAt <= ttlMs
  }

  const normalizeManifest = (manifest: ManifestV1 | ManifestV2): VaultManifest => {
    const deviceId = (manifest as ManifestV2).deviceId || getOrCreateDeviceId()
    const docs: Record<string, ManifestDocEntryV2> = {}

    Object.entries(manifest.docs || {}).forEach(([docId, entry]) => {
      if (!entry.revision || entry.revision < 1) {
        entry.revision = 1
      }
      if (entry.lastSyncedRevision === undefined || entry.lastSyncedRevision < 0) {
        entry.lastSyncedRevision = 0
      }
      docs[docId] = {
        ...entry,
        revisionId: (entry as ManifestDocEntryV2).revisionId || `legacy:${docId}:${entry.revision}`,
        parentRevisionId: (entry as ManifestDocEntryV2).parentRevisionId,
        contentHash: (entry as ManifestDocEntryV2).contentHash || '',
        lastWriterDeviceId: (entry as ManifestDocEntryV2).lastWriterDeviceId || deviceId,
      }
    })

    return {
      version: 1,
      schemaVersion: 2,
      deviceId,
      nodes: Array.isArray(manifest.nodes) ? manifest.nodes : [],
      expandedFolders: Array.isArray(manifest.expandedFolders) ? manifest.expandedFolders : [],
      docs,
      assets: manifest.assets || {},
    }
  }

  const ensureDocRevision = (entry: { revision: number }) => {
    if (!entry.revision || entry.revision < 1) {
      entry.revision = 1
    }
    return entry.revision
  }

  const getS3Config = (config?: S3ConfigInput) => {
    const settingsStore = useSettingsStore()
    return settingsStore.getS3ConfigSnapshot(config)
  }

  const isAccountBound = () => isAccountBoundSharing(state.vaultConfig?.sharing)

  const getSyncMode = (): VaultSyncMode => deriveSyncMode({
    vaultId: state.vaultConfig?.vaultId ?? null,
    sharing: state.vaultConfig?.sharing,
    s3: getS3Config(),
    modeMap: loadSyncModeMap(),
  })

  // 首次打开库时把派生模式回填到设备级映射；不改旧标志与 sharing，避免静默开启上传通道。
  const backfillSyncMode = () => {
    const vaultId = state.vaultConfig?.vaultId
    if (!vaultId) return
    const modeMap = loadSyncModeMap()
    if (!(vaultId in modeMap)) {
      saveSyncMode(vaultId, deriveSyncMode({
        vaultId,
        sharing: state.vaultConfig?.sharing,
        s3: getS3Config(),
        modeMap,
      }))
    }
  }

  const isRemoteSyncActive = () => {
    if (!host.runtime.hasNativeHost || !state.vaultConfig) return false
    const mode = getSyncMode()
    if (mode === 'account') return true
    if (mode === 's3') {
      const config = getS3Config()
      return config.enabled && config.syncEnabled
    }
    return false
  }

  const buildS3ObjectKey = (relativePath: string) => {
    if (!state.vaultConfig) {
      throw new Error('Vault config not loaded')
    }
    const cleanRelativePath = relativePath.replace(/\\/g, '/')
    const sharing = state.vaultConfig.sharing
    if (sharing?.mode === 'team' && sharing.teamId) {
      const prefix = sharing.storagePrefix || `teams/${sharing.teamId}/vaults/${state.vaultConfig.vaultId}`
      return `${prefix.replace(/\/+$/, '')}/${cleanRelativePath}`
    }
    return `vaults/${state.vaultConfig.vaultId}/${cleanRelativePath}`
  }

  const canWriteCurrentVault = () => {
    const sharing = state.vaultConfig?.sharing
    if (sharing?.mode !== 'team') return true
    return sharing.role === 'owner' || sharing.role === 'admin' || sharing.role === 'editor'
  }

  const getRemoteSyncStatusForPath = (relativePath: string) => {
    return remoteSyncStatus[relativePath.replace(/\\/g, '/')] || { state: 'idle' as const }
  }

  const getDocRemoteSyncStatus = (docId: string) => {
    const entry = state.manifest?.docs[docId]
    if (!entry?.file) return { state: 'idle' as const }
    return getRemoteSyncStatusForPath(entry.file)
  }
  let remoteFlushDeferredUntil = 0
  const deferRemoteFlush = (durationMs: number) => {
    remoteFlushDeferredUntil = Math.max(remoteFlushDeferredUntil, Date.now() + durationMs)
  }

  let remoteSyncService: ReturnType<typeof createVaultRemoteSyncService>
  const storageService = createVaultStorageService({
    state,
    encoder,
    decoder,
    bytesToBase64,
    base64ToBytes,
    defaultEmptyManifest,
    normalizeManifest,
    ensureDocRevision,
    createRevisionId,
    getDeviceId: getOrCreateDeviceId,
    hashContent,
    requireNativeHost,
    docKeyCache,
    markLocalWrite,
    syncOutbox: {
      enqueueUpload: (operation) => remoteSyncService.syncOutbox.enqueueUpload(operation),
      enqueueDelete: (relativePath, flush) => remoteSyncService.syncOutbox.enqueueDelete(relativePath, flush),
      enqueueManifest: (flush) => remoteSyncService.syncOutbox.enqueueManifest(flush),
      enqueueDocMeta: (docId, flush) => remoteSyncService.syncOutbox.enqueueDocMeta(docId, flush),
      enqueueDocIndex: (flush) => remoteSyncService.syncOutbox.enqueueDocIndex(flush),
    },
  })
  const accountTransport = createAccountVaultTransport({
    getAccessToken: (force) => useAccountStore().getFreshAccessToken(force),
  })
  remoteSyncService = createVaultRemoteSyncService({
    state,
    ensureDocRevision,
    getS3Config,
    isRemoteSyncActive,
    accountTransport,
    buildS3ObjectKey,
    canWriteRemoteSync: canWriteCurrentVault,
    serializeManifest: storageService.serializeManifest,
    parseManifestBase64: storageService.parseManifestBase64,
    parseDocIndexBase64: storageService.parseDocIndexBase64,
    parseDocMetaBase64: storageService.parseDocMetaBase64,
    writeDocMetaFile: (docId: string) => storageService.writeDocMetaFile(docId),
    flushManifestIndex: storageService.flushManifestIndex,
    downloadVaultFile: async (relativePath: string) => {
      if (!state.isUnlocked || !state.vaultConfig) throw new Error('Vault is locked')
      const result = await remoteSyncService.downloadS3Object(buildS3ObjectKey(relativePath))
      if (!result.success) return false
      const api = requireNativeHost()
      const parts = relativePath.split(/[\\/]/)
      if (parts.length > 1) {
        const dir = parts.slice(0, -1).join('/')
        if (dir) {
          await api.vaultMkdir(dir)
        }
      }
      markLocalWrite(relativePath)
      await api.vaultWriteBinaryBase64(relativePath, result.base64)
      return true
    },
    refreshVaultConfig: storageService.refreshVaultConfig,
    loadManifest: storageService.loadManifest,
    saveManifest: storageService.saveManifest,
    markManifestDirty: storageService.markManifestDirty,
    markDocEntryDirty: storageService.markDocEntryDirty,
    markDocIndexDirty: storageService.markDocIndexDirty,
    readDocumentContent: storageService.readDocumentContent,
    writeDocumentContent: storageService.writeDocumentContent,
    shouldDeferFlush: () => Date.now() < remoteFlushDeferredUntil,
    requireNativeHost,
    docKeyCache,
    hashContent,
    markLocalWrite,
  })
  const {
    remoteSyncStatus,
    remoteSyncConflicts,
    downloadVaultFileFromS3,
    uploadDocToS3,
    downloadDocFromS3,
    resolveRemoteSyncConflict,
    pullRemoteChanges,
    flushOutbox,
    syncNow,
    uploadAllToS3,
    downloadAllFromS3,
    getRemoteSyncSummary,
    resetRemoteSyncState,
  } = remoteSyncService
  const {
    writeVaultConfig,
    writeVaultText,
    refreshVaultConfig: rawRefreshVaultConfig,
    loadManifest: rawLoadManifest,
    saveManifest: rawSaveManifest,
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
  } = storageService

  async function refreshVaultConfig() {
    await rawRefreshVaultConfig()
    backfillSyncMode()
  }

  // 外部调用方（视图、测试）可能直接改过 state.manifest，
  // 因此对外暴露的 saveManifest 保守地标记为脏，确保一定落盘。
  async function saveManifest(options: { queueRemote?: boolean; flushIndex?: boolean } = {}) {
    markManifestDirty()
    for (const docId of Object.keys(state.manifest?.docs || {})) {
      markDocEntryDirty(docId)
    }
    return rawSaveManifest(options)
  }

  async function loadManifest() {
    try {
      return await rawLoadManifest()
    } catch (error) {
      useTelemetryStore().capture('vault_load_failed', 'diagnostic', {
        result: 'failed',
        error_code: telemetryErrorCode(error, 'manifest_load_failed'),
      })
      throw error
    }
  }

  async function init() {
    if (!host.runtime.hasNativeHost || isInitialized) return
    state.vaultRoot = await host.vault.getRoot()
    await refreshVaultConfig()
    isInitialized = true
  }

  function resetInitialization() {
    isInitialized = false
  }

  async function selectVaultRoot() {
    const api = requireNativeHost()
    const dir = await api.selectVaultDirectory()
    if (!dir) return null
    await setVaultRoot(dir)
    return dir
  }

  async function setVaultRoot(vaultPath: string | null) {
    logger.info(`setVaultRoot called with: ${vaultPath}`)
    const api = requireNativeHost()
    
    // 1. Update backend
    try {
      await api.vaultSetRoot(vaultPath)
      logger.info('vaultSetRoot succeeded')
    } catch (e) {
      logger.error('Failed to set vault root in backend', e)
      // If we are clearing (disconnecting), we should proceed even if backend fails
      // to ensure UI updates. But if setting a new path, we might want to stop.
      if (vaultPath !== null) return
    }

    // 2. Update frontend state
    state.vaultRoot = vaultPath
    
    if (!vaultPath) {
      // Clear all vault-related state
      useSettingsStore().lockS3Credentials()
      useSettingsStore().lockAiCredentials()
      zeroBytes(state.masterKey)
      state.isUnlocked = false
      state.masterKey = null
      state.manifest = null
      state.vaultConfig = null
      state.currentDocId = null
      state.lastVerifiedTime = 0
      clearKeyCache(docKeyCache)
      recentLocalWrites.clear()
      resetRemoteSyncState()
      // NOTE: Do NOT reset isInitialized here. 
      // We want to prevent router guard from re-fetching the old path from backend
      // if the backend update failed or is lagging.
    } else {
      await refreshVaultConfig()
      lock() // Lock by default when switching vaults
    }
    
    logger.info('setVaultRoot complete')
  }

  async function createVault(password: string) {
    if (!state.vaultRoot) throw new Error('Vault root not set')
    const api = requireNativeHost()
    if (await api.vaultExists('vault.json')) {
      throw new Error('The selected folder already contains a Vault. Please choose another folder.')
    }

    const { config, masterKey, recoveryKey } = await defaultVaultConfig(password)
    await createVaultDirectories()

    state.vaultConfig = config
    state.masterKey = masterKey
    state.isUnlocked = true
    state.manifest = defaultEmptyManifest()
    resetManifestCache()
    clearKeyCache(docKeyCache)
    await useSettingsStore().unlockS3Credentials(state.masterKey)
    await useSettingsStore().unlockAiCredentials(state.masterKey)
    await api.vaultWriteText('vault.json', JSON.stringify(config, null, 2))
    await remoteSyncService.syncOutbox.enqueueUpload({
      relativePath: 'vault.json',
      base64Data: bytesToBase64(encoder.encode(JSON.stringify(config, null, 2))),
      contentHash: await hashContent(JSON.stringify(config, null, 2)),
      flush: 'immediate',
    })
    await saveManifest()
    return recoveryKey
  }

  async function unlockVault(password: string) {
    if (!state.vaultRoot) return false
    if (!state.vaultConfig) {
      await refreshVaultConfig()
    }
    if (!state.vaultConfig) return false
    
    let passwordKey: Uint8Array | null = null
    let passwordKeyPromotedToMasterKey = false

    try {
      ;({ key: passwordKey } = await derivePasswordWrappingKey(password, state.vaultConfig))

      let masterKey: Uint8Array
      if (state.vaultConfig.keys) {
        // V2: Decrypt Master Key
        const mkBase64 = await cryptoService.decrypt({
          ciphertext: state.vaultConfig.keys.masterKeyEnc,
          nonce: state.vaultConfig.keys.masterKeyNonce
        }, passwordKey)
        masterKey = base64ToBytes(mkBase64)
      } else {
        // V1: Legacy direct derivation
        masterKey = passwordKey
        passwordKeyPromotedToMasterKey = true
      }

      state.masterKey = masterKey
      state.isUnlocked = true
      state.lastVerifiedTime = Date.now()

      await loadManifest()
      await useSettingsStore().unlockS3Credentials(state.masterKey)
      await useSettingsStore().unlockAiCredentials(state.masterKey)
      return true
    } catch (e: unknown) {
      logger.error('Unlock failed', e)
      lock()
      // 如果是解密错误，说明密码错误
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('ciphertext cannot be decrypted')) {
          useTelemetryStore().capture('vault_unlock_failed', 'diagnostic', {
            result: 'failed',
            error_code: 'wrong_password',
          })
          // 密码错误，不抛出异常，返回 false 由 UI 处理
          return false
      }
      useTelemetryStore().capture('vault_unlock_failed', 'diagnostic', {
        result: 'failed',
        error_code: telemetryErrorCode(e, 'unlock_failed'),
      })
      throw e // 其他错误（如文件读取失败）抛出，让 UI 显示具体错误
    } finally {
      if (!passwordKeyPromotedToMasterKey) {
        zeroBytes(passwordKey)
      }
    }
  }

  async function listRemoteVaultIds(configOverride?: S3ConfigInput) {
    const config = getS3Config(configOverride)
    if (!config.enabled) throw new Error('S3 storage is not enabled')

    const result = await host.s3.listFiles('vaults/', JSON.parse(JSON.stringify(config)))
    if (!result.success) {
      throw toS3DiagnosticError(result, 'Failed to list remote vaults')
    }

    const vaultMap = new Map<string, { vaultId: string; fileCount: number; lastModified: number | null }>()
    for (const file of result.files) {
      const key = typeof file?.key === 'string' ? file.key : ''
      if (!key.startsWith('vaults/')) continue
      const rest = key.slice('vaults/'.length)
      const vaultId = rest.split('/')[0]?.trim()
      if (vaultId) {
        const lastModifiedRaw = typeof file?.lastModified === 'string' ? Date.parse(file.lastModified) : NaN
        const lastModified = Number.isNaN(lastModifiedRaw) ? null : lastModifiedRaw
        const current = vaultMap.get(vaultId)
        if (!current) {
          vaultMap.set(vaultId, {
            vaultId,
            fileCount: 1,
            lastModified,
          })
          continue
        }

        current.fileCount += 1
        if (lastModified && (!current.lastModified || lastModified > current.lastModified)) {
          current.lastModified = lastModified
        }
      }
    }

    return Array.from(vaultMap.values()).sort((a, b) => {
      if (a.lastModified && b.lastModified && a.lastModified !== b.lastModified) {
        return b.lastModified - a.lastModified
      }
      return a.vaultId.localeCompare(b.vaultId)
    })
  }

  async function restoreVaultFromS3(vaultId: string, configOverride?: S3ConfigInput) {
    const cleanVaultId = vaultId.trim()
    if (!cleanVaultId) throw new Error('Vault ID is required')
    if (!state.vaultRoot) throw new Error('Vault root not set')

    const config = getS3Config(configOverride)
    if (!config.enabled) throw new Error('S3 storage is not enabled')

    const api = requireNativeHost()
    await createVaultDirectories()
    await api.vaultMkdir('docs')
    await api.vaultMkdir('assets')
    await api.vaultMkdir('trash')
    await api.vaultMkdir('locks')

    const prefix = `vaults/${cleanVaultId}/`
    const listResult = await host.s3.listFiles(prefix, JSON.parse(JSON.stringify(config)))
    if (!listResult.success || !Array.isArray(listResult.files) || listResult.files.length === 0) {
      throw new Error('Remote vault files not found')
    }

    const remoteFiles = listResult.files.flatMap((file) => {
      const key = typeof file?.key === 'string' ? file.key : ''
      if (!key.startsWith(prefix)) return []

      const relativePath = key.slice(prefix.length)
      if (!relativePath || relativePath.endsWith('/')) return []

      return [{ key, relativePath }]
    })
    if (remoteFiles.length === 0) {
      throw new Error('Remote vault files not found')
    }

    const configFile = remoteFiles.find((file) => file.relativePath === 'vault.json')
    if (!configFile) {
      throw new Error('Remote vault config not found')
    }

    const remoteConfigResult = await host.s3.downloadFile(configFile.key, JSON.parse(JSON.stringify(config)))
    if (!remoteConfigResult.success || !remoteConfigResult.base64) {
      throw new Error('Failed to download remote vault config')
    }

    const remoteConfig = JSON.parse(decoder.decode(base64ToBytes(remoteConfigResult.base64))) as VaultConfigV1
    assertSupportedVaultConfigVersion(remoteConfig)
    if (remoteConfig.vaultId !== cleanVaultId) {
      throw new Error('Remote vault ID does not match the requested vault')
    }

    await stageAndCommitRestore(cleanVaultId, remoteFiles, async (relativePath) => {
      const file = remoteFiles.find((item) => item.relativePath === relativePath)
      if (!file) throw new Error(`Failed to download remote file: ${relativePath}`)
      const downloadResult = await host.s3.downloadFile(file.key, JSON.parse(JSON.stringify(config)))
      if (!downloadResult.success || !downloadResult.base64) {
        throw new Error(`Failed to download remote file: ${relativePath}`)
      }
      return downloadResult.base64
    }, remoteConfigResult.base64)
  }

  async function restoreVaultFromAccount(teamId: string, vaultId: string) {
    const cleanVaultId = vaultId.trim()
    if (!cleanVaultId) throw new Error('Vault ID is required')
    if (!state.vaultRoot) throw new Error('Vault root not set')

    const api = requireNativeHost()
    await createVaultDirectories()
    await api.vaultMkdir('docs')
    await api.vaultMkdir('assets')
    await api.vaultMkdir('trash')
    await api.vaultMkdir('locks')

    const entries = await accountTransport.list(teamId, cleanVaultId)
    const remoteFiles = entries
      .map((entry) => ({ relativePath: entry.relativePath }))
      .filter((file) => file.relativePath && !file.relativePath.endsWith('/'))
    if (remoteFiles.length === 0) {
      throw new Error('Remote vault files not found')
    }
    if (!remoteFiles.some((file) => file.relativePath === 'vault.json')) {
      throw new Error('Remote vault config not found')
    }

    const remoteConfigResult = await accountTransport.get(teamId, cleanVaultId, 'vault.json')
    if (!remoteConfigResult.success || !remoteConfigResult.base64) {
      throw new Error('Failed to download remote vault config')
    }

    const remoteConfig = JSON.parse(decoder.decode(base64ToBytes(remoteConfigResult.base64))) as VaultConfigV1
    assertSupportedVaultConfigVersion(remoteConfig)
    if (remoteConfig.vaultId !== cleanVaultId) {
      throw new Error('Remote vault ID does not match the requested vault')
    }

    await stageAndCommitRestore(cleanVaultId, remoteFiles, async (relativePath) => {
      const downloadResult = await accountTransport.get(teamId, cleanVaultId, relativePath)
      if (!downloadResult.success || !downloadResult.base64) {
        throw new Error(`Failed to download remote file: ${relativePath}`)
      }
      return downloadResult.base64
    }, remoteConfigResult.base64)

    saveSyncMode(cleanVaultId, 'account')
  }

  async function stageAndCommitRestore(
    cleanVaultId: string,
    remoteFiles: Array<{ relativePath: string }>,
    fetchFileBase64: (relativePath: string) => Promise<string>,
    configBase64: string,
  ) {
    const api = requireNativeHost()
    const tempRestorePrefix = `.restore-tmp/${cleanVaultId}/`
    const stagedFiles: Array<{ tempPath: string; finalPath: string }> = []
    restoreProgress.active = true
    restoreProgress.totalFiles = remoteFiles.length
    restoreProgress.completedFiles = 0
    restoreProgress.currentFile = ''

    const cleanupTempFiles = async () => {
      for (const file of stagedFiles) {
        try {
          await api.vaultDelete(file.tempPath)
        } catch {
          // Ignore cleanup failures; the temp tree is only a safety net.
        }
      }
    }

    try {
      for (const file of remoteFiles) {
        restoreProgress.currentFile = file.relativePath

        const tempPath = `${tempRestorePrefix}${file.relativePath}`
        const tempParts = tempPath.split(/[\\/]/)
        if (tempParts.length > 1) {
          const tempDir = tempParts.slice(0, -1).join('/')
          if (tempDir) {
            await api.vaultMkdir(tempDir)
          }
        }

        const base64 = file.relativePath === 'vault.json'
          ? configBase64
          : await fetchFileBase64(file.relativePath)
        await api.vaultWriteBinaryBase64(tempPath, base64)
        stagedFiles.push({ tempPath, finalPath: file.relativePath })
        restoreProgress.completedFiles += 1
      }

      for (const target of RESTORE_REPLACE_TARGETS) {
        await api.vaultDelete(target)
      }

      for (const file of stagedFiles) {
        const finalParts = file.finalPath.split(/[\\/]/)
        if (finalParts.length > 1) {
          const finalDir = finalParts.slice(0, -1).join('/')
          if (finalDir) {
            await api.vaultMkdir(finalDir)
          }
        }

        try {
          await api.vaultDelete(file.finalPath)
        } catch {
          // Ignore missing target files; they may not exist yet.
        }

        await api.vaultRename(file.tempPath, file.finalPath)
      }

      await refreshVaultConfig()
      if (!state.vaultConfig || state.vaultConfig.vaultId !== cleanVaultId) {
        throw new Error('Downloaded vault config is invalid')
      }
    } finally {
      await cleanupTempFiles()
      restoreProgress.active = false
      restoreProgress.currentFile = ''
    }
  }

  async function bindVaultToAccount(onProgress?: (progress: FullRemoteSyncProgress) => void) {
    if (!state.vaultConfig) throw new Error('Vault config not loaded')
    const token = await useAccountStore().getFreshAccessToken()
    if (!token) throw new Error('Please login first')

    const { team } = await teamService.ensurePersonalTeam(token)
    const vaultId = state.vaultConfig.vaultId
    let vault = (await teamService.listVaults(token, team.id)).vaults
      .find((item) => item.vaultId === vaultId)
    if (!vault) {
      try {
        vault = (await teamService.createVault(token, team.id, { vaultId, name: 'Personal Vault' })).vault
      } catch {
        vault = (await teamService.listVaults(token, team.id)).vaults
          .find((item) => item.vaultId === vaultId)
        if (!vault) throw new Error('Failed to bind vault to account')
      }
    }

    const sharing = {
      mode: 'team' as const,
      teamId: team.id,
      teamVaultId: vault.id,
      storagePrefix: vault.storagePrefix,
      role: 'owner' as const,
      keyVersion: vault.keyVersion,
    }

    const cloudEntries = await accountTransport.list(team.id, vaultId).catch(() => [])
    const cloudHasVault = cloudEntries.some((entry) => entry.relativePath === 'manifest.enc')

    if (cloudHasVault) {
      // Cloud already holds this vault (bound from another device): adopt the
      // cloud vault.json key config as authoritative, merge via pull, and only
      // then persist sharing — never blind-uploadAll over newer cloud state.
      // Exception: a hollow shell left by a partial sync from THIS device
      // (same key config, manifest present but doc bodies missing) is
      // completed with a full upload instead of merging against an empty cloud.
      const localMasterKeyEnc = state.vaultConfig.keys?.masterKeyEnc
      let cloudConfigMatchesLocal = false
      try {
        const cloudConfigResult = await accountTransport.get(team.id, vaultId, 'vault.json')
        if (cloudConfigResult.success && cloudConfigResult.base64) {
          const cloudConfig = JSON.parse(decoder.decode(base64ToBytes(cloudConfigResult.base64))) as VaultConfigV1
          assertSupportedVaultConfigVersion(cloudConfig)
          if (cloudConfig.vaultId === vaultId) {
            cloudConfigMatchesLocal = cloudConfig.keys?.masterKeyEnc === localMasterKeyEnc
            state.vaultConfig = { ...cloudConfig, sharing: { ...sharing } }
          }
        }
      } catch {
        // Fall back to the local config; syncNow below still merges documents.
      }
      state.vaultConfig.sharing = { ...sharing }
      console.warn('[bind] cloudConfigMatchesLocal=', cloudConfigMatchesLocal)
      await syncNow('bind')
      await writeVaultConfig()
      if (cloudConfigMatchesLocal) {
        const freshEntries = await accountTransport.list(team.id, vaultId).catch(() => cloudEntries)
        const cloudPaths = new Set(freshEntries.map((entry) => entry.relativePath))
        const missingDocFiles = Object.values(state.manifest?.docs || {})
          .filter((entry) => entry.file && !entry.deleted && !cloudPaths.has(entry.file))
          .map((entry) => entry.file)
        console.warn('[bind] missingDocFiles=', missingDocFiles.length, 'manifestDocs=', Object.keys(state.manifest?.docs || {}).length)
        if (missingDocFiles.length > 0) {
          await uploadAllToS3(onProgress)
        }
      }
      return vault
    }

    state.vaultConfig.sharing = { ...sharing }
    await writeVaultConfig()
    await uploadAllToS3(onProgress)
    return vault
  }

  async function unbindVaultFromAccount() {
    if (!state.vaultConfig) throw new Error('Vault config not loaded')
    delete state.vaultConfig.sharing
    await writeVaultConfig()
  }

  /**
   * 单选同步模式的切换编排：UI 负责确认框、登录弹窗与关键操作锁，这里只做时序。
   * 每次切换都把旧标志写成真实值，保证降级到旧版本时行为不变。
   */
  async function setVaultSyncMode(target: VaultSyncMode, onProgress?: (progress: FullRemoteSyncProgress) => void) {
    if (!state.vaultConfig) throw new Error('Vault config not loaded')
    if (!state.isUnlocked) throw new Error('Vault is locked')
    if (!canWriteCurrentVault()) throw new Error('Current team role does not allow changing sync mode for this Vault')
    if (getSyncMode() === target) return

    const vaultId = state.vaultConfig.vaultId
    const settingsStore = useSettingsStore()

    if (target === 'account') {
      await bindVaultToAccount(onProgress)
      saveSyncMode(vaultId, 'account')
      return
    }

    if (target === 's3') {
      const config = getS3Config()
      if (!config.endpoint || !config.accessKeyId || !config.secretAccessKey || !config.bucket) {
        throw new Error('S3 configuration is incomplete')
      }
      // 必须先解绑：仍绑定时 uploadAllToS3 走账号通道，自己的桶得不到任何文件。
      if (isAccountBound()) await unbindVaultFromAccount()
      settingsStore.setS3Config({ enabled: true, syncEnabled: true })
      saveSyncMode(vaultId, 's3')
      await uploadAllToS3(onProgress)
      try {
        await syncNow('mode-switch')
      } catch (error) {
        console.warn('[Vault] Post mode-switch sync failed', error)
      }
      return
    }

    // target === 'local'
    if (isAccountBound()) await unbindVaultFromAccount()
    if (settingsStore.s3Config.syncEnabled) {
      settingsStore.setS3Config({ syncEnabled: false })
    }
    saveSyncMode(vaultId, 'local')
  }

  async function unlockWithRecoveryKey(recoveryKey: string) {
    if (!state.vaultRoot || !state.vaultConfig) return false
    if (!state.vaultConfig.keys) {
      logger.error('Legacy vault does not support recovery key')
      return false
    }

    let rkKey: Uint8Array | null = null

    try {
      // Clean up input
      const cleanKey = recoveryKey.trim().toUpperCase()

      ;({ key: rkKey } = await cryptoService.deriveKey(cleanKey, state.vaultConfig.keys.recoverySalt, kdfToLibsodiumParams(state.vaultConfig)))

      const mkBase64 = await cryptoService.decrypt({
        ciphertext: state.vaultConfig.keys.masterKeyByRecoveryEnc,
        nonce: state.vaultConfig.keys.masterKeyByRecoveryNonce
      }, rkKey)

      state.masterKey = base64ToBytes(mkBase64)
      state.isUnlocked = true

      await loadManifest()
      await useSettingsStore().unlockS3Credentials(state.masterKey)
      await useSettingsStore().unlockAiCredentials(state.masterKey)
      return true
    } catch (e) {
      logger.error('Recovery unlock failed', e)
      lock()
      if (e instanceof UnsupportedVaultKdfError) throw e
      useTelemetryStore().capture('vault_unlock_failed', 'diagnostic', {
        result: 'failed',
        error_code: 'recovery_key_failed',
      })
      return false
    } finally {
      zeroBytes(rkKey)
    }
  }

  async function regenerateRecoveryKey(password: string) {
    if (!state.isUnlocked || !state.masterKey || !state.vaultConfig) throw new Error('Vault locked or invalid')
    
    // 1. Verify password
    if (!(await passwordMatchesVault(password, state.vaultConfig, state.masterKey))) {
      throw new Error('Invalid password')
    }

    // 2. Generate New Recovery Key
    const recoveryKey = generateRecoveryKey()
    const recoverySaltBytes = crypto.getRandomValues(new Uint8Array(16))
    const recoverySalt = Array.from(recoverySaltBytes).map(b => b.toString(16).padStart(2, '0')).join('')

    // 3. Derive Recovery Key KEK
    const { key: recoveryKeyKek } = await cryptoService.deriveKey(
      recoveryKey,
      recoverySalt,
      kdfToLibsodiumParams(state.vaultConfig)
    )

    let mkEncRecovery: MasterKeyEnvelope
    try {
      // 4. Encrypt MK with Recovery Key KEK
      mkEncRecovery = await encryptMasterKey(state.masterKey, recoveryKeyKek)
    } finally {
      zeroBytes(recoveryKeyKek)
    }

    // 5. Update Config
    if (!state.vaultConfig.keys) throw new Error('Vault not upgraded')
    state.vaultConfig.keys.masterKeyByRecoveryEnc = mkEncRecovery.ciphertext
    state.vaultConfig.keys.masterKeyByRecoveryNonce = mkEncRecovery.nonce
    state.vaultConfig.keys.recoverySalt = recoverySalt

    await writeVaultConfig()
    
    return recoveryKey
  }

  async function resetPassword(newPassword: string) {
    if (!state.isUnlocked || !state.masterKey) throw new Error('Vault locked')
    if (!state.vaultConfig?.keys) throw new Error('Legacy vault cannot reset password')

    // Derive new Password Key
    const { key: newPasswordKey, salt: newSalt } = await cryptoService.deriveKey(newPassword, undefined, kdfToLibsodiumParams(state.vaultConfig))

    let mkEncPass: MasterKeyEnvelope
    try {
      // Encrypt MK with new Password Key
      mkEncPass = await encryptMasterKey(state.masterKey, newPasswordKey)
    } finally {
      zeroBytes(newPasswordKey)
    }

    // Update Config
    state.vaultConfig.kdf.salt = newSalt
    state.vaultConfig.keys.masterKeyEnc = mkEncPass.ciphertext
    state.vaultConfig.keys.masterKeyNonce = mkEncPass.nonce

    // Save config
    await writeVaultConfig()

    return true
  }

  async function upgradeVaultSecurity(password: string) {
    if (!state.isUnlocked || !state.masterKey || !state.vaultConfig) throw new Error('Vault locked or invalid')
    if (state.vaultConfig.keys) throw new Error('Already upgraded')

    // 1. Verify password matches current (legacy) Master Key
    if (!(await passwordMatchesVault(password, state.vaultConfig, state.masterKey))) {
      throw new Error('Invalid password')
    }

    // 2. Encrypt MK with Password Key
    const { key: passwordKey } = await derivePasswordWrappingKey(password, state.vaultConfig)
    let mkEncPass: MasterKeyEnvelope
    try {
      mkEncPass = await encryptMasterKey(state.masterKey, passwordKey)
    } finally {
      zeroBytes(passwordKey)
    }

    // 3. Generate Recovery Key
    const recoveryKey = generateRecoveryKey()
    const recoverySaltBytes = crypto.getRandomValues(new Uint8Array(16))
    const recoverySalt = Array.from(recoverySaltBytes).map(b => b.toString(16).padStart(2, '0')).join('')

    // 4. Derive Recovery Key KEK
    const { key: recoveryKeyKek } = await cryptoService.deriveKey(recoveryKey, recoverySalt, kdfToLibsodiumParams(state.vaultConfig))

    let mkEncRecovery: MasterKeyEnvelope
    try {
      // 5. Encrypt MK with Recovery Key KEK
      mkEncRecovery = await encryptMasterKey(state.masterKey, recoveryKeyKek)
    } finally {
      zeroBytes(recoveryKeyKek)
    }

    // 6. Update Config
    state.vaultConfig.keys = {
      masterKeyEnc: mkEncPass.ciphertext,
      masterKeyNonce: mkEncPass.nonce,
      masterKeyByRecoveryEnc: mkEncRecovery.ciphertext,
      masterKeyByRecoveryNonce: mkEncRecovery.nonce,
      recoverySalt: recoverySalt
    }

    await writeVaultConfig()

    return recoveryKey
  }

  function lock() {
    resetRemoteSyncState()
    resetManifestCache()
    useSettingsStore().lockS3Credentials()
    useSettingsStore().lockAiCredentials()
    zeroBytes(state.masterKey)
    state.masterKey = null
    state.isUnlocked = false
    state.manifest = null
    state.currentDocId = null
    clearKeyCache(docKeyCache)
    recentLocalWrites.clear()
  }

  function setAutoLockDuration(seconds: number) {
    state.autoLockDuration = seconds
    browserStorage.setString(AUTO_LOCK_DURATION_STORAGE_KEY, seconds.toString())
  }

  async function verifyPassword(password: string): Promise<boolean> {
    if (!state.vaultConfig || !state.masterKey || !state.isUnlocked) {
      return false
    }
    
    try {
      // Ensure we have the latest config
      await refreshVaultConfig()

      if (await passwordMatchesVault(password, state.vaultConfig, state.masterKey)) {
        state.lastVerifiedTime = Date.now()
        return true
      }
      return false
    } catch (e) {
      logger.error('VerifyPassword failed', e)
      return false
    }
  }

  function setCurrentDocId(docId: string | null) {
    state.currentDocId = docId
  }

  async function getBlockKey(blockId: string, docId?: string) {
    if (!state.isUnlocked || !state.masterKey || !state.manifest) throw new Error('Vault is locked')
    const targetDocId = docId || state.currentDocId
    if (!targetDocId) throw new Error('No active document')
    const docKey = await getDocKey(targetDocId)
    return cryptoService.deriveSubKey(docKey, `block:${blockId}`)
  }


  function isSessionActive(timeoutMinutes: number = 5): boolean {
      if (!state.isUnlocked) return false
      // If lastVerifiedTime is 0, it means never verified (should not happen if unlocked)
      if (state.lastVerifiedTime === 0) return false
      
      const now = Date.now()
      const diff = now - state.lastVerifiedTime
      return diff < timeoutMinutes * 60 * 1000
  }

  return {
    state,
    restoreProgress,
    init,
    resetInitialization, // Export this
    selectVaultRoot,
    setVaultRoot,
    refreshVaultConfig,
    createVault,
    loadManifest,
    writeVaultText,
    unlockVault,
    unlockWithRecoveryKey,
    regenerateRecoveryKey,
    resetPassword,
    upgradeVaultSecurity,
    lock,
    setAutoLockDuration,
    verifyPassword,
    setCurrentDocId,
    getBlockKey,
    getDocKey,
    canWriteCurrentVault,
    ensureDocumentEntry,
    readDocumentContent,
    writeDocumentContent,
    deleteDocument,
    restoreDocument,
    purgeDocument,
    copyDocument,
    updateIndex,
    compactManifest,
    saveManifest,
    isSessionActive,
    uploadAllToS3,
    downloadAllFromS3,
    pullRemoteChanges,
    flushOutbox,
    syncNow,
    deferRemoteFlush,
    uploadDocToS3,
    downloadDocFromS3,
    downloadVaultFileFromS3,
    listRemoteVaultIds,
    restoreVaultFromS3,
    restoreVaultFromAccount,
    isRemoteSyncActive,
    isAccountBound,
    getSyncMode,
    setVaultSyncMode,
    getRemoteSyncSummary,
    bindVaultToAccount,
    unbindVaultFromAccount,
    remoteSyncStatus,
    getRemoteSyncStatusForPath,
    getDocRemoteSyncStatus,
    remoteSyncConflicts,
    resolveRemoteSyncConflict,
    markLocalWrite,
    wasRecentlyWrittenLocally,
  }
})
