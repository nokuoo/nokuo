import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import { createLogger } from '@/services/logger-service'
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3'
import { toS3DiagnosticError } from '@/utils/s3-diagnostics'
import { cryptoService, type EncryptedData } from '@/utils/crypto'
import type { ClipboardWatchMode } from '@/services/clipboard-monitor'
import type { AiProviderDraft, AiProviderProfile } from '@/types/ai'
import { isLocalBaseUrl } from '@/services/ai-presets'

const logger = createLogger('SettingsStore')
const S3_CONFIG_STORAGE_KEY = 'nokuo-s3-config'
const LEGACY_S3_CONFIG_STORAGE_KEY = 'melon-s3-config'
const S3_CREDENTIALS_STORAGE_KEY = 'nokuo-s3-credentials'
const LEGACY_S3_CREDENTIALS_STORAGE_KEY = 'melon-s3-credentials'
const S3_CREDENTIALS_CONTEXT = 'settings:s3-credentials:v1'
const AI_CONFIG_STORAGE_KEY = 'nokuo-ai-config'
const AI_CREDENTIALS_STORAGE_KEY = 'nokuo-ai-credentials'
const AI_CREDENTIALS_CONTEXT = 'settings:ai-credentials:v1'

export interface AiSettingsState {
  enabled: boolean
  defaultRedaction: boolean
  redactInfrastructure: boolean
  confirmBeforeSend: boolean
  clipboardWatchMode: ClipboardWatchMode
  defaultProviderId: string | null
  providers: AiProviderProfile[]
}

export interface S3Config {
  endpoint: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  uploadPath?: string
  publicUrl?: string
  enabled: boolean
  syncEnabled: boolean
}

export type S3ConfigInput = Partial<S3Config>

interface S3CredentialPayload {
  accessKeyId: string
  secretAccessKey: string
}

interface EncryptedS3Credentials extends EncryptedData {
  version: 1
}

const zeroBytes = (bytes?: Uint8Array | null) => {
  bytes?.fill(0)
}

