import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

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
    exists: vi.fn(async () => false),
    readText: vi.fn(),
    writeText: vi.fn(),
    readBinaryBase64: vi.fn(),
    writeBinaryBase64: vi.fn(),
    mkdir: vi.fn(),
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

describe('Vault Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    hostMock.vault.getRoot.mockResolvedValue(null)
    hostMock.vault.setRoot.mockResolvedValue(undefined)
  })

  it('initializes with default state', async () => {
    const { useVaultStore } = await import('../vault')
    const store = useVaultStore()

    expect(store.state.isUnlocked).toBe(false)
    expect(store.state.vaultRoot).toBeNull()
    expect(store.state.masterKey).toBeNull()
  })

  it('sets vault root correctly', async () => {
    const { useVaultStore } = await import('../vault')
    const store = useVaultStore()
    const path = '/path/to/vault'

    await store.setVaultRoot(path)

    expect(store.state.vaultRoot).toBe(path)
    expect(hostMock.vault.setRoot).toHaveBeenCalledWith(path)
  })

  it('locks the vault and clears sensitive data', async () => {
    const { useVaultStore } = await import('../vault')
    const store = useVaultStore()

    const masterKey = new Uint8Array([1, 2, 3])
    store.state.isUnlocked = true
    store.state.masterKey = masterKey

    expect(store.state.isUnlocked).toBe(true)
    expect(store.state.masterKey).not.toBeNull()

    store.lock()

    expect(store.state.isUnlocked).toBe(false)
    expect(store.state.masterKey).toBeNull()
    expect(store.state.manifest).toBeNull()
    expect(Array.from(masterKey)).toEqual([0, 0, 0])
  })

  it('initializes from host vault root', async () => {
    const { useVaultStore } = await import('../vault')
    const store = useVaultStore()
    const mockRoot = '/existing/vault'
    hostMock.vault.getRoot.mockResolvedValue(mockRoot)

    await store.init()

    expect(store.state.vaultRoot).toBe(mockRoot)
  })
})
