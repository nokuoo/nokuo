import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const filesStoreMock = {
  currentFile: null as any,
  getNodeById: vi.fn(),
  refreshFiles: vi.fn(async () => {}),
  setCurrentFile: vi.fn(async () => {}),
  updateFileContent: vi.fn(async () => {}),
  createFile: vi.fn(async () => ({ id: 'copy-file' })),
  $onAction: vi.fn(),
}

const vaultStoreMock = {
  state: {
    vaultConfig: null as any,
    isUnlocked: false,
  },
  deferRemoteFlush: vi.fn(),
  readDocumentContent: vi.fn(async () => ''),
  loadManifest: vi.fn(async () => {}),
  syncNow: vi.fn(async () => {}),
  downloadAllFromS3: vi.fn(async () => {}),
  downloadVaultFileFromS3: vi.fn(async () => {}),
  wasRecentlyWrittenLocally: vi.fn(() => false),
}

const devWorkspaceStoreMock = {
  init: vi.fn(async () => {
    await devWorkspaceStoreMock.reloadFromDisk()
  }),
  reloadFromDisk: vi.fn(async () => {}),
}

const settingsStoreMock = {
  s3Config: {
    enabled: false,
    syncEnabled: false,
  },
}

const onVaultFileChanged = vi.fn()
const offVaultFileChanged = vi.fn()
const removeEventListener = vi.fn()
const flushBackgroundTasks = () => new Promise(resolve => setTimeout(resolve, 0))

vi.mock('../files', () => ({
  useFilesStore: () => filesStoreMock,
}))

vi.mock('../vault', () => ({
  useVaultStore: () => vaultStoreMock,
}))

vi.mock('../settings', () => ({
  useSettingsStore: () => settingsStoreMock,
}))

vi.mock('../devWorkspace', () => ({
  useDevWorkspaceStore: () => devWorkspaceStoreMock,
}))

vi.mock('@/platform/host', () => ({
  host: {
    runtime: {
      hasNativeHost: true,
    },
    events: {
      onVaultFileChanged,
      offVaultFileChanged,
    },
  },
}))

