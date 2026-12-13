import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const hostMock = vi.hoisted(() => ({
  runtime: {
    hasNativeHost: true,
  },
  s3: {
    testConnection: vi.fn(),
    discoverBuckets: vi.fn(),
  },
}))

vi.mock('@/platform/host', () => ({
  host: hostMock,
}))

describe('settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
    hostMock.s3.testConnection.mockResolvedValue({ success: true, message: 'ok' })
    hostMock.s3.discoverBuckets.mockResolvedValue({ success: true, buckets: [] })
  })

  it('persists S3 config when setS3Config is called', async () => {
    const { useSettingsStore } = await import('../settings')
    const store = useSettingsStore()

    store.setS3Config({
      endpoint: 'https://oss-cn-beijing.aliyuncs.com',
      region: 'cn-beijing',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
      bucket: 'melon',
      enabled: true,
    })

    const saved = JSON.parse(localStorage.getItem('nokuo-s3-config') || '{}')
    expect(saved.endpoint).toBe('https://oss-cn-beijing.aliyuncs.com')
    expect(saved.enabled).toBe(true)
    expect(saved.accessKeyId).toBe('')
    expect(saved.secretAccessKey).toBe('')
  })

  it('does not hydrate plaintext S3 credentials from localStorage', async () => {
    localStorage.setItem('melon-s3-config', JSON.stringify({
      endpoint: 'https://stored.example.com',
      region: 'stored-region',
      accessKeyId: 'stored-ak',
      secretAccessKey: 'stored-sk',
      bucket: 'stored-bucket',
      enabled: true,
    }))

    const { useSettingsStore } = await import('../settings')
    const store = useSettingsStore()

    expect(store.s3Config.endpoint).toBe('https://stored.example.com')
    expect(store.s3Config.accessKeyId).toBe('')
    expect(store.s3Config.secretAccessKey).toBe('')

    const saved = JSON.parse(localStorage.getItem('nokuo-s3-config') || '{}')
    expect(saved.accessKeyId).toBe('')
    expect(saved.secretAccessKey).toBe('')
  })

  it('persists S3 credentials encrypted and restores them after unlocking credentials', async () => {
    const { useSettingsStore } = await import('../settings')
    const masterKey = new Uint8Array(32).fill(7)
    const store = useSettingsStore()

    await store.unlockS3Credentials(masterKey)
    store.setS3Config({
      endpoint: 'https://oss-cn-beijing.aliyuncs.com',
      region: 'cn-beijing',
      accessKeyId: 'encrypted-ak',
      secretAccessKey: 'encrypted-sk',
      bucket: 'melon',
      enabled: true,
    })
    await store.persistS3Config()

    const savedConfigRaw = localStorage.getItem('nokuo-s3-config') || ''
    const savedCredentialsRaw = localStorage.getItem('nokuo-s3-credentials') || ''
    expect(savedConfigRaw).not.toContain('encrypted-ak')
    expect(savedConfigRaw).not.toContain('encrypted-sk')
    expect(savedCredentialsRaw).not.toContain('encrypted-ak')
    expect(savedCredentialsRaw).not.toContain('encrypted-sk')
    expect(JSON.parse(savedCredentialsRaw)).toEqual(expect.objectContaining({
      version: 1,
      ciphertext: expect.any(String),
      nonce: expect.any(String),
    }))

    setActivePinia(createPinia())
    const nextStore = useSettingsStore()

    expect(nextStore.s3Config.accessKeyId).toBe('')
    expect(nextStore.s3Config.secretAccessKey).toBe('')

    await nextStore.unlockS3Credentials(masterKey)

    expect(nextStore.s3Config.accessKeyId).toBe('encrypted-ak')
    expect(nextStore.s3Config.secretAccessKey).toBe('encrypted-sk')
  })

  it('serializes rapid credential writes so the last value wins', async () => {
    const { useSettingsStore } = await import('../settings')
    const masterKey = new Uint8Array(32).fill(9)
    const store = useSettingsStore()

    await store.unlockS3Credentials(masterKey)

    // Fire three rapid changes without awaiting each one. The watch callback
    // schedules credential writes asynchronously, which previously could race
    // or leave a half-written value if the app exited.
    store.setS3Config({ accessKeyId: 'first-ak', secretAccessKey: 'first-sk' })
    store.setS3Config({ accessKeyId: 'second-ak', secretAccessKey: 'second-sk' })
    store.setS3Config({ accessKeyId: 'final-ak', secretAccessKey: 'final-sk' })

    // Awaiting the public persistence API must settle the entire write chain.
    await store.persistS3Config()

    const savedConfigRaw = localStorage.getItem('nokuo-s3-config') || ''
    expect(savedConfigRaw).not.toContain('first-ak')
    expect(savedConfigRaw).not.toContain('second-ak')

    // Reset to a fresh store and confirm only the final credential survives.
    setActivePinia(createPinia())
    const nextStore = useSettingsStore()
    expect(nextStore.s3Config.accessKeyId).toBe('')
    await nextStore.unlockS3Credentials(masterKey)
    expect(nextStore.s3Config.accessKeyId).toBe('final-ak')
    expect(nextStore.s3Config.secretAccessKey).toBe('final-sk')
  })

  it('enables restore-style S3 sync while preserving image upload fields', async () => {
    const { useSettingsStore } = await import('../settings')
    const store = useSettingsStore()

    store.setS3Config({
      uploadPath: 'images',
      publicUrl: 'https://cdn.example.com',
    })

    store.setS3Config({
      endpoint: 'https://oss-cn-shanghai.aliyuncs.com',
      region: 'cn-shanghai',
      accessKeyId: 'restore-ak',
      secretAccessKey: 'restore-sk',
      bucket: 'restore-bucket',
      enabled: true,
      syncEnabled: true,
    })

    expect(store.s3Config.enabled).toBe(true)
    expect(store.s3Config.syncEnabled).toBe(true)
    expect(store.s3Config.uploadPath).toBe('images')
    expect(store.s3Config.publicUrl).toBe('https://cdn.example.com')
  })

  it('tests a draft S3 config without mutating the stored config', async () => {
    const { useSettingsStore } = await import('../settings')
    const store = useSettingsStore()

    store.setS3Config({
      endpoint: 'https://stored.example.com',
      region: 'stored-region',
      accessKeyId: 'stored-ak',
      secretAccessKey: 'stored-sk',
      bucket: 'stored-bucket',
      enabled: true,
    })

    await store.testS3Connection({
      endpoint: 'https://draft.example.com',
      region: 'draft-region',
      accessKeyId: 'draft-ak',
      secretAccessKey: 'draft-sk',
      bucket: 'draft-bucket',
    })

    expect(hostMock.s3.testConnection).toHaveBeenCalledWith(expect.objectContaining({
      endpoint: 'https://draft.example.com',
      region: 'draft-region',
      accessKeyId: 'draft-ak',
      secretAccessKey: 'draft-sk',
      bucket: 'draft-bucket',
    }))
    expect(store.s3Config.endpoint).toBe('https://stored.example.com')
    expect(store.s3Config.bucket).toBe('stored-bucket')
  })

  it('keeps credentials written while locked and persists them on unlock', async () => {
    const { useSettingsStore } = await import('../settings')
    const masterKey = new Uint8Array(32).fill(11)
    const store = useSettingsStore()

    // 恢复页场景：Vault 尚未解锁就写入凭据，此时没有加密密钥不能落盘，但不能丢。
    store.setS3Config({
      endpoint: 'https://oss-cn-beijing.aliyuncs.com',
      region: 'cn-beijing',
      accessKeyId: 'restore-ak',
      secretAccessKey: 'restore-sk',
      bucket: 'restore-bucket',
      enabled: true,
      syncEnabled: true,
    })
    await store.persistS3Config()

    expect(localStorage.getItem('nokuo-s3-credentials')).toBeFalsy()

    const restored = await store.unlockS3Credentials(masterKey)

    expect(restored).toBe(true)
    expect(store.s3Config.accessKeyId).toBe('restore-ak')
    expect(store.s3Config.secretAccessKey).toBe('restore-sk')

    const savedCredentialsRaw = localStorage.getItem('nokuo-s3-credentials') || ''
    expect(savedCredentialsRaw).not.toContain('restore-ak')
    expect(savedCredentialsRaw).not.toContain('restore-sk')
    expect(JSON.parse(savedCredentialsRaw)).toEqual(expect.objectContaining({
      version: 1,
      ciphertext: expect.any(String),
      nonce: expect.any(String),
    }))
  })

  it('persists AI providers without plaintext keys and unlocks/locks API keys with Vault masterKey', async () => {
    const { useSettingsStore } = await import('../settings')
    const masterKey = new Uint8Array(32).fill(19)
    const store = useSettingsStore()

    await store.unlockAiCredentials(masterKey)
    expect(store.isAiCredentialsUnlocked).toBe(true)
    expect(store.aiConfig.defaultRedaction).toBe(true)

    store.setAiPasteSettings({ enabled: true, redactInfrastructure: true })
    const savedProvider = await store.saveAiProvider({
      presetId: 'deepseek',
      name: 'DeepSeek',
      kind: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-super-secret-deepseek-key',
      requiresApiKey: true,
    })

    const savedConfigRaw = localStorage.getItem('nokuo-ai-config') || ''
    const savedCredsRaw = localStorage.getItem('nokuo-ai-credentials') || ''
    expect(savedConfigRaw).toContain('DeepSeek')
    expect(savedConfigRaw).not.toContain('sk-super-secret-deepseek-key')
    expect(savedCredsRaw).not.toContain('sk-super-secret-deepseek-key')
    expect(store.getAiProviderApiKey(savedProvider.id)).toBe('sk-super-secret-deepseek-key')

    // Locking clears decrypted keys in memory
    store.lockAiCredentials()
    expect(store.isAiCredentialsUnlocked).toBe(false)
    expect(store.getAiProviderApiKey(savedProvider.id)).toBe('')

    // Fresh store instance decrypts API key only after unlockAiCredentials
    setActivePinia(createPinia())
    const nextStore = useSettingsStore()
    expect(nextStore.aiConfig.enabled).toBe(true)
    expect(nextStore.aiConfig.providers).toHaveLength(1)
    expect(nextStore.getAiProviderApiKey(savedProvider.id)).toBe('')

    await nextStore.unlockAiCredentials(masterKey)
    expect(nextStore.getAiProviderApiKey(savedProvider.id)).toBe('sk-super-secret-deepseek-key')

    await nextStore.deleteAiProvider(savedProvider.id)
    expect(nextStore.aiConfig.providers).toHaveLength(0)
    expect(localStorage.getItem('nokuo-ai-credentials')).toBeNull()
  })
})
