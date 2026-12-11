import { browserHost } from './adapters/browser'
import { tauriHost } from './adapters/tauri'
import { detectHostKind } from './detect'
import type { Host } from './types'

const resolveHost = (): Host => {
  const kind = detectHostKind()

  if (kind === 'tauri') {
    return tauriHost
  }

  return browserHost
}

export const host: Host = {
  runtime: {
    get kind() {
      return resolveHost().runtime.kind
    },
    get isDesktop() {
      return resolveHost().runtime.isDesktop
    },
    get hasNativeHost() {
      return resolveHost().runtime.hasNativeHost
    },
    get platform() {
      return resolveHost().runtime.platform
    },
    get versions() {
      return resolveHost().runtime.versions
    },
  },
  debug: {
    log(message) {
      return resolveHost().debug.log(message)
    },
  },
  window: {
    setMenuBarVisible(visible) {
      return resolveHost().window.setMenuBarVisible(visible)
    },
    setCriticalOperationActive(active, reason) {
      return resolveHost().window.setCriticalOperationActive(active, reason)
    },
    openUrl(url) {
      return resolveHost().window.openUrl(url)
    },
    close() {
      return resolveHost().window.close()
    },
    minimize() {
      return resolveHost().window.minimize()
    },
    toggleMaximize() {
      return resolveHost().window.toggleMaximize()
    },
    setFullscreen(fullscreen) {
      return resolveHost().window.setFullscreen(fullscreen)
    },
    isFullscreen() {
      return resolveHost().window.isFullscreen()
    },
    isMaximized() {
      return resolveHost().window.isMaximized()
    },
    onResized(callback) {
      return resolveHost().window.onResized(callback)
    },
    startDragging() {
      return resolveHost().window.startDragging()
    },
  },
  commands: {
    run(command) {
      return resolveHost().commands.run(command)
    },
  },
  storage: {
    getValue(key) {
      return resolveHost().storage.getValue(key)
    },
    setValue(key, value) {
      return resolveHost().storage.setValue(key, value)
    },
    getBlobValue(key) {
      return resolveHost().storage.getBlobValue(key)
    },
    setBlobValue(key, value) {
      return resolveHost().storage.setBlobValue(key, value)
    },
  },
  credentials: {
    get(key) {
      return resolveHost().credentials.get(key)
    },
    set(key, value) {
      return resolveHost().credentials.set(key, value)
    },
    delete(key) {
      return resolveHost().credentials.delete(key)
    },
  },
  content: {
    saveFileContent(id, content) {
      return resolveHost().content.saveFileContent(id, content)
    },
    getFileContent(id) {
      return resolveHost().content.getFileContent(id)
    },
    deleteFileContent(id) {
      return resolveHost().content.deleteFileContent(id)
    },
    copyFileContent(sourceId, targetId) {
      return resolveHost().content.copyFileContent(sourceId, targetId)
    },
  },
  dialog: {
    showSaveDialog() {
      return resolveHost().dialog.showSaveDialog()
    },
    showOpenDialog() {
      return resolveHost().dialog.showOpenDialog()
    },
    showOpenFolderDialog() {
      return resolveHost().dialog.showOpenFolderDialog()
    },
    importMarkdownFiles(folderPath) {
      return resolveHost().dialog.importMarkdownFiles(folderPath)
    },
    selectVaultDirectory() {
      return resolveHost().dialog.selectVaultDirectory()
    },
    exportFile(content, defaultName) {
      return resolveHost().dialog.exportFile(content, defaultName)
    },
    exportBinaryFileBase64(contentBase64, defaultName) {
      return resolveHost().dialog.exportBinaryFileBase64(contentBase64, defaultName)
    },
    importJsonFile() {
      return resolveHost().dialog.importJsonFile()
    },
    exportJsonFile(content, defaultName) {
      return resolveHost().dialog.exportJsonFile(content, defaultName)
    },
    scanCommonDirs() {
      return resolveHost().dialog.scanCommonDirs()
    },
    readCredentialFile(path) {
      return resolveHost().dialog.readCredentialFile(path)
    },
    readSshConfig() {
      return resolveHost().dialog.readSshConfig()
    },
  },
  vault: {
    getRoot() {
      return resolveHost().vault.getRoot()
    },
    setRoot(vaultPath) {
      return resolveHost().vault.setRoot(vaultPath)
    },
    exists(relativePath) {
      return resolveHost().vault.exists(relativePath)
    },
    mkdir(relativePath) {
      return resolveHost().vault.mkdir(relativePath)
    },
    readText(relativePath) {
      return resolveHost().vault.readText(relativePath)
    },
    writeText(relativePath, content) {
      return resolveHost().vault.writeText(relativePath, content)
    },
    readBinaryBase64(relativePath) {
      return resolveHost().vault.readBinaryBase64(relativePath)
    },
    writeBinaryBase64(relativePath, base64) {
      return resolveHost().vault.writeBinaryBase64(relativePath, base64)
    },
    rename(fromRelativePath, toRelativePath) {
      return resolveHost().vault.rename(fromRelativePath, toRelativePath)
    },
    delete(relativePath) {
      return resolveHost().vault.delete(relativePath)
    },
  },
  s3: {
    testConnection(config) {
      return resolveHost().s3.testConnection(config)
    },
    discoverBuckets(config, provider) {
      return resolveHost().s3.discoverBuckets(config, provider)
    },
    upload(file, config) {
      return resolveHost().s3.upload(file, config)
    },
    deleteFile(key, config) {
      return resolveHost().s3.deleteFile(key, config)
    },
    listFiles(prefix, config) {
      return resolveHost().s3.listFiles(prefix, config)
    },
    downloadFile(key, config) {
      return resolveHost().s3.downloadFile(key, config)
    },
  },
  events: {
    onLockVault(callback) {
      resolveHost().events.onLockVault(callback)
    },
    onSwitchVault(callback) {
      resolveHost().events.onSwitchVault(callback)
    },
    onVaultFileChanged(callback) {
      resolveHost().events.onVaultFileChanged(callback)
    },
    onCriticalOperationBlocked(callback) {
      resolveHost().events.onCriticalOperationBlocked(callback)
    },
    offLockVault() {
      resolveHost().events.offLockVault()
    },
    offSwitchVault() {
      resolveHost().events.offSwitchVault()
    },
    offVaultFileChanged() {
      resolveHost().events.offVaultFileChanged()
    },
    offCriticalOperationBlocked() {
      resolveHost().events.offCriticalOperationBlocked()
    },
  },
}