describe('sync store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    onVaultFileChanged.mockClear()
    offVaultFileChanged.mockClear()
    removeEventListener.mockClear()
    filesStoreMock.$onAction.mockClear()
    filesStoreMock.currentFile = null
    filesStoreMock.getNodeById.mockReset()
    filesStoreMock.refreshFiles.mockClear()
    filesStoreMock.setCurrentFile.mockClear()
    filesStoreMock.updateFileContent.mockClear()
    filesStoreMock.createFile.mockClear()
    vaultStoreMock.state.vaultConfig = null
    vaultStoreMock.state.isUnlocked = false
    vaultStoreMock.deferRemoteFlush.mockClear()
    vaultStoreMock.readDocumentContent.mockClear()
    vaultStoreMock.loadManifest.mockClear()
    vaultStoreMock.syncNow.mockClear()
    vaultStoreMock.downloadAllFromS3.mockClear()
    vaultStoreMock.downloadVaultFileFromS3.mockClear()
    vaultStoreMock.wasRecentlyWrittenLocally.mockClear()
    devWorkspaceStoreMock.reloadFromDisk.mockClear()
    devWorkspaceStoreMock.init.mockClear()
    settingsStoreMock.s3Config.enabled = false
    settingsStoreMock.s3Config.syncEnabled = false
    vi.resetModules()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('loads persisted config from localStorage', async () => {
    localStorage.setItem('nokuo-sync-config', JSON.stringify({ enabled: false, autoSync: false }))
    const { useSyncStore } = await import('../sync')

    const store = useSyncStore()

    expect(store.config.enabled).toBe(false)
    expect(store.config.autoSync).toBe(false)
  })

  it('registers native listeners only once', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    store.init()
    store.init()

    expect(onVaultFileChanged).toHaveBeenCalledTimes(1)
    expect(filesStoreMock.$onAction).toHaveBeenCalledTimes(1)
  })

  it('disposes native listeners and timers', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()
    const unsubscribe = vi.fn()
    filesStoreMock.$onAction.mockReturnValueOnce(unsubscribe)

    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    store.init()
    store.dispose()

    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(offVaultFileChanged).toHaveBeenCalledTimes(1)
    expect(removeSpy).toHaveBeenCalledWith('focus', expect.any(Function))
    addSpy.mockRestore()
    removeSpy.mockRestore()
  })

  it('accepts Tauri eventType payloads from the vault watcher', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    store.init()
    const callback = onVaultFileChanged.mock.calls[0][0]

    await callback({}, { eventType: 'change', path: 'manifest.enc', timestamp: Date.now() })

    expect(vaultStoreMock.loadManifest).toHaveBeenCalledTimes(1)
    expect(filesStoreMock.refreshFiles).toHaveBeenCalledTimes(1)
  })

  it('ignores watcher events for recently written local paths', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    store.init()
    vaultStoreMock.wasRecentlyWrittenLocally.mockReturnValue(true)
    const callback = onVaultFileChanged.mock.calls[0][0]

    await callback({}, { eventType: 'change', path: 'manifest.enc', timestamp: Date.now() })

    expect(vaultStoreMock.loadManifest).not.toHaveBeenCalled()
    expect(filesStoreMock.refreshFiles).not.toHaveBeenCalled()
    expect(vaultStoreMock.syncNow).not.toHaveBeenCalled()
  })

  it('saves the current editor before cloud sync', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()
    const saver = vi.fn(async () => {})

    vaultStoreMock.state.vaultConfig = { vaultId: 'vault-1' }
    settingsStoreMock.s3Config.enabled = true
    settingsStoreMock.s3Config.syncEnabled = true
    store.registerCurrentEditorSaver(saver)

    await store.syncAfterSavingCurrentEditor('focus')

    expect(saver).toHaveBeenCalledTimes(1)
    expect(vaultStoreMock.syncNow).toHaveBeenCalledWith('focus')
    expect(filesStoreMock.refreshFiles).toHaveBeenCalledTimes(1)
  })

  it('defers focus cloud sync while the current editor is active', async () => {
    vi.useFakeTimers()
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()
    const saver = vi.fn(async () => {})

    filesStoreMock.currentFile = { id: 'doc-1', name: 'Doc.md', content: 'local' }
    vaultStoreMock.state.vaultConfig = { vaultId: 'vault-1' }
    vaultStoreMock.state.isUnlocked = true
    settingsStoreMock.s3Config.enabled = true
    settingsStoreMock.s3Config.syncEnabled = true
    store.registerCurrentEditorSaver(saver)

    store.markEditorActivity('doc-1')
    expect(store.isCurrentEditorRemoteSyncDeferred).toBe(true)
    await store.syncAfterSavingCurrentEditor('focus')

    expect(saver).not.toHaveBeenCalled()
    expect(vaultStoreMock.syncNow).not.toHaveBeenCalled()
    expect(vaultStoreMock.deferRemoteFlush).toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(15000)

    expect(saver).toHaveBeenCalledTimes(1)
    expect(vaultStoreMock.syncNow).toHaveBeenCalledWith('editor-idle')
    expect(store.isCurrentEditorRemoteSyncDeferred).toBe(false)
  })

  it('defers current document watcher conflicts while the editor is active', async () => {
    vi.useFakeTimers()
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    const node = { id: 'doc-1', name: 'Doc.md', content: 'local' }
    filesStoreMock.currentFile = node
    filesStoreMock.getNodeById.mockReturnValue(node)
    vaultStoreMock.state.vaultConfig = { vaultId: 'vault-1' }
    vaultStoreMock.state.isUnlocked = true
    settingsStoreMock.s3Config.enabled = true
    settingsStoreMock.s3Config.syncEnabled = true

    store.init()
    store.markEditorActivity('doc-1')
    const callback = onVaultFileChanged.mock.calls[0][0]

    await callback({}, { eventType: 'change', path: 'docs/d_doc-1.enc', timestamp: Date.now() })

    expect(vaultStoreMock.readDocumentContent).not.toHaveBeenCalled()
    expect(store.conflicts.has('doc-1')).toBe(false)

    await vi.advanceTimersByTimeAsync(15000)

    expect(vaultStoreMock.syncNow).toHaveBeenCalledWith('editor-idle')
  })

  it('starts unlock cloud sync in the background', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    vaultStoreMock.state.vaultConfig = { vaultId: 'vault-1' }
    vaultStoreMock.state.isUnlocked = true
    settingsStoreMock.s3Config.enabled = true
    settingsStoreMock.s3Config.syncEnabled = true
    vaultStoreMock.syncNow.mockImplementationOnce(() => new Promise(() => {}))

    const started = store.syncOnUnlock()
    await flushBackgroundTasks()

    expect(started).toBe(true)
    expect(vaultStoreMock.loadManifest).toHaveBeenCalledTimes(1)
    expect(filesStoreMock.refreshFiles).toHaveBeenCalledTimes(1)
    expect(vaultStoreMock.syncNow).toHaveBeenCalledWith('unlock')
  })

  it('refreshes local vault files on unlock without S3 cloud sync', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    vaultStoreMock.state.isUnlocked = true

    const started = store.syncOnUnlock()
    await flushBackgroundTasks()

    expect(started).toBe(false)
    expect(vaultStoreMock.loadManifest).toHaveBeenCalledTimes(1)
    expect(filesStoreMock.refreshFiles).toHaveBeenCalledTimes(1)
    expect(devWorkspaceStoreMock.reloadFromDisk).toHaveBeenCalledTimes(1)
    expect(vaultStoreMock.syncNow).not.toHaveBeenCalled()
  })

  it('refreshes local vault files before starting unlock cloud sync', async () => {
    const { useSyncStore } = await import('../sync')
    const store = useSyncStore()

    vaultStoreMock.state.vaultConfig = { vaultId: 'vault-1' }
    vaultStoreMock.state.isUnlocked = true
    settingsStoreMock.s3Config.enabled = true
    settingsStoreMock.s3Config.syncEnabled = true

    const started = store.syncOnUnlock()
    await flushBackgroundTasks()

    expect(started).toBe(true)
    expect(vaultStoreMock.loadManifest).toHaveBeenCalledTimes(1)
    expect(filesStoreMock.refreshFiles).toHaveBeenCalled()
    expect(devWorkspaceStoreMock.reloadFromDisk).toHaveBeenCalled()
    expect(vaultStoreMock.syncNow).toHaveBeenCalledWith('unlock')
    expect(devWorkspaceStoreMock.init.mock.invocationCallOrder[0]).toBeLessThan(
      vaultStoreMock.syncNow.mock.invocationCallOrder[0],
    )
    expect(vaultStoreMock.loadManifest.mock.invocationCallOrder[0]).toBeLessThan(vaultStoreMock.syncNow.mock.invocationCallOrder[0])
  })
})
