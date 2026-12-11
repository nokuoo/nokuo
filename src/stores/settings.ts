import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import { createLogger } from '@/services/logger-service'
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3'
import { toS3DiagnosticError } from '@/utils/s3-diagnostics'
import { cryptoService, type EncryptedData } from '@/utils/crypto'

const logger = createLogger('SettingsStore')
const S3_CONFIG_STORAGE_KEY = 'nokuo-s3-config'
const LEGACY_S3_CONFIG_STORAGE_KEY = 'melon-s3-config'
const S3_CREDENTIALS_STORAGE_KEY = 'nokuo-s3-credentials'
const LEGACY_S3_CREDENTIALS_STORAGE_KEY = 'melon-s3-credentials'
const S3_CREDENTIALS_CONTEXT = 'settings:s3-credentials:v1'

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
    selectFolderForRestore
  }
})
