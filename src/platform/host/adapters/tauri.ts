import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { platform as getPlatform } from '@tauri-apps/plugin-os'
import type { Host, ImportedMarkdownFile, ScanCommonDirsResult, ReadCredentialFileResult, SshConfigEntry } from '../types'

const eventUnlisteners = new Map<string, UnlistenFn[]>()

const registerEventListener = <T>(eventName: string, callback: (event: any, payload: T) => void) => {
  void listen<T>(eventName, (event) => {
    callback(event, event.payload)
  }).then((unlisten) => {
    const list = eventUnlisteners.get(eventName) || []
    list.push(unlisten)
    eventUnlisteners.set(eventName, list)
  }).catch((error) => {
    console.warn(`[tauriHost] Failed to listen to event "${eventName}"`, error)
  })
}

type ImportedMarkdownFilePayload = ImportedMarkdownFile & {
  relative_path?: string
}

const normalizeImportedMarkdownFile = (file: ImportedMarkdownFilePayload): ImportedMarkdownFile => ({
  name: file.name,
  content: file.content,
  relativePath: file.relativePath ?? file.relative_path ?? file.name,
})

const clearEventListeners = (eventName: string) => {
  const list = eventUnlisteners.get(eventName) || []
  for (const unlisten of list) {
    void unlisten()
  }
  eventUnlisteners.delete(eventName)
}

const resolvePlatform = () => {
  try {
    if (typeof window !== 'undefined' && window.__TAURI_OS_PLUGIN_INTERNALS__?.platform) {
      return getPlatform()
    }
  } catch {
    // ignore and fall back to browser sniffing in useDesktopPlatform()
  }

  return 'tauri'
}

export const tauriHost: Host = {
  runtime: {
    kind: 'tauri',
    isDesktop: true,
    hasNativeHost: true,
    platform: resolvePlatform(),
    versions: {
      tauri: '2',
    },
  },
  debug: {
    log(message) {
      return invoke('debug_log', { message })
    },
  },
  window: {
    setMenuBarVisible(visible) {
      return invoke('set_menu_bar_visible', { visible })
    },
    setCriticalOperationActive(active, reason) {
      return invoke('set_critical_operation_active', { active, reason })
    },
    openUrl(url) {
      return invoke('open_url', { url })
    },
    close() {
      return getCurrentWindow().close()
    },
    minimize() {
      return getCurrentWindow().minimize()
    },
    toggleMaximize() {
      return getCurrentWindow().toggleMaximize()
    },
    setFullscreen(fullscreen) {
      return getCurrentWindow().setFullscreen(fullscreen)
    },
    isFullscreen() {
      return getCurrentWindow().isFullscreen()
    },
    isMaximized() {
      return getCurrentWindow().isMaximized()
    },
    onResized(callback) {
      return getCurrentWindow().onResized(() => callback())
    },
    startDragging() {
      return getCurrentWindow().startDragging()
    },
  },
  commands: {
    run(command) {
      return invoke('run_app_command', { command })
    },
  },
  storage: {
    getValue(key) {
      return invoke('store_get_value', { key })
    },
    setValue(key, value) {
      return invoke('store_set_value', { key, value })
    },
    getBlobValue(key) {
      return invoke('store_get_blob_value', { key })
    },
    setBlobValue(key, value) {
      return invoke('store_set_blob_value', { key, value })
    },
  },
  credentials: {
    get(key) {
      return invoke('credential_get', { key })
    },
    set(key, value) {
      return invoke('credential_set', { key, value })
    },
    delete(key) {
      return invoke('credential_delete', { key })
    },
  },
  content: {
    saveFileContent(id, content) {
      return invoke('save_file_content', { id, content })
    },
    getFileContent(id) {
      return invoke('get_file_content', { id })
    },
    deleteFileContent(id) {
      return invoke('delete_file_content', { id })
    },
    copyFileContent(sourceId, targetId) {
      return invoke('copy_file_content', { sourceId, targetId })
    },
  },
  dialog: {
    showSaveDialog() {
      return invoke('show_save_dialog')
    },
    showOpenDialog() {
      return invoke('show_open_dialog')
    },
    showOpenFolderDialog() {
      return invoke('show_open_folder_dialog')
    },
    async importMarkdownFiles(folderPath) {
      const files = await invoke<ImportedMarkdownFilePayload[]>('import_markdown_files', { folderPath })
      return files.map(normalizeImportedMarkdownFile)
    },
    selectVaultDirectory() {
      return invoke('select_vault_directory')
    },
    exportFile(content, defaultName) {
      return invoke('export_file', { content, defaultName })
    },
    exportBinaryFileBase64(contentBase64, defaultName) {
      return invoke('export_binary_file_base64', { contentBase64, defaultName })
    },
    importJsonFile() {
      return invoke('import_json_file')
    },
    exportJsonFile(content, defaultName) {
      return invoke('export_json_file', { content, defaultName })
    },
    scanCommonDirs() {
      return invoke<ScanCommonDirsResult>('scan_common_dirs')
    },
    readCredentialFile(path) {
      return invoke<ReadCredentialFileResult>('read_credential_file', { path })
    },
    readSshConfig() {
      return invoke<SshConfigEntry[]>('read_ssh_config')
    },
  },
  vault: {
    getRoot() {
      return invoke('vault_get_root')
    },
    setRoot(vaultPath) {
      return invoke('vault_set_root', { vaultPath })
    },
    exists(relativePath) {
      return invoke('vault_exists', { relativePath })
    },
    mkdir(relativePath) {
      return invoke('vault_mkdir', { relativePath })
    },
    readText(relativePath) {
      return invoke('vault_read_text', { relativePath })
    },
    writeText(relativePath, content) {
      return invoke('vault_write_text', { relativePath, content })
    },
    readBinaryBase64(relativePath) {
      return invoke('vault_read_binary_base64', { relativePath })
    },
    writeBinaryBase64(relativePath, base64) {
      return invoke('vault_write_binary_base64', { relativePath, base64 })
    },
    rename(fromRelativePath, toRelativePath) {
      return invoke('vault_rename', { fromRelativePath, toRelativePath })
    },
    delete(relativePath) {
      return invoke('vault_delete', { relativePath })
    },
  },
  s3: {
    testConnection(config) {
      return invoke('s3_test_connection', { config })
    },
    discoverBuckets(config, provider) {
      return invoke('s3_discover_buckets', { config, provider })
    },
    upload(file, config) {
      return invoke('s3_upload', { file, config })
    },
    deleteFile(key, config) {
      return invoke('s3_delete_file', { key, config })
    },
    listFiles(prefix, config) {
      return invoke('s3_list_files', { prefix, config })
    },
    downloadFile(key, config) {
      return invoke('s3_download_file', { key, config })
    },
  },
  events: {
    onLockVault(callback) {
      registerEventListener('lock-vault', () => callback())
    },
    onSwitchVault(callback) {
      registerEventListener('switch-vault', () => callback())
    },
    onVaultFileChanged(callback) {
      registerEventListener('vault-file-changed', callback)
    },
    onCriticalOperationBlocked(callback) {
      registerEventListener('critical-operation-blocked', callback)
    },
    offLockVault() {
      clearEventListeners('lock-vault')
    },
    offSwitchVault() {
      clearEventListeners('switch-vault')
    },
    offVaultFileChanged() {
      clearEventListeners('vault-file-changed')
    },
    offCriticalOperationBlocked() {
      clearEventListeners('critical-operation-blocked')
    },
  },
}
