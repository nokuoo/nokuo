import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computeRemoteSyncRetryDelayMs } from '@/services/vault-remote-sync-service'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const bytesToBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')
const base64ToBytes = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'))

const deriveBytes = (seed: string, length = 32) => {
  const source = encoder.encode(seed || 'melon')
  const out = new Uint8Array(length)

  for (let i = 0; i < length; i++) {
    out[i] = source[i % source.length] ^ ((i * 31) % 251)
  }

  return out
}

let keyCounter = 0

const hostMock = vi.hoisted(() => ({
  runtime: {
    hasNativeHost: true,
    isDesktop: true,
    kind: 'tauri',
    platform: 'test',
    versions: { node: process.versions.node },
  },
  storage: {
    getValue: vi.fn(),
    setValue: vi.fn(),
    getBlobValue: vi.fn(),
    setBlobValue: vi.fn(),
  },
  content: {
    saveFileContent: vi.fn(),
    getFileContent: vi.fn(),
    deleteFileContent: vi.fn(),
    copyFileContent: vi.fn(),
  },
  dialog: {
    showSaveDialog: vi.fn(),
    showOpenDialog: vi.fn(),
    showOpenFolderDialog: vi.fn(),
    importMarkdownFiles: vi.fn(),
    selectVaultDirectory: vi.fn(),
    exportFile: vi.fn(),
  },
  vault: {
    getRoot: vi.fn(),
    setRoot: vi.fn(),
    exists: vi.fn(),
    mkdir: vi.fn(),
    readText: vi.fn(),
    writeText: vi.fn(),
    readBinaryBase64: vi.fn(),
    writeBinaryBase64: vi.fn(),
    rename: vi.fn(),
    delete: vi.fn(),
  },
  s3: {
    testConnection: vi.fn(),
    upload: vi.fn(),
    deleteFile: vi.fn(),
    listFiles: vi.fn(),
    downloadFile: vi.fn(),
  },
  events: {
    onLockVault: vi.fn(),
    onSwitchVault: vi.fn(),
    onVaultFileChanged: vi.fn(),
    offLockVault: vi.fn(),
    offSwitchVault: vi.fn(),
    offVaultFileChanged: vi.fn(),
  },
}))

vi.mock('@/platform/host', () => ({
  host: hostMock,
}))

vi.mock('../../utils/crypto', () => {
  class MockCryptoService {
    async init() {}

    async deriveKey(password: string, salt?: string) {
      const actualSalt = salt || `salt-${password}`
      return {
        key: deriveBytes(`${password}:${actualSalt}`),
        salt: actualSalt,
      }
    }

    async deriveSubKey(masterKey: Uint8Array, contextId: string) {
      return deriveBytes(`${bytesToBase64(masterKey)}:${contextId}`)
    }

    async hashKey(key: Uint8Array) {
      return bytesToBase64(key)
    }

    async encrypt(plainText: string, key: Uint8Array) {
      return {
        ciphertext: bytesToBase64(encoder.encode(JSON.stringify({ plainText, key: bytesToBase64(key) }))),
        nonce: 'mock-nonce',
      }
    }

    async decrypt(encryptedData: { ciphertext: string }, key: Uint8Array) {
      const payload = JSON.parse(decoder.decode(base64ToBytes(encryptedData.ciphertext)))
      if (payload.key !== bytesToBase64(key)) {
        throw new Error('ciphertext cannot be decrypted')
      }

      return payload.plainText
    }

    async generateKey() {
      keyCounter += 1
      return deriveBytes(`key-${keyCounter}`)
    }

    async encryptBytes(plain: Uint8Array, key: Uint8Array) {
      return encoder.encode(JSON.stringify({
        plain: bytesToBase64(plain),
        key: bytesToBase64(key),
      }))
    }

    async decryptBytes(blob: Uint8Array, key: Uint8Array) {
      const payload = JSON.parse(decoder.decode(blob))
      if (payload.key !== bytesToBase64(key)) {
        throw new Error('ciphertext cannot be decrypted')
      }

      return base64ToBytes(payload.plain)
    }
  }

  return {
    cryptoService: new MockCryptoService(),
  }
})

type FileEntry = {
  kind: 'file' | 'dir'
  value?: string
}

const createHostVaultMock = (initialRoot = '/test-vault') => {
  let vaultRoot: string | null = initialRoot
  const entries = new Map<string, FileEntry>()
  const keyValueStore = new Map<string, any>()
  const blobValueStore = new Map<string, any>()

  const ensureFile = (relativePath: string) => {
    const entry = entries.get(relativePath)
    if (!entry || entry.kind !== 'file') {
      throw new Error(`ENOENT: ${relativePath}`)
    }

    return entry.value ?? ''
  }

  const moveEntry = (from: string, to: string) => {
    const entry = entries.get(from)
    if (!entry) throw new Error(`ENOENT: ${from}`)
    entries.set(to, entry)
    entries.delete(from)
  }

  hostMock.storage.getValue.mockImplementation(async (key: string) => keyValueStore.get(key))
  hostMock.storage.setValue.mockImplementation(async (key: string, value: any) => {
      if (value === null) {
        keyValueStore.delete(key)
      } else {
        keyValueStore.set(key, value)
      }
    })
  hostMock.storage.getBlobValue.mockImplementation(async (key: string) => blobValueStore.get(key))
  hostMock.storage.setBlobValue.mockImplementation(async (key: string, value: any) => {
      if (value === null) {
        blobValueStore.delete(key)
      } else {
        blobValueStore.set(key, value)
      }
    })
  hostMock.content.saveFileContent.mockResolvedValue(undefined)
  hostMock.content.getFileContent.mockResolvedValue(undefined)
  hostMock.content.deleteFileContent.mockResolvedValue(undefined)
  hostMock.content.copyFileContent.mockResolvedValue(undefined)
  hostMock.dialog.showSaveDialog.mockResolvedValue({ canceled: true, filePath: undefined })
  hostMock.dialog.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
  hostMock.dialog.showOpenFolderDialog.mockResolvedValue({ canceled: true, filePaths: [] })
  hostMock.dialog.importMarkdownFiles.mockResolvedValue([])
  hostMock.dialog.selectVaultDirectory.mockImplementation(async () => vaultRoot)
  hostMock.dialog.exportFile.mockResolvedValue(undefined)
  hostMock.vault.getRoot.mockImplementation(async () => vaultRoot)
  hostMock.vault.setRoot.mockImplementation(async (path: string | null) => {
      vaultRoot = path
    })
  hostMock.vault.exists.mockImplementation(async (relativePath: string) => entries.has(relativePath))
  hostMock.vault.mkdir.mockImplementation(async (relativePath: string) => {
      entries.set(relativePath, { kind: 'dir' })
    })
  hostMock.vault.readText.mockImplementation(async (relativePath: string) => ensureFile(relativePath))
  hostMock.vault.writeText.mockImplementation(async (relativePath: string, content: string) => {
      entries.set(relativePath, { kind: 'file', value: content })
    })
  hostMock.vault.readBinaryBase64.mockImplementation(async (relativePath: string) => ensureFile(relativePath))
  hostMock.vault.writeBinaryBase64.mockImplementation(async (relativePath: string, base64: string) => {
      if (relativePath.endsWith('vault.json')) {
        entries.set(relativePath, { kind: 'file', value: Buffer.from(base64, 'base64').toString('utf8') })
        return
      }

      entries.set(relativePath, { kind: 'file', value: base64 })
    })
  hostMock.vault.rename.mockImplementation(async (from: string, to: string) => {
      moveEntry(from, to)
    })
  hostMock.vault.delete.mockImplementation(async (relativePath: string) => {
      entries.delete(relativePath)
      for (const key of Array.from(entries.keys())) {
        if (key.startsWith(`${relativePath}/`)) {
          entries.delete(key)
        }
      }
    })
  hostMock.s3.testConnection.mockResolvedValue({ success: true, message: 'ok' })
  hostMock.s3.upload.mockResolvedValue({ success: true })
  hostMock.s3.deleteFile.mockResolvedValue({ success: true })
  hostMock.s3.listFiles.mockResolvedValue({ success: true, files: [] })
  hostMock.s3.downloadFile.mockResolvedValue({ success: false, base64: '' })

  return {
    readFile(relativePath: string) {
      return entries.get(relativePath)?.value
    },
    hasEntry(relativePath: string) {
      return entries.has(relativePath)
    },
    writeText(relativePath: string, content: string) {
      entries.set(relativePath, { kind: 'file', value: content })
    },
    writeBinary(relativePath: string, base64: string) {
      entries.set(relativePath, { kind: 'file', value: base64 })
    },
  }
}

