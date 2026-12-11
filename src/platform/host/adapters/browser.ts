import type { Host, OpenDialogResult, SaveDialogResult } from '../types'

const unsupported = (capability: string): never => {
  throw new Error(`${capability} is unavailable in browser mode`)
}

const hasPreviewNativeHost = () => {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  return params.has('previewNative') && params.get('previewNative') !== 'false'
}

const noopDialogResult: OpenDialogResult = { canceled: true, filePaths: [] }
const noopSaveDialogResult: SaveDialogResult = { canceled: true, filePath: undefined }

export const browserHost: Host = {
  runtime: {
    kind: 'browser',
    isDesktop: false,
    hasNativeHost: hasPreviewNativeHost(),
    platform: 'browser',
    versions: {},
  },
  debug: {
    async log() {},
  },
  window: {
    async setMenuBarVisible() {},
    async setCriticalOperationActive() {},
    async openUrl(url) {
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    async close() {},
    async minimize() {},
    async toggleMaximize() {},
    async setFullscreen() {},
    async isFullscreen() {
      return false
    },
    async isMaximized() {
      return false
    },
    async onResized() {
      return async () => {}
    },
    async startDragging() {},
  },
  commands: {
    async run() {},
  },
  storage: {
    async getValue() {
      return unsupported('storage.getValue')
    },
    async setValue() {
      return unsupported('storage.setValue')
    },
    async getBlobValue() {
      return unsupported('storage.getBlobValue')
    },
    async setBlobValue() {
      return unsupported('storage.setBlobValue')
    },
  },
  credentials: {
    async get() {
      return unsupported('credentials.get')
    },
    async set() {
      return unsupported('credentials.set')
    },
    async delete() {
      return unsupported('credentials.delete')
    },
  },
  content: {
    async saveFileContent() {
      return unsupported('content.saveFileContent')
    },
    async getFileContent() {
      return unsupported('content.getFileContent')
    },
    async deleteFileContent() {
      return unsupported('content.deleteFileContent')
    },
    async copyFileContent() {
      return unsupported('content.copyFileContent')
    },
  },
  dialog: {
    async showSaveDialog() {
      return noopSaveDialogResult
    },
    async showOpenDialog() {
      return noopDialogResult
    },
    async showOpenFolderDialog() {
      return noopDialogResult
    },
    async importMarkdownFiles() {
      return unsupported('dialog.importMarkdownFiles')
    },
    async selectVaultDirectory() {
      return null
    },
    async exportFile() {
      return unsupported('dialog.exportFile')
    },
    async exportBinaryFileBase64() {
      return unsupported('dialog.exportBinaryFileBase64')
    },
    async importJsonFile() {
      return null
    },
    async exportJsonFile() {
      return unsupported('dialog.exportJsonFile')
    },
    async scanCommonDirs() {
      return { scannedGroups: [], files: [], errors: [] }
    },
    async readCredentialFile() {
      return unsupported('dialog.readCredentialFile')
    },
    async readSshConfig() {
      return []
    },
  },
  vault: {
    async getRoot() {
      return null
    },
    async setRoot() {
      return unsupported('vault.setRoot')
    },
    async exists() {
      return unsupported('vault.exists')
    },
    async mkdir() {
      return unsupported('vault.mkdir')
    },
    async readText() {
      return unsupported('vault.readText')
    },
    async writeText() {
      return unsupported('vault.writeText')
    },
    async readBinaryBase64() {
      return unsupported('vault.readBinaryBase64')
    },
    async writeBinaryBase64() {
      return unsupported('vault.writeBinaryBase64')
    },
    async rename() {
      return unsupported('vault.rename')
    },
    async delete() {
      return unsupported('vault.delete')
    },
  },
  s3: {
    async testConnection() {
      return unsupported('s3.testConnection')
    },
    async discoverBuckets() {
      return unsupported('s3.discoverBuckets')
    },
    async upload() {
      return unsupported('s3.upload')
    },
    async deleteFile() {
      return unsupported('s3.deleteFile')
    },
    async listFiles() {
      return unsupported('s3.listFiles')
    },
    async downloadFile() {
      return unsupported('s3.downloadFile')
    },
  },
  events: {
    onLockVault() {},
    onSwitchVault() {},
    onVaultFileChanged() {},
    onCriticalOperationBlocked() {},
    offLockVault() {},
    offSwitchVault() {},
    offVaultFileChanged() {},
    offCriticalOperationBlocked() {},
  },
}