export const useSettingsStore = defineStore('settings', () => {
  const createDefaultS3Config = (): S3Config => ({
    endpoint: '',
    region: '',
    accessKeyId: '',
    secretAccessKey: '',
    bucket: '',
    uploadPath: '',
    publicUrl: '',
    enabled: false,
    syncEnabled: false
  })

  const normalizeRegion = (region?: string) => {
    const value = region?.trim()
    if (!value || value === 'auto') return 'auto'
    return value.startsWith('oss-') ? value.slice(4) : value
  }

  const normalizeEndpoint = (endpoint: string, bucket?: string) => {
    let normalized = endpoint.trim().replace(/\/+$/, '')
    if (!/^https?:\/\//.test(normalized)) {
      normalized = `https://${normalized}`
    }

    const url = new URL(normalized)
    if (
      bucket?.trim() &&
      url.hostname.endsWith('.aliyuncs.com') &&
      url.hostname.includes('oss-') &&
      url.hostname.startsWith(`${bucket.trim()}.`)
    ) {
      url.hostname = url.hostname.slice(bucket.trim().length + 1)
    }

    return url.toString().replace(/\/$/, '')
  }

  const isAliyunOssHost = (host: string) => {
    const value = host.toLowerCase()
    return value.endsWith('.aliyuncs.com') && value.includes('oss-')
  }

  const s3Config = ref<S3Config>(createDefaultS3Config())
  let pendingLegacyS3Credentials: S3CredentialPayload | null = null
  // 锁定状态下写入的凭据（如恢复页刚填的）先暂存，解锁时再落盘，避免被清空。
  let pendingLockedS3Credentials: S3CredentialPayload | null = null
  let s3CredentialKey: Uint8Array | null = null
  let suppressS3CredentialPersistence = false

  // Serialize credential writes so that rapid successive changes don't race:
  // only the latest payload is persisted, and callers can await completion.
  let credentialWriteChain: Promise<void> = Promise.resolve()

  const scheduleCredentialWrite = (config: S3Config) => {
    credentialWriteChain = credentialWriteChain
      .catch(() => {})
      .then(() => persistS3CredentialsNow(config))
    return credentialWriteChain
  }

  const omitS3Credentials = (config: S3Config): S3Config => ({
    ...config,
    accessKeyId: '',
    secretAccessKey: '',
  })

  // Load from localStorage
  const savedS3Config = browserStorage.getJsonWithFallback<Partial<S3Config>>(S3_CONFIG_STORAGE_KEY, LEGACY_S3_CONFIG_STORAGE_KEY)
  if (savedS3Config) {
    if (savedS3Config.accessKeyId || savedS3Config.secretAccessKey) {
      pendingLegacyS3Credentials = {
        accessKeyId: savedS3Config.accessKeyId || '',
        secretAccessKey: savedS3Config.secretAccessKey || '',
      }
    }
    s3Config.value = omitS3Credentials({ ...createDefaultS3Config(), ...savedS3Config })
    browserStorage.setJson(S3_CONFIG_STORAGE_KEY, s3Config.value)
  }

  // Save to localStorage
  watch(s3Config, (newConfig) => {
    browserStorage.setJson(S3_CONFIG_STORAGE_KEY, omitS3Credentials(newConfig))
    void persistS3Credentials(newConfig)
  }, { deep: true })

  const cloneS3Config = (config: S3Config) => JSON.parse(JSON.stringify(config)) as S3Config

  const getS3ConfigSnapshot = (config: S3ConfigInput = {}) => {
    return cloneS3Config({
      ...createDefaultS3Config(),
      ...s3Config.value,
      ...config,
    })
  }

  const persistS3CredentialsNow = async (config: S3Config = getS3ConfigSnapshot()) => {
    if (suppressS3CredentialPersistence) return

    const payload: S3CredentialPayload = {
      accessKeyId: config.accessKeyId || '',
      secretAccessKey: config.secretAccessKey || '',
    }

    if (!s3CredentialKey) {
      // 未解锁时没有加密密钥，凭据先暂存，解锁时由 unlockS3Credentials 消费落盘。
      if (payload.accessKeyId || payload.secretAccessKey) {
        pendingLockedS3Credentials = payload
      }
      return
    }

    if (!payload.accessKeyId && !payload.secretAccessKey) {
      browserStorage.remove(S3_CREDENTIALS_STORAGE_KEY)
      return
    }

    const encrypted = await cryptoService.encrypt(JSON.stringify(payload), s3CredentialKey)
    browserStorage.setJson(S3_CREDENTIALS_STORAGE_KEY, {
      version: 1,
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
    } satisfies EncryptedS3Credentials)
  }

  const persistS3Credentials = (config: S3Config = getS3ConfigSnapshot()) => {
    return scheduleCredentialWrite(config)
  }

  const persistS3Config = async () => {
    const snapshot = getS3ConfigSnapshot()
    browserStorage.setJson(S3_CONFIG_STORAGE_KEY, omitS3Credentials(snapshot))
    await persistS3Credentials(snapshot)
  }

  const setS3Config = (config: S3ConfigInput, options: { replace?: boolean; persist?: boolean } = {}) => {
    const nextConfig = options.replace
      ? { ...createDefaultS3Config(), ...config }
      : { ...s3Config.value, ...config }

    s3Config.value = cloneS3Config(nextConfig)

    if (options.persist !== false) {
      void persistS3Config()
    }
  }

  const applyS3CredentialsInMemory = (credentials: S3CredentialPayload) => {
    suppressS3CredentialPersistence = true
    s3Config.value = {
      ...s3Config.value,
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
    }
    suppressS3CredentialPersistence = false
  }

  const unlockS3Credentials = async (masterKey: Uint8Array) => {
    zeroBytes(s3CredentialKey)
    const masterKeyBytes = new Uint8Array(masterKey)
    try {
      s3CredentialKey = await cryptoService.deriveSubKey(masterKeyBytes, S3_CREDENTIALS_CONTEXT)
    } finally {
      zeroBytes(masterKeyBytes)
    }

    const encrypted = browserStorage.getJsonWithFallback<EncryptedS3Credentials>(S3_CREDENTIALS_STORAGE_KEY, LEGACY_S3_CREDENTIALS_STORAGE_KEY)
    if (encrypted?.version === 1 && encrypted.ciphertext && encrypted.nonce) {
      try {
        const decrypted = await cryptoService.decrypt({
          ciphertext: encrypted.ciphertext,
          nonce: encrypted.nonce,
        }, s3CredentialKey)
        applyS3CredentialsInMemory(JSON.parse(decrypted) as S3CredentialPayload)
        return true
      } catch (error) {
        logger.error('Failed to decrypt S3 credentials', error)
        applyS3CredentialsInMemory({ accessKeyId: '', secretAccessKey: '' })
        return false
      }
    }

    if (pendingLegacyS3Credentials?.accessKeyId || pendingLegacyS3Credentials?.secretAccessKey) {
      applyS3CredentialsInMemory(pendingLegacyS3Credentials)
      pendingLegacyS3Credentials = null
      await persistS3Config()
      return true
    }

    if (pendingLockedS3Credentials?.accessKeyId || pendingLockedS3Credentials?.secretAccessKey) {
      applyS3CredentialsInMemory(pendingLockedS3Credentials)
      pendingLockedS3Credentials = null
      await persistS3Config()
      return true
    }

    applyS3CredentialsInMemory({ accessKeyId: '', secretAccessKey: '' })
    return false
  }

  const lockS3Credentials = () => {
    zeroBytes(s3CredentialKey)
    s3CredentialKey = null
    applyS3CredentialsInMemory({ accessKeyId: '', secretAccessKey: '' })
  }

  // ---- AI Paste Assist configuration & Vault-encrypted API keys ----
  const createDefaultAiConfig = (): AiSettingsState => ({
    enabled: false,
    defaultRedaction: true,
    redactInfrastructure: false,
    confirmBeforeSend: false,
    clipboardWatchMode: 'on-focus',
    defaultProviderId: null,
    providers: [],
  })

  const sanitizeAiProviders = (rawProviders: unknown): AiProviderProfile[] => {
    if (!Array.isArray(rawProviders)) return []
    const now = new Date().toISOString()
    return rawProviders
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .map((item) => {
        const baseUrl = typeof item.baseUrl === 'string' ? item.baseUrl.trim() : ''
        const requiresApiKey = typeof item.requiresApiKey === 'boolean' ? item.requiresApiKey : !isLocalBaseUrl(baseUrl)
        return {
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: typeof item.name === 'string' ? item.name.trim() : 'AI Provider',
          presetId: typeof item.presetId === 'string' ? item.presetId : undefined,
          kind: item.kind === 'anthropic' ? 'anthropic' : 'openai',
          baseUrl,
          model: typeof item.model === 'string' ? item.model.trim() : '',
          models: Array.isArray(item.models)
            ? item.models.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
            : [],
          temperature: typeof item.temperature === 'number' ? item.temperature : undefined,
          maxTokens: typeof item.maxTokens === 'number' ? item.maxTokens : undefined,
          requiresApiKey,
          isLocal: typeof item.isLocal === 'boolean' ? item.isLocal : isLocalBaseUrl(baseUrl),
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
        } satisfies AiProviderProfile
      })
  }

  const aiConfig = ref<AiSettingsState>(createDefaultAiConfig())
  const aiApiKeys = ref<Record<string, string>>({})
  const isAiCredentialsUnlocked = ref(false)
  let aiCredentialKey: Uint8Array | null = null
  let pendingLockedAiApiKeys: Record<string, string> = {}
  let aiCredentialWriteChain: Promise<void> = Promise.resolve()

  const savedAiConfig = browserStorage.getJson<Partial<AiSettingsState>>(AI_CONFIG_STORAGE_KEY)
  if (savedAiConfig) {
    const providers = sanitizeAiProviders(savedAiConfig.providers)
    const defaultId =
      savedAiConfig.defaultProviderId && providers.some((p) => p.id === savedAiConfig.defaultProviderId)
        ? savedAiConfig.defaultProviderId
        : (providers[0]?.id ?? null)
    const watchMode =
      savedAiConfig.clipboardWatchMode === 'off' ||
      savedAiConfig.clipboardWatchMode === 'on-focus' ||
      savedAiConfig.clipboardWatchMode === 'polling'
        ? savedAiConfig.clipboardWatchMode
        : 'on-focus'
    aiConfig.value = {
      enabled: Boolean(savedAiConfig.enabled),
      defaultRedaction: savedAiConfig.defaultRedaction !== false,
      redactInfrastructure: Boolean(savedAiConfig.redactInfrastructure),
      confirmBeforeSend: Boolean(savedAiConfig.confirmBeforeSend),
      clipboardWatchMode: watchMode,
      defaultProviderId: defaultId,
      providers,
    }
  }

  const persistAiConfig = () => {
    const cleanProviders = aiConfig.value.providers.map((p) => ({
      id: p.id,
      name: p.name,
      presetId: p.presetId,
      kind: p.kind,
      baseUrl: p.baseUrl,
      model: p.model,
      models: [...p.models],
      temperature: p.temperature,
      maxTokens: p.maxTokens,
      requiresApiKey: p.requiresApiKey,
      isLocal: p.isLocal,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }))
    browserStorage.setJson(AI_CONFIG_STORAGE_KEY, {
      enabled: aiConfig.value.enabled,
      defaultRedaction: aiConfig.value.defaultRedaction,
      redactInfrastructure: aiConfig.value.redactInfrastructure,
      confirmBeforeSend: aiConfig.value.confirmBeforeSend,
      clipboardWatchMode: aiConfig.value.clipboardWatchMode,
      defaultProviderId: aiConfig.value.defaultProviderId,
      providers: cleanProviders,
    } satisfies AiSettingsState)
  }

  const persistAiCredentialsNow = async (keysMap: Record<string, string> = aiApiKeys.value) => {
    const cleanedEntries = Object.entries(keysMap)
      .map(([id, value]) => [id, value.trim()] as const)
      .filter(([, value]) => value.length > 0)
    const cleaned = Object.fromEntries(cleanedEntries)

    if (!aiCredentialKey) {
      if (cleanedEntries.length > 0) {
        pendingLockedAiApiKeys = { ...pendingLockedAiApiKeys, ...cleaned }
      }
      return
    }

    if (cleanedEntries.length === 0) {
      browserStorage.remove(AI_CREDENTIALS_STORAGE_KEY)
      return
    }

    const encrypted = await cryptoService.encrypt(JSON.stringify(cleaned), aiCredentialKey)
    browserStorage.setJson(AI_CREDENTIALS_STORAGE_KEY, {
      version: 1,
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
    } satisfies EncryptedS3Credentials)
  }

  const scheduleAiCredentialWrite = (keysMap: Record<string, string> = aiApiKeys.value) => {
    const snapshot = { ...keysMap }
    aiCredentialWriteChain = aiCredentialWriteChain
      .catch(() => {})
      .then(() => persistAiCredentialsNow(snapshot))
    return aiCredentialWriteChain
  }

  const unlockAiCredentials = async (masterKey: Uint8Array) => {
    zeroBytes(aiCredentialKey)
    const masterKeyBytes = new Uint8Array(masterKey)
    try {
      aiCredentialKey = await cryptoService.deriveSubKey(masterKeyBytes, AI_CREDENTIALS_CONTEXT)
      isAiCredentialsUnlocked.value = true
    } finally {
      zeroBytes(masterKeyBytes)
    }

    let loaded: Record<string, string> = {}
    const encrypted = browserStorage.getJson<EncryptedS3Credentials>(AI_CREDENTIALS_STORAGE_KEY)
    if (encrypted?.version === 1 && encrypted.ciphertext && encrypted.nonce) {
      try {
        const decrypted = await cryptoService.decrypt({
          ciphertext: encrypted.ciphertext,
          nonce: encrypted.nonce,
        }, aiCredentialKey)
        const parsed = JSON.parse(decrypted)
        if (parsed && typeof parsed === 'object') {
          loaded = Object.fromEntries(
            Object.entries(parsed as Record<string, unknown>)
              .filter(([, value]) => typeof value === 'string' && value.trim().length > 0)
              .map(([id, value]) => [id, (value as string).trim()]),
          )
        }
      } catch (error) {
        logger.error('Failed to decrypt AI provider API keys', error)
      }
    }

    if (Object.keys(pendingLockedAiApiKeys).length > 0) {
      loaded = { ...loaded, ...pendingLockedAiApiKeys }
      pendingLockedAiApiKeys = {}
      aiApiKeys.value = loaded
      await scheduleAiCredentialWrite(loaded)
      return true
    }

    aiApiKeys.value = loaded
    return Object.keys(loaded).length > 0
  }

  const lockAiCredentials = () => {
    zeroBytes(aiCredentialKey)
    aiCredentialKey = null
    isAiCredentialsUnlocked.value = false
    aiApiKeys.value = {}
  }

  const setAiPasteSettings = (
    patch: Partial<
      Pick<
        AiSettingsState,
        'enabled' | 'defaultRedaction' | 'redactInfrastructure' | 'confirmBeforeSend' | 'clipboardWatchMode' | 'defaultProviderId'
      >
    >,
  ) => {
    aiConfig.value = {
      ...aiConfig.value,
      ...patch,
    }
    persistAiConfig()
  }

  const saveAiProvider = async (draft: AiProviderDraft): Promise<AiProviderProfile> => {
    const now = new Date().toISOString()
    const baseUrl = draft.baseUrl.trim().replace(/\/+$/, '')
    const existing = draft.id ? aiConfig.value.providers.find((p) => p.id === draft.id) : undefined
    const id = existing?.id ?? `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const requiresApiKey =
      typeof draft.requiresApiKey === 'boolean'
        ? draft.requiresApiKey
        : !isLocalBaseUrl(baseUrl)

    const mergedModels = Array.from(
      new Set(
        [draft.model.trim(), ...(draft.models ?? existing?.models ?? [])].filter((m) => m.length > 0),
      ),
    )

    const profile: AiProviderProfile = {
      id,
      name: draft.name.trim() || 'AI Provider',
      presetId: draft.presetId ?? existing?.presetId,
      kind: draft.kind,
      baseUrl,
      model: draft.model.trim(),
      models: mergedModels,
      temperature: draft.temperature ?? existing?.temperature,
      maxTokens: draft.maxTokens ?? existing?.maxTokens,
      requiresApiKey,
      isLocal: typeof draft.isLocal === 'boolean' ? draft.isLocal : isLocalBaseUrl(baseUrl),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }

    const nextProviders = existing
      ? aiConfig.value.providers.map((item) => (item.id === id ? profile : item))
      : [...aiConfig.value.providers, profile]

    aiConfig.value = {
      ...aiConfig.value,
      defaultProviderId: aiConfig.value.defaultProviderId ?? profile.id,
      providers: nextProviders,
    }
    persistAiConfig()

    const trimmedKey = draft.apiKey?.trim()
    if (draft.clearApiKey) {
      const nextKeys = { ...aiApiKeys.value }
      delete nextKeys[profile.id]
      aiApiKeys.value = nextKeys
      await scheduleAiCredentialWrite(nextKeys)
    } else if (trimmedKey) {
      const nextKeys = { ...aiApiKeys.value, [profile.id]: trimmedKey }
      aiApiKeys.value = nextKeys
      await scheduleAiCredentialWrite(nextKeys)
    }

    return profile
  }

  const deleteAiProvider = async (id: string) => {
    const nextProviders = aiConfig.value.providers.filter((item) => item.id !== id)
    const nextDefault =
      aiConfig.value.defaultProviderId === id
        ? (nextProviders[0]?.id ?? null)
        : aiConfig.value.defaultProviderId

    aiConfig.value = {
      ...aiConfig.value,
      defaultProviderId: nextDefault,
      providers: nextProviders,
    }
    persistAiConfig()

    if (id in aiApiKeys.value) {
      const nextKeys = { ...aiApiKeys.value }
      delete nextKeys[id]
      aiApiKeys.value = nextKeys
      await scheduleAiCredentialWrite(nextKeys)
    }
  }

  const setDefaultAiProvider = (id: string | null) => {
    aiConfig.value = {
      ...aiConfig.value,
      defaultProviderId: id,
    }
    persistAiConfig()
  }

  const getAiProviderApiKey = (id: string) => aiApiKeys.value[id] ?? ''
  const hasAiProviderApiKey = (id: string) => Boolean(aiApiKeys.value[id]?.trim())

  const testS3Connection = async (config?: S3ConfigInput) => {
    const activeConfig = getS3ConfigSnapshot(config)

    // Basic validation first
    if (!activeConfig.endpoint || !activeConfig.accessKeyId || !activeConfig.secretAccessKey || !activeConfig.bucket) {
      throw new Error('Missing required S3 configuration')
    }

    // Use the native host API if available (avoids CORS and provides better error handling).
    if (host.runtime.hasNativeHost) {
      logger.info('Testing S3 connection via native host')
      try {
        const result = await host.s3.testConnection(activeConfig)
        if (result.success) {
          return true
        } else {
          throw toS3DiagnosticError(result, 'S3 connection test failed')
        }
      } catch (e) {
        logger.error('Native S3 test failed', e)
        throw e
      }
    }

    logger.info('Testing S3 connection via browser HeadBucket API')
    try {
      const endpoint = normalizeEndpoint(activeConfig.endpoint, activeConfig.bucket)
      const endpointUrl = new URL(endpoint)

      const client = new S3Client({
        endpoint: endpoint,
        region: normalizeRegion(activeConfig.region),
        forcePathStyle: !isAliyunOssHost(endpointUrl.hostname),
        credentials: {
          accessKeyId: activeConfig.accessKeyId.trim(),
          secretAccessKey: activeConfig.secretAccessKey.trim()
        }
      })

      const command = new HeadBucketCommand({ Bucket: activeConfig.bucket.trim() })
      await client.send(command)
      
      // Verify if the configured bucket exists and is accessible
      // We use HeadBucket instead of ListBuckets to avoid CORS issues with listing all buckets
      // and because users might only have permission for one specific bucket
      
      return true
    } catch (e) {
      logger.error('Browser S3 test failed', e)
      throw e
    }
  }

  const discoverS3Buckets = async (provider?: string, config?: S3ConfigInput) => {
    if (!host.runtime.hasNativeHost) {
      throw new Error('native host unavailable')
    }

    logger.info('Discovering S3 buckets via native host')
    const result = await host.s3.discoverBuckets(getS3ConfigSnapshot(config), provider)
    if (result.success) {
      return result.buckets
    }

    throw toS3DiagnosticError(result, 'S3 bucket discovery failed')
  }

  const selectFolderForRestore = async () => {
    if (!host.runtime.hasNativeHost) {
      throw new Error('native host unavailable')
    }

    const result = await host.dialog.showOpenFolderDialog()
    if (result.canceled || !result.filePaths.length) {
      return null
    }

    return result.filePaths[0]
  }

  return {
    s3Config,
    setS3Config,
    persistS3Config,
    unlockS3Credentials,
    lockS3Credentials,
    getS3ConfigSnapshot,
    testS3Connection,
    discoverS3Buckets,
    selectFolderForRestore,
    aiConfig,
    aiApiKeys,
    isAiCredentialsUnlocked,
    unlockAiCredentials,
    lockAiCredentials,
    setAiPasteSettings,
    saveAiProvider,
    deleteAiProvider,
    setDefaultAiProvider,
    getAiProviderApiKey,
    hasAiProviderApiKey,
  }
})