const enableS3Sync = async () => {
  const { useSettingsStore } = await import('../settings')
  const settingsStore = useSettingsStore()
  settingsStore.setS3Config({
    endpoint: 'https://oss-cn-beijing.aliyuncs.com',
    region: 'cn-beijing',
    accessKeyId: 'ak',
    secretAccessKey: 'sk',
    bucket: 'melon',
    enabled: true,
    syncEnabled: true,
  })
}

const encryptManifestForStore = async (store: any, manifest: any) => {
  const { cryptoService } = await import('../../utils/crypto')
  return bytesToBase64(await cryptoService.encryptBytes(encoder.encode(JSON.stringify(manifest)), store.state.masterKey!))
}

const encryptDocForStore = async (store: any, entry: any, content: string) => {
  const { cryptoService } = await import('../../utils/crypto')
  const docKey = await cryptoService.decryptBytes(base64ToBytes(entry.docKeyEnc), store.state.masterKey!)
  const payload = {
    version: 1,
    meta: { title: 'Remote', updatedAt: Date.now() },
    content,
  }
  return bytesToBase64(await cryptoService.encryptBytes(encoder.encode(JSON.stringify(payload)), docKey))
}

const mockRemoteVault = async (
  store: any,
  manifest: any,
  docs: Record<string, string>,
  extraFiles: Record<string, string> = {},
) => {
  const vaultId = store.state.vaultConfig.vaultId
  const manifestBase64 = await encryptManifestForStore(store, manifest)
  hostMock.s3.downloadFile.mockImplementation(async (key: string) => {
    const relativePath = key.replace(`vaults/${vaultId}/`, '')
    if (relativePath === 'manifest.enc') {
      return { success: true, base64: manifestBase64 }
    }

    if (docs[relativePath]) {
      return { success: true, base64: docs[relativePath] }
    }

    if (extraFiles[relativePath]) {
      return { success: true, base64: extraFiles[relativePath] }
    }

    return { success: false, base64: '' }
  })
}

const encryptJsonForStore = async (store: any, value: unknown) => {
  const { cryptoService } = await import('../../utils/crypto')
  return bytesToBase64(await cryptoService.encryptBytes(encoder.encode(JSON.stringify(value)), store.state.masterKey!))
}

const decryptFileForStore = async (store: any, base64: string) => {
  const { cryptoService } = await import('../../utils/crypto')
  const decrypted = await cryptoService.decryptBytes(base64ToBytes(base64), store.state.masterKey!)
  return JSON.parse(decoder.decode(decrypted))
}

const latestLocalSyncState = async (store: any) => {
  const { cryptoService } = await import('../../utils/crypto')
  const candidates = [
    ...hostMock.storage.setBlobValue.mock.calls.map((call, index) => ({
      call,
      order: hostMock.storage.setBlobValue.mock.invocationCallOrder[index] ?? 0,
    })),
    ...hostMock.storage.setValue.mock.calls.map((call, index) => ({
      call,
      order: hostMock.storage.setValue.mock.invocationCallOrder[index] ?? 0,
    })),
  ]
    .filter(({ call }) => String(call[0]).startsWith('nokuo-local-sync-state:'))
    .sort((a, b) => a.order - b.order)
  const syncStateWrite = candidates.at(-1)?.call
  const decrypted = await cryptoService.decryptBytes(base64ToBytes(syncStateWrite?.[1].payload), store.state.masterKey!)
  return JSON.parse(decoder.decode(decrypted))
}

describe('vault compatibility baseline', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    keyCounter = 0
    vi.clearAllMocks()
  })

  it('creates vault.json and encrypted manifest for a new vault', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    const recoveryKey = await store.createVault('Correct-Horse-Battery-Staple')

    expect(recoveryKey).toMatch(/^VAULT-([A-F0-9]{4}-){3}[A-F0-9]{4}$/)
    expect(backend.hasEntry('vault.json')).toBe(true)
    expect(backend.hasEntry('manifest.enc')).toBe(true)

    const persistedConfig = JSON.parse(backend.readFile('vault.json') || '{}')
    expect(persistedConfig.version).toBe(1)
    expect(persistedConfig.crypto.alg).toBe('XChaCha20-Poly1305')

    const manifestBlob = backend.readFile('manifest.enc')
    expect(manifestBlob).toBeTruthy()
    expect(manifestBlob).not.toContain('"nodes"')
  })

  it('rejects creating a vault inside a folder that already contains vault.json', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    backend.writeText('vault.json', JSON.stringify({
      version: 1,
      vaultId: 'existing-vault',
      kdf: {
        alg: 'argon2id',
        salt: 'salt',
        params: { memory: 65536, iterations: 3, parallelism: 2 },
      },
      crypto: { alg: 'XChaCha20-Poly1305' },
      createdAt: Date.now(),
    }))

    const originalConfig = backend.readFile('vault.json')
    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')

    await expect(store.createVault('Do-Not-Overwrite')).rejects.toThrow(
      'The selected folder already contains a Vault. Please choose another folder.',
    )
    expect(backend.readFile('vault.json')).toBe(originalConfig)
    expect(backend.hasEntry('manifest.enc')).toBe(false)
  })

  it('unlocks an existing vault with the recovery key', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    const recoveryKey = await store.createVault('Recovery-Password-1')

    store.lock()

    const unlocked = await store.unlockWithRecoveryKey(recoveryKey)

    expect(unlocked).toBe(true)
    expect(store.state.isUnlocked).toBe(true)
    expect(store.state.masterKey).not.toBeNull()
    expect(store.state.manifest).not.toBeNull()
  })

  it('rotates the recovery key and invalidates the previous one', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    const firstRecoveryKey = await store.createVault('Rotate-Recovery-Password')

    const rotatedRecoveryKey = await store.regenerateRecoveryKey('Rotate-Recovery-Password')

    store.lock()

    expect(await store.unlockWithRecoveryKey(firstRecoveryKey)).toBe(false)
    expect(await store.unlockWithRecoveryKey(rotatedRecoveryKey)).toBe(true)
  })

  it('resets the password without breaking recovery unlock', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    const recoveryKey = await store.createVault('Old-Password-123')

    await store.resetPassword('New-Password-456')

    store.lock()

    expect(await store.unlockVault('Old-Password-123')).toBe(false)
    expect(await store.unlockVault('New-Password-456')).toBe(true)

    store.lock()
    expect(await store.unlockWithRecoveryKey(recoveryKey)).toBe(true)
  })

  it('round-trips encrypted document content through manifest metadata', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Write-Document-Password')

    await store.writeDocumentContent('doc-1', 'Doc 1', 'secret document body')

    expect(store.state.manifest?.docs['doc-1']).toBeDefined()
    expect(backend.hasEntry('docs/d_doc-1.enc')).toBe(true)
    expect(backend.readFile('docs/d_doc-1.enc')).not.toContain('secret document body')

    const content = await store.readDocumentContent('doc-1')
    expect(content).toBe('secret document body')
  })

  it('reloads encrypted manifest state from disk after updateIndex', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Manifest-Password')

    const nodes = [
      {
        id: 'file-1',
        name: 'file-1.md',
        type: 'file',
        path: 'file-1.md',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]

    await store.updateIndex(nodes, ['folder-a'])
    store.state.manifest = null
    await store.loadManifest()

    expect(store.state.manifest?.nodes).toEqual(nodes)
    expect(store.state.manifest?.expandedFolders).toEqual(['folder-a'])
  })

  it('migrates legacy manifests to schema v2 and keeps a local encrypted backup', async () => {
    const { useVaultStore } = await import('../vault')
    const { cryptoService } = await import('../../utils/crypto')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Legacy-Manifest-Password')

    const legacyManifest = {
      version: 1,
      nodes: [],
      expandedFolders: [],
      docs: {
        'doc-legacy': {
          file: 'docs/d_doc-legacy.enc',
          updatedAt: Date.now(),
          revision: 3,
          lastSyncedRevision: 1,
          docKeyEnc: 'wrapped-key',
        },
      },
      assets: {},
    }
    const legacyBlob = await cryptoService.encryptBytes(encoder.encode(JSON.stringify(legacyManifest)), store.state.masterKey!)
    backend.writeBinary('manifest.enc', bytesToBase64(legacyBlob))

    await store.loadManifest()

    expect(store.state.manifest?.schemaVersion).toBe(2)
    expect(store.state.manifest?.docs['doc-legacy'].revisionId).toBe('legacy:doc-legacy:3')
    expect(backend.hasEntry('backups')).toBe(true)
  })

  it('persists document uploads in the local sync outbox before flushing', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    const { cryptoService } = await import('../../utils/crypto')
    createHostVaultMock()

    const settingsStore = useSettingsStore()
    settingsStore.setS3Config({
      endpoint: 'https://oss-cn-beijing.aliyuncs.com',
      region: 'cn-beijing',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
      bucket: 'melon',
      enabled: true,
      syncEnabled: true,
    })

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Outbox-Password')
    await store.writeDocumentContent('doc-outbox', 'Doc', 'queued content')
    await new Promise((resolve) => setTimeout(resolve, 0))

    const syncStateWrite = [...hostMock.storage.setBlobValue.mock.calls].reverse().find(([key]) => String(key).startsWith('nokuo-local-sync-state:'))
    expect(syncStateWrite?.[1].encrypted).toBe(true)
    const decrypted = await cryptoService.decryptBytes(base64ToBytes(syncStateWrite?.[1].payload), store.state.masterKey!)
    const syncState = JSON.parse(decoder.decode(decrypted))
    expect(syncState.outbox.some((item: any) => item.docId === 'doc-outbox')).toBe(true)
  })

  it('captures the previous local revision as the base for the first queued document edit', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Base-Content-Password')
    await store.writeDocumentContent('doc-base', 'Doc', 'first version')
    await new Promise((resolve) => setTimeout(resolve, 0))

    const syncState = await latestLocalSyncState(store)
    const localDocState = syncState.docs['doc-base']
    const queuedDocChange = syncState.outbox.find((item: any) => item.docId === 'doc-base')

    expect(localDocState.baseContent).toBe('')
    expect(localDocState.baseRevisionId).toBe(store.state.manifest?.docs['doc-base'].parentRevisionId)
    expect(localDocState.baseContentHash).toBeTruthy()
    expect(queuedDocChange.baseContent).toBe('')
    expect(queuedDocChange.baseRevisionId).toBe(store.state.manifest?.docs['doc-base'].parentRevisionId)
    expect(queuedDocChange.baseContentHash).toBeTruthy()
  })

  it('serializes frequent saves for the same document before queuing cloud uploads', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const originalWriteBinary = hostMock.vault.writeBinaryBase64.getMockImplementation()
    let delayedDocWrite = false
    hostMock.vault.writeBinaryBase64.mockImplementation(async (relativePath: string, base64: string) => {
      if (relativePath === 'docs/d_doc-rapid.enc' && !delayedDocWrite) {
        delayedDocWrite = true
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      return await originalWriteBinary?.(relativePath, base64)
    })

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Rapid-Save-Password')

    const firstSave = store.writeDocumentContent('doc-rapid', 'Doc', 'first rapid content')
    const secondSave = store.writeDocumentContent('doc-rapid', 'Doc', 'second rapid content')
    await Promise.all([firstSave, secondSave])

    const syncState = await latestLocalSyncState(store)
    const queuedDocChange = syncState.outbox.find((item: any) => item.kind === 'upload' && item.docId === 'doc-rapid')

    expect(await store.readDocumentContent('doc-rapid')).toBe('second rapid content')
    expect(queuedDocChange.content).toBe('second rapid content')
    expect(queuedDocChange.baseContent).toBe('')
    expect(queuedDocChange.baseRevisionId).not.toBe(store.state.manifest?.docs['doc-rapid'].parentRevisionId)

    await store.flushOutbox()
    expect(store.remoteSyncConflicts['doc-rapid']).toBeUndefined()
  })

  it('writes only document metadata for a content save', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Manifest-Coalesce-Password')
    await store.writeDocumentContent('doc-coalesce', 'Doc', 'content')
    await store.flushOutbox()

    hostMock.vault.writeBinaryBase64.mockClear()
    hostMock.s3.upload.mockClear()

    await store.writeDocumentContent('doc-coalesce', 'Doc', 'content updated')
    await store.flushOutbox()

    const writtenPaths = hostMock.vault.writeBinaryBase64.mock.calls.map(([relativePath]) => relativePath)
    const uploadedPaths = hostMock.s3.upload.mock.calls.map(([payload]) => payload?.name)

    // 正文保存不重写本地树 manifest，也不重复写索引。
    expect(writtenPaths.filter((path) => path === 'manifest.enc')).toHaveLength(0)
    expect(writtenPaths.filter((path) => path === 'meta/d_doc-coalesce.enc')).toHaveLength(1)
    expect(writtenPaths.filter((path) => path === 'meta/index.enc')).toHaveLength(1)
    expect(uploadedPaths).toContain('docs/d_doc-coalesce.enc')
    expect(uploadedPaths).toContain('meta/d_doc-coalesce.enc')
    expect(uploadedPaths).toContain('meta/index.enc')

    hostMock.vault.writeBinaryBase64.mockClear()
    hostMock.s3.upload.mockClear()
    await store.flushOutbox()

    expect(hostMock.vault.writeBinaryBase64.mock.calls
      .filter(([relativePath]) => relativePath === 'manifest.enc')).toHaveLength(0)
    expect(hostMock.s3.upload.mock.calls
      .filter(([payload]) => payload?.name === 'manifest.enc')).toHaveLength(0)
  })

  it('syncs through the account transport when the vault is account-bound', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    // Seed an account session with a far-future expiry so token acquisition
    // returns it directly without a refresh round-trip.
    localStorage.setItem('nokuo_account_session', JSON.stringify({
      user: {
        id: 'user-1',
        email: 'owner@example.com',
        displayName: 'Owner',
        planId: 'free',
        subscriptionStatus: 'inactive',
        currentPeriodEnd: null,
        isPro: false,
      },
      accessToken: 'token-good',
      refreshToken: 'refresh-1',
      accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      refreshTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
    }))

    const fetchCalls: Array<{ url: string; method: string }> = []
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      fetchCalls.push({ url: String(input?.url || input || ''), method: init?.method || 'GET' })
      return new Response(JSON.stringify({ success: true, size: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    try {
      const store = useVaultStore()
      await store.setVaultRoot('/test-vault')
      await store.createVault('Account-Sync-Password')

      const vaultConfig = JSON.parse(backend.readFile('vault.json') as string)
      backend.writeText('vault.json', JSON.stringify({
        ...vaultConfig,
        sharing: {
          mode: 'team',
          teamId: '11111111-1111-4111-8111-111111111111',
          teamVaultId: 'tv-1',
          storagePrefix: 'teams/11111111-1111-4111-8111-111111111111/vaults/vault-1',
          role: 'owner',
          keyVersion: 1,
        },
      }))
      await store.refreshVaultConfig()

      await store.writeDocumentContent('doc-account', 'Doc', 'account synced content')
      await store.flushOutbox()

      expect(fetchCalls.some((call) => call.method === 'PUT' && call.url.includes('/storage/objects'))).toBe(true)
      expect(hostMock.s3.upload).not.toHaveBeenCalled()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('merges with cloud state instead of blind-uploading when binding an already-bound vault', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    localStorage.setItem('nokuo_account_session', JSON.stringify({
      user: {
        id: 'user-1',
        email: 'owner@example.com',
        displayName: 'Owner',
        planId: 'free',
        subscriptionStatus: 'inactive',
        currentPeriodEnd: null,
        isPro: false,
      },
      accessToken: 'token-good',
      refreshToken: 'refresh-1',
      accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      refreshTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
    }))

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Bind-Order-Password')
    await store.writeDocumentContent('doc-local', 'Doc', 'local content')

    const localConfig = JSON.parse(backend.readFile('vault.json') as string)
    const vaultId = localConfig.vaultId as string
    const teamId = '11111111-1111-4111-8111-111111111111'
    const cloudConfig = {
      ...localConfig,
      keys: { ...localConfig.keys, masterKeyEnc: 'cloud-master-key-enc' },
      sharing: {
        mode: 'team',
        teamId,
        teamVaultId: 'tv-1',
        storagePrefix: `teams/${teamId}/vaults/${vaultId}`,
        role: 'owner',
        keyVersion: 1,
      },
    }
    const cloudConfigBase64 = Buffer.from(JSON.stringify(cloudConfig)).toString('base64')

    const timeline: string[] = []
    const putPaths: string[] = []
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = String(input?.url || input || '')
      const method = init?.method || 'GET'
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })

      if (url.includes('/api/teams/personal/ensure')) {
        return json({
          success: true,
          team: { id: teamId, name: 'Personal', slug: 'personal-x', planId: 'free', role: 'owner', isPersonal: true, createdAt: '2026-12-10T00:00:00.000Z' },
        })
      }
      if (url.includes(`/api/teams/${teamId}/vaults`) && !url.includes('/storage/') && method === 'GET') {
        return json({
          success: true,
          vaults: [{
            id: 'tv-1',
            teamId,
            vaultId,
            name: 'Personal Vault',
            storagePrefix: `teams/${teamId}/vaults/${vaultId}`,
            keyVersion: 1,
            status: 'active',
            createdAt: '2026-12-10T00:00:00.000Z',
          }],
        })
      }
      if (url.includes('/storage/objects')) {
        const parsed = new URL(url)
        const relativePath = parsed.searchParams.get('relativePath') || ''
        if (method === 'PUT') {
          const body = JSON.parse(String(init?.body || '{}'))
          putPaths.push(body.relativePath)
          timeline.push(`PUT:${body.relativePath}`)
          return json({ success: true, size: 1 })
        }
        if (relativePath === 'vault.json') {
          timeline.push('GET:vault.json')
          return json({ success: true, base64: cloudConfigBase64, size: cloudConfigBase64.length, lastModified: null })
        }
        if (relativePath) return json({ success: false, message: 'Blob not found' }, 404)
        return json({
          success: true,
          objects: [
            { relativePath: 'manifest.enc', size: 1, lastModified: null },
            { relativePath: 'vault.json', size: 1, lastModified: null },
          ],
        })
      }
      return json({ success: false, message: 'not found' }, 404)
    })

    try {
      await store.bindVaultToAccount()

      expect(timeline.indexOf('GET:vault.json')).toBeGreaterThanOrEqual(0)
      expect(timeline.indexOf('GET:vault.json')).toBeLessThan(timeline.indexOf('PUT:vault.json'))
      expect(putPaths).not.toContain('docs/d_doc-local.enc')
      expect(hostMock.s3.upload).not.toHaveBeenCalled()

      const boundConfig = JSON.parse(backend.readFile('vault.json') as string)
      expect(boundConfig.keys.masterKeyEnc).toBe('cloud-master-key-enc')
      expect(boundConfig.sharing).toMatchObject({ mode: 'team', teamId })
      expect(await store.readDocumentContent('doc-local')).toBe('local content')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('completes a hollow cloud shell from this device instead of merging against it', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    localStorage.setItem('nokuo_account_session', JSON.stringify({
      user: {
        id: 'user-1',
        email: 'owner@example.com',
        displayName: 'Owner',
        planId: 'free',
        subscriptionStatus: 'inactive',
        currentPeriodEnd: null,
        isPro: false,
      },
      accessToken: 'token-good',
      refreshToken: 'refresh-1',
      accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      refreshTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
    }))

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Bind-Order-Password')
    await store.writeDocumentContent('doc-local', 'Doc', 'local content')

    const localConfig = JSON.parse(backend.readFile('vault.json') as string)
    const vaultId = localConfig.vaultId as string
    const teamId = '11111111-1111-4111-8111-111111111111'
    const cloudConfig = {
      ...localConfig,
      sharing: {
        mode: 'team',
        teamId,
        teamVaultId: 'tv-1',
        storagePrefix: `teams/${teamId}/vaults/${vaultId}`,
        role: 'owner',
        keyVersion: 1,
      },
    }
    const cloudConfigBase64 = Buffer.from(JSON.stringify(cloudConfig)).toString('base64')

    const putPaths: string[] = []
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = String(input?.url || input || '')
      const method = init?.method || 'GET'
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })

      if (url.includes('/api/teams/personal/ensure')) {
        return json({
          success: true,
          team: { id: teamId, name: 'Personal', slug: 'personal-x', planId: 'free', role: 'owner', isPersonal: true, createdAt: '2026-12-10T00:00:00.000Z' },
        })
      }
      if (url.includes(`/api/teams/${teamId}/vaults`) && !url.includes('/storage/') && method === 'GET') {
        return json({
          success: true,
          vaults: [{
            id: 'tv-1',
            teamId,
            vaultId,
            name: 'Personal Vault',
            storagePrefix: `teams/${teamId}/vaults/${vaultId}`,
            keyVersion: 1,
            status: 'active',
            createdAt: '2026-12-10T00:00:00.000Z',
          }],
        })
      }
      if (url.includes('/storage/objects')) {
        const parsed = new URL(url)
        const relativePath = parsed.searchParams.get('relativePath') || ''
        if (method === 'PUT') {
          const body = JSON.parse(String(init?.body || '{}'))
          putPaths.push(body.relativePath)
          return json({ success: true, size: 1 })
        }
        if (relativePath === 'vault.json') {
          return json({ success: true, base64: cloudConfigBase64, size: cloudConfigBase64.length, lastModified: null })
        }
        if (relativePath) return json({ success: false, message: 'Blob not found' }, 404)
        return json({
          success: true,
          objects: [
            { relativePath: 'manifest.enc', size: 1, lastModified: null },
            { relativePath: 'vault.json', size: 1, lastModified: null },
          ],
        })
      }
      return json({ success: false, message: 'not found' }, 404)
    })

    try {
      await store.bindVaultToAccount()

      expect(putPaths).toContain('docs/d_doc-local.enc')
      expect(await store.readDocumentContent('doc-local')).toBe('local content')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('publishes a tree-only remote manifest with a document index', async () => {
    const { useVaultStore } = await import('../vault')
    const { cryptoService } = await import('../../utils/crypto')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Remote-Layout-Password')
    await store.writeDocumentContent('doc-remote-layout', 'Doc', 'remote layout body')
    await store.flushOutbox()

    const uploadCalls = hostMock.s3.upload.mock.calls.map(([payload]) => payload)
    const manifestUpload = [...uploadCalls].reverse().find((payload) => payload?.name === 'manifest.enc')
    const indexUpload = [...uploadCalls].reverse().find((payload) => payload?.name === 'meta/index.enc')

    expect(manifestUpload).toBeDefined()
    expect(indexUpload).toBeDefined()

    const decryptedManifest = await cryptoService.decryptBytes(
      new Uint8Array(manifestUpload!.buffer),
      store.state.masterKey!,
    )
    const remoteManifest = JSON.parse(decoder.decode(decryptedManifest))
    expect(remoteManifest.schemaVersion).toBe(3)
    expect(remoteManifest.docs).toBeUndefined()
    expect(Array.isArray(remoteManifest.nodes)).toBe(true)

    const decryptedIndex = await cryptoService.decryptBytes(
      new Uint8Array(indexUpload!.buffer),
      store.state.masterKey!,
    )
    const remoteIndex = JSON.parse(decoder.decode(decryptedIndex))
    expect(remoteIndex.docs['doc-remote-layout']).toBeDefined()
  })

  it('stores document metadata in split files and reloads them on unlock', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Split-Layout-Password')
    await store.writeDocumentContent('doc-split', 'Doc', 'split layout body')
    await store.saveManifest({ queueRemote: false, flushIndex: true })

    expect(backend.hasEntry('meta/d_doc-split.enc')).toBe(true)
    expect(backend.hasEntry('meta/index.enc')).toBe(true)

    const tree = await decryptFileForStore(store, backend.readFile('manifest.enc')!)
    expect(tree.schemaVersion).toBe(3)
    expect(tree.docs).toBeUndefined()

    const index = await decryptFileForStore(store, backend.readFile('meta/index.enc')!)
    expect(index.docs['doc-split'].revision).toBe(store.state.manifest?.docs['doc-split'].revision)

    store.lock()
    expect(await store.unlockVault('Split-Layout-Password')).toBe(true)

    expect(store.state.manifest?.docs['doc-split']).toBeDefined()
    expect(await store.readDocumentContent('doc-split')).toBe('split layout body')
  })

  it('recovers document metadata written after the last index flush', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Pending-Index-Password')
    await store.writeDocumentContent('doc-first', 'First', 'first body')
    await store.saveManifest({ queueRemote: false, flushIndex: true })
    const indexBeforeSecondSave = backend.readFile('meta/index.enc')!

    await store.writeDocumentContent('doc-second', 'Second', 'second body')
    store.lock()

    // 模拟「写完单篇元数据、索引还没落盘」就崩溃。
    backend.writeBinary('meta/index.enc', indexBeforeSecondSave)
    expect(backend.hasEntry('meta/pending.json')).toBe(true)

    expect(await store.unlockVault('Pending-Index-Password')).toBe(true)

    expect(store.state.manifest?.docs['doc-first']).toBeDefined()
    expect(store.state.manifest?.docs['doc-second']).toBeDefined()
    expect(await store.readDocumentContent('doc-second')).toBe('second body')
  })

  it('pulls documents from a split-layout remote index', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Split-Remote-Password')
    await store.writeDocumentContent('doc-split-remote', 'Doc', 'local body')
    await store.flushOutbox()

    const localEntry = store.state.manifest!.docs['doc-split-remote']
    const remoteEntry = {
      ...JSON.parse(JSON.stringify(localEntry)),
      revision: localEntry.revision + 1,
      parentRevisionId: localEntry.revisionId,
      revisionId: 'remote-split-revision',
      contentHash: 'remote-split-hash',
    }
    const remoteTree = {
      version: 1,
      schemaVersion: 3,
      deviceId: store.state.manifest!.deviceId,
      nodes: store.state.manifest!.nodes,
      expandedFolders: [],
      assets: {},
    }
    const remoteDoc = await encryptDocForStore(store, remoteEntry, 'remote split body')

    await mockRemoteVault(store, remoteTree, { [remoteEntry.file]: remoteDoc }, {
      'meta/index.enc': await encryptJsonForStore(store, { version: 1, docs: { 'doc-split-remote': remoteEntry } }),
    })

    await store.pullRemoteChanges('test')

    expect(store.state.manifest?.docs['doc-split-remote'].revisionId).toBe('remote-split-revision')
    expect(await store.readDocumentContent('doc-split-remote')).toBe('remote split body')
  })

  it('keeps a never-synced local-only document when pulling a remote manifest without it', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Local-Only-Password')
    await store.writeDocumentContent('doc-local-only', 'Doc', 'offline body')
    const stamp = '2026-01-01T00:00:00.000Z'
    await store.updateIndex([
      { id: 'offline-folder', name: 'Offline folder', type: 'folder', path: 'Offline folder', createdAt: stamp, updatedAt: stamp },
      { id: 'doc-local-only', name: 'Doc', type: 'file', path: 'Offline folder/Doc', parentId: 'offline-folder', createdAt: stamp, updatedAt: stamp },
    ], [])

    await enableS3Sync()
    await mockRemoteVault(store, {
      version: 1,
      schemaVersion: 2,
      deviceId: 'other-device',
      nodes: [],
      expandedFolders: [],
      assets: {},
      docs: {},
    }, {})

    await store.pullRemoteChanges('test')

    expect(store.state.manifest?.docs['doc-local-only']).toBeDefined()
    expect(store.state.manifest?.nodes).toEqual([
      expect.objectContaining({ id: 'offline-folder' }),
      expect.objectContaining({ id: 'doc-local-only', parentId: 'offline-folder' }),
    ])
    expect(await store.readDocumentContent('doc-local-only')).toBe('offline body')
    const syncState = await latestLocalSyncState(store)
    expect(syncState.outbox.some((item: any) => item.docId === 'doc-local-only' && item.kind === 'upload')).toBe(true)
  })

  it('applies remote node deletions and renames while a local edit is pending', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Nodes-Merge-Password')
    await store.writeDocumentContent('doc-a', 'A', 'a body')
    await store.writeDocumentContent('doc-b', 'B', 'b body')
    const stamp = '2026-01-01T00:00:00.000Z'
    const nodes = [
      { id: 'doc-a', name: 'a.md', type: 'file', path: 'a.md', createdAt: stamp, updatedAt: stamp },
      { id: 'doc-b', name: 'b.md', type: 'file', path: 'b.md', createdAt: stamp, updatedAt: stamp },
      { id: 'folder-1', name: 'Folder', type: 'folder', path: 'Folder', createdAt: stamp, updatedAt: stamp },
    ]
    await store.updateIndex(nodes as any, [])
    await store.flushOutbox()

    const syncedState = await latestLocalSyncState(store)
    expect(syncedState.lastSyncedNodes).toHaveLength(3)

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.nodes = [
      { ...nodes[0], name: 'a-renamed.md' },
      nodes[1],
    ]
    const remoteDocB = await encryptDocForStore(store, remoteManifest.docs['doc-b'], 'b body')
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-b'].file]: remoteDocB,
    })

    await store.writeDocumentContent('doc-b', 'B', 'b changed')
    await store.pullRemoteChanges('test')

    const mergedNodes = store.state.manifest?.nodes || []
    expect(mergedNodes.find((node: any) => node.id === 'folder-1')).toBeUndefined()
    expect(mergedNodes.find((node: any) => node.id === 'doc-a')?.name).toBe('a-renamed.md')
    expect(mergedNodes.find((node: any) => node.id === 'doc-b')?.name).toBe('b.md')
    expect(await store.readDocumentContent('doc-b')).toBe('b changed')

    remoteManifest.nodes[0].name = 'a-renamed-again.md'
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-b'].file]: remoteDocB,
    })
    await store.pullRemoteChanges('test')
    expect(store.state.manifest?.nodes.find(node => node.id === 'doc-a')?.name).toBe('a-renamed-again.md')
  })

  it('compacts expired document tombstones', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Compact-Password')
    await store.writeDocumentContent('doc-trash', 'Trash', 'trash body')
    await store.deleteDocument('doc-trash')

    expect(store.state.manifest?.docs['doc-trash']?.deleted).toBe(true)
    expect(backend.hasEntry('meta/d_doc-trash.enc')).toBe(true)

    const removed = await store.compactManifest(0)

    expect(removed).toEqual(['doc-trash'])
    expect(store.state.manifest?.docs['doc-trash']).toBeUndefined()
    expect(backend.hasEntry('meta/d_doc-trash.enc')).toBe(false)
    expect(backend.hasEntry('trash/d_doc-trash.enc')).toBe(false)
  })

  it('drops plaintext base content once a document is synced', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Local-State-Compact-Password')
    await store.writeDocumentContent('doc-compact', 'Doc', 'synced body')
    await store.flushOutbox()

    const syncState = await latestLocalSyncState(store)
    expect(syncState.docs['doc-compact']?.baseContent).toBeUndefined()
    expect(syncState.docs['doc-compact']?.dirty).toBe(false)
    expect(syncState.outbox.some((item: any) => item.docId === 'doc-compact')).toBe(false)
  })

  it('does not queue remote sync when only folder expansion changes', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Expansion-Only-Password')
    await store.flushOutbox()

    await store.updateIndex([], ['folder-a'])

    const syncState = await latestLocalSyncState(store)
    expect(store.state.manifest?.expandedFolders).toEqual(['folder-a'])
    expect(syncState.outbox).toHaveLength(0)
  })

  it('keeps the original remote base across repeated local saves before idle sync', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Repeated-Local-Saves-Password')
    await store.writeDocumentContent('doc-repeat', 'Doc', 'remote base')
    await store.flushOutbox()

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    const remoteDoc = await encryptDocForStore(store, remoteManifest.docs['doc-repeat'], 'remote base')
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-repeat'].file]: remoteDoc,
    })

    await store.writeDocumentContent('doc-repeat', 'Doc', 'remote base local one')
    await store.writeDocumentContent('doc-repeat', 'Doc', 'remote base local two')

    const syncState = await latestLocalSyncState(store)
    const queuedDocChange = syncState.outbox.find((item: any) => item.kind === 'upload' && item.docId === 'doc-repeat')

    expect(queuedDocChange.baseContent).toBe('remote base')
    expect(queuedDocChange.baseRevisionId).toBe(remoteManifest.docs['doc-repeat'].revisionId)

    await store.syncNow('editor-idle')

    expect(store.remoteSyncConflicts['doc-repeat']).toBeUndefined()
  })

  it('pulls a clean remote document update through staging', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Pull-Remote-Password')
    await store.writeDocumentContent('doc-sync', 'Doc', 'local base')
    await store.flushOutbox()

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.docs['doc-sync'].revision += 1
    remoteManifest.docs['doc-sync'].parentRevisionId = remoteManifest.docs['doc-sync'].revisionId
    remoteManifest.docs['doc-sync'].revisionId = 'remote-revision-2'
    remoteManifest.docs['doc-sync'].contentHash = 'remote-hash-2'
    const remoteDoc = await encryptDocForStore(store, remoteManifest.docs['doc-sync'], 'remote update')
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-sync'].file]: remoteDoc,
    })

    await store.pullRemoteChanges('test')

    expect(await store.readDocumentContent('doc-sync')).toBe('remote update')
    expect(store.state.manifest?.docs['doc-sync'].revisionId).toBe('remote-revision-2')
  })

  it('pulls remote dev workspace files during normal sync', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Workspace-Pull-Password')

    const remoteWorkspace = '{"projects":[{"id":"p1","name":"Remote","affiliation":"","items":[]}]}'
    backend.writeText('dev-workspace/workspace.enc', 'local-stale')
    await mockRemoteVault(store, store.state.manifest, {
      'dev-workspace/workspace.enc': bytesToBase64(encoder.encode(remoteWorkspace)),
    })

    await store.pullRemoteChanges('test')

    expect(backend.readFile('dev-workspace/workspace.enc')).toBe(remoteWorkspace)
  })

  it('does not overwrite pending local dev workspace changes during pull', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Workspace-Pending-Password')
    await store.flushOutbox()

    const localWorkspace = '{"projects":[{"id":"local","name":"Local","affiliation":"","items":[]}]}'
    const remoteWorkspace = '{"projects":[{"id":"remote","name":"Remote","affiliation":"","items":[]}]}'
    hostMock.s3.upload.mockRejectedValueOnce(new Error('network down'))
    await store.writeVaultText('dev-workspace/workspace.enc', localWorkspace)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await mockRemoteVault(store, store.state.manifest, {
      'dev-workspace/workspace.enc': bytesToBase64(encoder.encode(remoteWorkspace)),
    })

    await store.pullRemoteChanges('test')

    expect(backend.readFile('dev-workspace/workspace.enc')).toBe(localWorkspace)
  })

  it('does not commit a remote pull when staged document download fails', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Failed-Stage-Password')
    await store.writeDocumentContent('doc-stage', 'Doc', 'local base')
    await store.flushOutbox()

    const originalRevisionId = store.state.manifest?.docs['doc-stage'].revisionId
    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.docs['doc-stage'].revisionId = 'remote-missing-object'
    remoteManifest.docs['doc-stage'].contentHash = 'missing-hash'
    await mockRemoteVault(store, remoteManifest, {})

    await expect(store.pullRemoteChanges('test')).rejects.toThrow('Failed to download remote document')

    expect(await store.readDocumentContent('doc-stage')).toBe('local base')
    expect(store.state.manifest?.docs['doc-stage'].revisionId).toBe(originalRevisionId)
  })

  it('keeps local pending documents and tree nodes during pull', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Pending-Local-Password')
    await store.writeDocumentContent('doc-local-new', 'Local', 'pending local')
    store.state.manifest!.nodes = [{ id: 'doc-local-new', name: 'Local.md', type: 'file' }]
    await store.saveManifest({ queueRemote: false })

    const remoteManifest = {
      ...JSON.parse(JSON.stringify(store.state.manifest)),
      nodes: [],
      docs: {},
    }
    await mockRemoteVault(store, remoteManifest, {})

    await store.pullRemoteChanges('test')

    expect(store.state.manifest?.docs['doc-local-new']).toBeDefined()
    expect(store.state.manifest?.nodes.some((node: any) => node.id === 'doc-local-new')).toBe(true)
  })

  it('keeps local pending manifest-only tree changes during pull', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Pending-Tree-Password')
    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.nodes = [
      { id: 'folder', name: 'Folder', type: 'folder', parentId: 'root_notes', path: 'Folder' },
      { id: 'doc-a', name: 'A.md', type: 'file', parentId: 'root_notes', path: 'A.md' },
    ]
    store.state.manifest!.nodes = [
      { id: 'folder', name: 'Folder', type: 'folder', parentId: 'root_notes', path: 'Folder' },
      { id: 'doc-a', name: 'A.md', type: 'file', parentId: 'folder', path: 'Folder/A.md' },
    ]
    store.deferRemoteFlush(10_000)
    await store.saveManifest()
    await mockRemoteVault(store, remoteManifest, {})

    await store.syncNow('test')

    const movedNode = store.state.manifest?.nodes.find((node: any) => node.id === 'doc-a')
    expect(movedNode?.parentId).toBe('folder')
    expect(movedNode?.path).toBe('Folder/A.md')
  })

  it('resolves local remote-sync conflicts by rebasing before upload', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Rebase-Conflict-Password')
    await store.writeDocumentContent('doc-conflict', 'Doc', 'base')
    await store.flushOutbox()

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.docs['doc-conflict'].revision += 1
    remoteManifest.docs['doc-conflict'].parentRevisionId = remoteManifest.docs['doc-conflict'].revisionId
    remoteManifest.docs['doc-conflict'].revisionId = 'remote-conflict-revision'
    remoteManifest.docs['doc-conflict'].contentHash = 'remote-conflict-hash'
    const remoteDoc = await encryptDocForStore(store, remoteManifest.docs['doc-conflict'], 'remote changed')
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-conflict'].file]: remoteDoc,
    })

    await store.writeDocumentContent('doc-conflict', 'Doc', 'local changed')
    await store.flushOutbox()

    expect(store.remoteSyncConflicts['doc-conflict']?.remoteContent).toBe('remote changed')

    await store.resolveRemoteSyncConflict('doc-conflict', 'local')
    await store.flushOutbox()

    expect(store.remoteSyncConflicts['doc-conflict']).toBeUndefined()
    expect(store.state.manifest?.docs['doc-conflict'].parentRevisionId).toBe('remote-conflict-revision')
    expect(hostMock.s3.upload).toHaveBeenCalledWith(
      expect.objectContaining({ key: expect.stringMatching(/docs\/d_doc-conflict\.enc$/) }),
      expect.any(Object),
    )
  })

  it('keeps uploading other documents while one document has a remote conflict', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Conflict-Queue-Password')
    await store.writeDocumentContent('doc-conflict', 'Doc', 'base')
    await store.writeDocumentContent('doc-other', 'Other', 'other base')
    await store.flushOutbox()

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.docs['doc-conflict'].revision += 1
    remoteManifest.docs['doc-conflict'].parentRevisionId = remoteManifest.docs['doc-conflict'].revisionId
    remoteManifest.docs['doc-conflict'].revisionId = 'remote-conflict-revision'
    remoteManifest.docs['doc-conflict'].contentHash = 'remote-conflict-hash'
    const remoteDoc = await encryptDocForStore(store, remoteManifest.docs['doc-conflict'], 'remote changed')
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-conflict'].file]: remoteDoc,
    })

    vi.mocked(hostMock.s3.upload).mockClear()
    await store.writeDocumentContent('doc-conflict', 'Doc', 'local changed')
    await store.writeDocumentContent('doc-other', 'Other', 'other changed')
    hostMock.storage.setBlobValue.mockClear()
    await store.flushOutbox()

    expect(store.remoteSyncConflicts['doc-conflict']?.remoteContent).toBe('remote changed')
    expect(hostMock.s3.upload).toHaveBeenCalledWith(
      expect.objectContaining({ key: expect.stringMatching(/docs\/d_doc-other\.enc$/) }),
      expect.any(Object),
    )
    const syncState = await latestLocalSyncState(store)
    expect(syncState.outbox.some((item: any) => item.docId === 'doc-conflict')).toBe(true)
    // 任意一次落盘后退出，重启都能读取冲突文档的待传操作。
    const storedSnapshots = hostMock.storage.setBlobValue.mock.calls.filter(([key]) => String(key).startsWith('nokuo-local-sync-state:'))
    expect(storedSnapshots.length).toBeGreaterThan(0)
    for (const [, snapshot] of storedSnapshots) {
      const { outbox } = await decryptFileForStore(store, snapshot.payload)
      expect(outbox).toContainEqual(expect.objectContaining({ docId: 'doc-conflict', kind: 'upload' }))
    }
    store.lock()
    setActivePinia(createPinia())
    const reopened = useVaultStore()
    await reopened.setVaultRoot('/test-vault')
    await expect(reopened.unlockVault('Conflict-Queue-Password')).resolves.toBe(true)
    await reopened.flushOutbox()
    expect(reopened.remoteSyncConflicts['doc-conflict']?.remoteContent).toBe('remote changed')
    reopened.lock()
  })

  it('resolves remote conflicts by adopting remote content and clearing doc outbox', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Keep-Remote-Password')
    await store.writeDocumentContent('doc-remote-choice', 'Doc', 'base')
    await store.flushOutbox()

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.docs['doc-remote-choice'].revisionId = 'remote-choice-revision'
    remoteManifest.docs['doc-remote-choice'].contentHash = 'remote-choice-hash'
    const remoteDoc = await encryptDocForStore(store, remoteManifest.docs['doc-remote-choice'], 'remote chosen')
    await mockRemoteVault(store, remoteManifest, {
      [remoteManifest.docs['doc-remote-choice'].file]: remoteDoc,
    })

    await store.writeDocumentContent('doc-remote-choice', 'Doc', 'local dirty')
    await store.flushOutbox()
    await store.resolveRemoteSyncConflict('doc-remote-choice', 'remote')

    const syncState = await latestLocalSyncState(store)
    expect(await store.readDocumentContent('doc-remote-choice')).toBe('remote chosen')
    expect(syncState.outbox.some((item: any) => item.docId === 'doc-remote-choice')).toBe(false)
    expect(syncState.docs['doc-remote-choice'].baseRevisionId).toBe('remote-choice-revision')
  })

  it('applies remote tombstones for clean local documents', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Remote-Delete-Password')
    await store.writeDocumentContent('doc-delete', 'Doc', 'base')
    store.state.manifest!.nodes = [{ id: 'doc-delete', name: 'Delete.md', type: 'file' }]
    await store.flushOutbox()

    const remoteManifest = JSON.parse(JSON.stringify(store.state.manifest))
    remoteManifest.docs['doc-delete'].deleted = true
    remoteManifest.docs['doc-delete'].deletedAt = Date.now()
    remoteManifest.docs['doc-delete'].parentRevisionId = remoteManifest.docs['doc-delete'].revisionId
    remoteManifest.docs['doc-delete'].revisionId = 'remote-delete-revision'
    remoteManifest.nodes = []
    await mockRemoteVault(store, remoteManifest, {})

    await store.pullRemoteChanges('test')

    expect(store.state.manifest?.docs['doc-delete'].deleted).toBe(true)
    expect(store.state.manifest?.nodes.some((node: any) => node.id === 'doc-delete')).toBe(false)
  })

  it('rejects restoring a remote vault when the remote config vaultId does not match', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    const backend = createHostVaultMock()
    const settingsStore = useSettingsStore()
    settingsStore.s3Config.enabled = true
    settingsStore.s3Config.syncEnabled = true

    hostMock.s3.listFiles.mockResolvedValue({
      success: true,
      files: [
        { key: 'vaults/remote-vault/vault.json', lastModified: '2026-04-17T00:00:00.000Z' },
        { key: 'vaults/remote-vault/manifest.enc', lastModified: '2026-04-17T00:00:00.000Z' },
      ],
    })

    hostMock.s3.downloadFile.mockImplementation(async (key: string) => {
      if (key.endsWith('vault.json')) {
        const remoteConfig = {
          version: 1,
          vaultId: 'different-vault',
          kdf: {
            alg: 'argon2id',
            salt: 'salt',
            params: { memory: 65536, iterations: 3, parallelism: 2 },
          },
          crypto: { alg: 'XChaCha20-Poly1305' },
          createdAt: Date.now(),
        }
        return { success: true, base64: Buffer.from(JSON.stringify(remoteConfig)).toString('base64') }
      }

      return { success: true, base64: Buffer.from('dummy').toString('base64') }
    })

    const store = useVaultStore()
    await store.setVaultRoot('/restore-target')

    await expect(store.restoreVaultFromS3('remote-vault')).rejects.toThrow('Remote vault ID does not match the requested vault')
    expect(backend.hasEntry('vault.json')).toBe(false)
    expect(backend.hasEntry('manifest.enc')).toBe(false)
  })

  it('rejects unsupported vault config versions during refresh', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()

    backend.writeText('vault.json', JSON.stringify({
      version: 2,
      vaultId: 'vault-1',
      kdf: {
        alg: 'argon2id',
        salt: 'salt',
        params: { memory: 65536, iterations: 3, parallelism: 2 },
      },
      crypto: { alg: 'XChaCha20-Poly1305' },
      createdAt: Date.now(),
    }))

    const store = useVaultStore()
    await expect(store.setVaultRoot('/test-vault')).rejects.toThrow('Unsupported vault config version: 2')
  })

  it('rejects unsupported manifest versions during load', async () => {
    const { useVaultStore } = await import('../vault')
    const { cryptoService } = await import('../../utils/crypto')
    const backend = createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Manifest-Version-Password')

    const manifestBlob = await cryptoService.encryptBytes(
      encoder.encode(JSON.stringify({
        version: 2,
        nodes: [],
        expandedFolders: [],
        docs: {},
        assets: {},
      })),
      store.state.masterKey!,
    )

    backend.writeBinary('manifest.enc', bytesToBase64(manifestBlob))
    store.state.manifest = null

    await expect(store.loadManifest()).rejects.toThrow('Unsupported manifest version: 2')
  })

  it('keeps the target vault untouched when remote restore fails mid-way', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    const backend = createHostVaultMock()
    const settingsStore = useSettingsStore()
    settingsStore.s3Config.enabled = true
    settingsStore.s3Config.syncEnabled = true

    hostMock.s3.listFiles.mockResolvedValue({
      success: true,
      files: [
        { key: 'vaults/restore-vault/vault.json', lastModified: '2026-04-17T00:00:00.000Z' },
        { key: 'vaults/restore-vault/manifest.enc', lastModified: '2026-04-17T00:00:00.000Z' },
      ],
    })

    hostMock.s3.downloadFile.mockImplementation(async (key: string) => {
      if (key.endsWith('vault.json')) {
        const remoteConfig = {
          version: 1,
          vaultId: 'restore-vault',
          kdf: {
            alg: 'argon2id',
            salt: 'salt',
            params: { memory: 65536, iterations: 3, parallelism: 2 },
          },
          crypto: { alg: 'XChaCha20-Poly1305' },
          createdAt: Date.now(),
        }
        return { success: true, base64: Buffer.from(JSON.stringify(remoteConfig)).toString('base64') }
      }

      return { success: false, base64: '' }
    })

    const store = useVaultStore()
    await store.setVaultRoot('/restore-target')

    await expect(store.restoreVaultFromS3('restore-vault')).rejects.toThrow('Failed to download remote file: manifest.enc')
    expect(backend.hasEntry('vault.json')).toBe(false)
    expect(backend.hasEntry('manifest.enc')).toBe(false)
  })

  it('clears stale local workspace data before restoring another vault', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    const backend = createHostVaultMock()
    const settingsStore = useSettingsStore()
    settingsStore.s3Config.enabled = true
    settingsStore.s3Config.syncEnabled = true

    backend.writeText('vault.json', JSON.stringify({
      version: 1,
      vaultId: 'stale-local-vault',
      kdf: {
        alg: 'argon2id',
        salt: 'salt',
        params: { memory: 65536, iterations: 3, parallelism: 2 },
      },
      crypto: { alg: 'XChaCha20-Poly1305' },
      createdAt: Date.now(),
    }))
    backend.writeBinary('manifest.enc', bytesToBase64(encoder.encode('old-manifest')))
    backend.writeBinary('docs/d_old.enc', bytesToBase64(encoder.encode('old-doc')))
    backend.writeText('dev-workspace/meta.json', JSON.stringify({ stale: true }))
    backend.writeText('dev-workspace/workspace.enc', 'old-workspace')

    hostMock.s3.listFiles.mockResolvedValue({
      success: true,
      files: [
        { key: 'vaults/restore-vault/vault.json', lastModified: '2026-04-17T00:00:00.000Z' },
        { key: 'vaults/restore-vault/manifest.enc', lastModified: '2026-04-17T00:00:00.000Z' },
      ],
    })

    hostMock.s3.downloadFile.mockImplementation(async (key: string) => {
      if (key.endsWith('vault.json')) {
        const remoteConfig = {
          version: 1,
          vaultId: 'restore-vault',
          kdf: {
            alg: 'argon2id',
            salt: 'salt',
            params: { memory: 65536, iterations: 3, parallelism: 2 },
          },
          crypto: { alg: 'XChaCha20-Poly1305' },
          createdAt: Date.now(),
        }
        return { success: true, base64: Buffer.from(JSON.stringify(remoteConfig)).toString('base64') }
      }

      return { success: true, base64: Buffer.from('new-manifest').toString('base64') }
    })

    const store = useVaultStore()
    await store.setVaultRoot('/restore-target')
    await store.restoreVaultFromS3('restore-vault')

    expect(backend.hasEntry('docs/d_old.enc')).toBe(false)
    expect(backend.hasEntry('dev-workspace/meta.json')).toBe(false)
    expect(backend.hasEntry('dev-workspace/workspace.enc')).toBe(false)
    expect(backend.hasEntry('vault.json')).toBe(true)
    expect(backend.hasEntry('manifest.enc')).toBe(true)
  })

  it('looks up document remote sync status by encrypted relative path', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Remote-Status-Password')
    await store.ensureDocumentEntry('doc-1', false)

    store.remoteSyncStatus['docs/d_doc-1.enc'] = { state: 'pending', lastQueuedAt: 123 }

    expect(store.getDocRemoteSyncStatus('doc-1').state).toBe('pending')
    expect(store.getRemoteSyncStatusForPath('docs\\d_doc-1.enc').state).toBe('pending')
  })

  it('queues dev workspace files for cloud sync when written through vault storage', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    createHostVaultMock()

    const settingsStore = useSettingsStore()
    settingsStore.setS3Config({
      endpoint: 'https://oss-cn-beijing.aliyuncs.com',
      region: 'cn-beijing',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
      bucket: 'melon',
      enabled: true,
      syncEnabled: true,
    })

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Workspace-Sync-Password')
    hostMock.s3.upload.mockClear()

    await store.writeVaultText('dev-workspace/workspace.enc', '{"projects":[]}')
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(hostMock.s3.upload).toHaveBeenCalledWith(
      expect.objectContaining({
        key: expect.stringMatching(/vaults\/.+\/dev-workspace\/workspace\.enc$/),
      }),
      expect.objectContaining({
        bucket: 'melon',
      }),
    )
  })

  it('waits for immediate dev workspace upload before returning', async () => {
    const { useVaultStore } = await import('../vault')
    createHostVaultMock()
    await enableS3Sync()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Workspace-Upload-Completion-Password')
    hostMock.s3.upload.mockClear()

    let releaseUpload!: () => void
    let uploadStarted!: () => void
    const uploadStartedPromise = new Promise<void>((resolve) => {
      uploadStarted = resolve
    })
    const uploadFinished = new Promise<void>((resolve) => {
      releaseUpload = resolve
    })
    hostMock.s3.upload.mockImplementationOnce(async () => {
      uploadStarted()
      await uploadFinished
      return { success: true }
    })

    let settled = false
    const writePromise = store.writeVaultText('dev-workspace/workspace.enc', '{"projects":[]}')
      .then(() => { settled = true })

    await uploadStartedPromise
    await Promise.resolve()
    expect(settled).toBe(false)

    releaseUpload()
    await writePromise
    expect(settled).toBe(true)
  })

  it('computes exponential retry delays with a 30s cap', () => {
    expect(computeRemoteSyncRetryDelayMs(1)).toBe(1000)
    expect(computeRemoteSyncRetryDelayMs(2)).toBe(2000)
    expect(computeRemoteSyncRetryDelayMs(3)).toBe(4000)
    expect(computeRemoteSyncRetryDelayMs(5)).toBe(16000)
    expect(computeRemoteSyncRetryDelayMs(10)).toBe(30000)
    expect(computeRemoteSyncRetryDelayMs(0)).toBe(1000)
  })

  it('derives sync mode from legacy s3 flags without a stored mode map', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    createHostVaultMock()

    const settingsStore = useSettingsStore()
    settingsStore.setS3Config({ enabled: true, syncEnabled: true })

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Mode-Derivation-1')

    const vaultId = store.state.vaultConfig?.vaultId
    expect(vaultId).toBeTruthy()
    await store.refreshVaultConfig()
    // 旧标志双开、无映射：存量用户行为不变（新建库派生 s3）。
    expect(store.getSyncMode()).toBe('s3')
    expect(store.isRemoteSyncActive()).toBe(true)
    // 打开时已回填映射为 s3，之后关掉旧标志也不再走云端（标志仍是硬门槛）。
    expect(JSON.parse(localStorage.getItem('nokuo-sync-modes') || '{}')[vaultId as string]).toBe('s3')
  })

  it('stored local mode overrides legacy s3 flags for this vault', async () => {
    const { useVaultStore } = await import('../vault')
    const { useSettingsStore } = await import('../settings')
    const { saveSyncMode } = await import('@/services/sync-mode')
    createHostVaultMock()

    const settingsStore = useSettingsStore()
    settingsStore.setS3Config({ enabled: true, syncEnabled: true })

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Mode-Derivation-2')
    const vaultId = store.state.vaultConfig?.vaultId as string

    saveSyncMode(vaultId, 'local')

    expect(store.getSyncMode()).toBe('local')
    expect(store.isRemoteSyncActive()).toBe(false)
  })

  it('account binding wins over a stored local mode', async () => {
    const { useVaultStore } = await import('../vault')
    const { saveSyncMode } = await import('@/services/sync-mode')
    createHostVaultMock()

    const store = useVaultStore()
    await store.setVaultRoot('/test-vault')
    await store.createVault('Mode-Derivation-3')
    const vaultId = store.state.vaultConfig?.vaultId as string

    saveSyncMode(vaultId, 'local')
    // 模拟绑定落盘后的 vaultConfig（bindVaultToAccount 内部已覆盖此路径）。
    store.state.vaultConfig = {
      ...(store.state.vaultConfig as NonNullable<typeof store.state.vaultConfig>),
      sharing: { mode: 'team', teamId: 'team-1', role: 'owner' },
    }

    expect(store.getSyncMode()).toBe('account')
    expect(store.isRemoteSyncActive()).toBe(true)
  })

  const setRestoreAccountSession = () => {
    localStorage.setItem('nokuo_account_session', JSON.stringify({
      user: {
        id: 'user-1',
        email: 'owner@example.com',
        displayName: 'Owner',
        planId: 'free',
        subscriptionStatus: 'inactive',
        currentPeriodEnd: null,
        isPro: false,
      },
      accessToken: 'token-good',
      refreshToken: 'refresh-1',
      accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      refreshTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
    }))
  }

  const toBase64 = (value: string) => Buffer.from(value, 'utf-8').toString('base64')

  const installCloudObjectsMock = (objects: Map<string, string>) => vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
    const url = new URL(String(input?.url || input || ''))
    const relativePath = url.searchParams.get('relativePath')
    if (relativePath) {
      const hit = objects.get(relativePath)
      return new Response(JSON.stringify(hit ? { success: true, base64: hit } : { success: false, message: 'Not found' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({
      success: true,
      objects: [...objects.keys()].map((path) => ({
        key: `teams/team-1/vaults/x/${path}`,
        relativePath: path,
        size: 1,
        lastModified: null,
      })),
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })

  const cloudVaultConfig = (vaultId: string) => ({
    version: 1,
    vaultId,
    sharing: {
      mode: 'team',
      teamId: '11111111-1111-4111-8111-111111111111',
      teamVaultId: 'tv-1',
      storagePrefix: `teams/11111111-1111-4111-8111-111111111111/vaults/${vaultId}`,
      role: 'owner',
      keyVersion: 1,
    },
    kdf: {
      alg: 'argon2id',
      salt: 'salt',
      params: { memory: 65536, iterations: 3, parallelism: 2 },
    },
    crypto: { alg: 'XChaCha20-Poly1305' },
    createdAt: Date.now(),
  })

  it('restores a vault from the account cloud into the local folder', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()
    setRestoreAccountSession()
    const fetchSpy = installCloudObjectsMock(new Map([
      ['vault.json', toBase64(JSON.stringify(cloudVaultConfig('cloud-vault-1')))],
      ['manifest.enc', toBase64('manifest-bytes')],
      ['docs/d_doc-1.enc', toBase64('doc-bytes')],
    ]))

    try {
      const store = useVaultStore()
      await store.setVaultRoot('/test-vault')
      await store.restoreVaultFromAccount('11111111-1111-4111-8111-111111111111', 'cloud-vault-1')

      expect(store.state.vaultConfig?.vaultId).toBe('cloud-vault-1')
      expect(backend.hasEntry('manifest.enc')).toBe(true)
      expect(backend.hasEntry('docs/d_doc-1.enc')).toBe(true)
      expect(store.getSyncMode()).toBe('account')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('rejects account restore when the cloud vault has no vault.json and leaves the target untouched', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()
    setRestoreAccountSession()
    const fetchSpy = installCloudObjectsMock(new Map([
      ['manifest.enc', toBase64('manifest-bytes')],
    ]))

    try {
      const store = useVaultStore()
      await store.setVaultRoot('/test-vault')
      backend.writeText('vault.json', 'sentinel-config')

      await expect(store.restoreVaultFromAccount('11111111-1111-4111-8111-111111111111', 'cloud-vault-1'))
        .rejects.toThrow('Remote vault config not found')
      expect(backend.readFile('vault.json')).toBe('sentinel-config')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('rejects account restore when the cloud vault id does not match and leaves the target untouched', async () => {
    const { useVaultStore } = await import('../vault')
    const backend = createHostVaultMock()
    setRestoreAccountSession()
    const fetchSpy = installCloudObjectsMock(new Map([
      ['vault.json', toBase64(JSON.stringify(cloudVaultConfig('other-vault')))],
      ['manifest.enc', toBase64('manifest-bytes')],
    ]))

    try {
      const store = useVaultStore()
      await store.setVaultRoot('/test-vault')
      backend.writeText('vault.json', 'sentinel-config')

      await expect(store.restoreVaultFromAccount('11111111-1111-4111-8111-111111111111', 'cloud-vault-1'))
        .rejects.toThrow('Remote vault ID does not match the requested vault')
      expect(backend.readFile('vault.json')).toBe('sentinel-config')
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
