export type HostKind = 'browser' | 'tauri'

export interface SaveDialogResult {
  canceled: boolean
  filePath?: string
}

export interface OpenDialogResult {
  canceled: boolean
  filePaths: string[]
}

export interface ImportedMarkdownFile {
  name: string
  content: string
  relativePath: string
}

export interface FoundCredentialFile {
  path: string
  name: string
  group: string
  hintType: string
  sizeBytes: number
}

export interface ScanCommonDirsResult {
  scannedGroups: string[]
  files: FoundCredentialFile[]
  errors: string[]
}

export interface ReadCredentialFileResult {
  name: string
  content: string
}

/** ~/.ssh/config 里的一个主机块（不含任何密钥内容） */
export interface SshConfigEntry {
  alias: string
  hostName: string
  user?: string
  port?: number
  /** IdentityFile 展开后的绝对路径 */
  identityFile?: string
}

export interface VaultFileChangedEvent {
  type: string
  path: string
  timestamp: number
}

export interface CriticalOperationBlockedEvent {
  action: string
  reason?: string
}

export interface S3UploadPayload {
  name: string
  type: string
  path?: string
  key?: string
  buffer?: ArrayBuffer
}

export interface S3DiagnosticResult {
  success: boolean
  message: string
  detail?: string
  hint?: string
  suspectFields?: string[]
  errorCode?: string
}

export interface S3ListFilesResult extends S3DiagnosticResult {
  files: any[]
}

export interface S3DiscoveredBucket {
  name: string
  region?: string
  endpoint?: string
}

export interface S3BucketDiscoveryResult extends S3DiagnosticResult {
  buckets: S3DiscoveredBucket[]
}

export interface S3DownloadFileResult {
  success: boolean
  base64: string
  message?: string
}

export interface HostRuntimeInfo {
  kind: HostKind
  isDesktop: boolean
  hasNativeHost: boolean
  platform: string
  versions: Record<string, string>
}

export type WindowResizeUnlisten = () => void | Promise<void>

export interface Host {
  runtime: HostRuntimeInfo
  debug?: {
    log(message: string): Promise<void>
  }
  window: {
    setMenuBarVisible(visible: boolean): Promise<void>
    setCriticalOperationActive(active: boolean, reason?: string): Promise<void>
    openUrl(url: string): Promise<void>
    close(): Promise<void>
    minimize(): Promise<void>
    toggleMaximize(): Promise<void>
    setFullscreen(fullscreen: boolean): Promise<void>
    isFullscreen(): Promise<boolean>
    isMaximized(): Promise<boolean>
    onResized(callback: () => void | Promise<void>): Promise<WindowResizeUnlisten>
    startDragging(): Promise<void>
  }
  commands: {
    run(command: string): Promise<void>
  }
  storage: {
    getValue(key: string): Promise<any>
    setValue(key: string, value: any): Promise<void>
    /** 独立文件存储，用于体积可能持续增长的状态（不要放进 nokuo-state.json）。 */
    getBlobValue(key: string): Promise<any>
    setBlobValue(key: string, value: any): Promise<void>
  }
  /** 操作系统钥匙串（桌面端）；浏览器端不支持，调用方应捕获错误并降级。 */
  credentials: {
    get(key: string): Promise<string | null>
    set(key: string, value: string): Promise<void>
    delete(key: string): Promise<void>
  }
  content: {
    saveFileContent(id: string, content: string): Promise<void>
    getFileContent(id: string): Promise<string | undefined>
    deleteFileContent(id: string): Promise<void>
    copyFileContent(sourceId: string, targetId: string): Promise<void>
  }
  dialog: {
    showSaveDialog(): Promise<SaveDialogResult>
    showOpenDialog(): Promise<OpenDialogResult>
    showOpenFolderDialog(): Promise<OpenDialogResult>
    importMarkdownFiles(folderPath: string): Promise<ImportedMarkdownFile[]>
    selectVaultDirectory(): Promise<string | null>
    exportFile(content: string, defaultName: string): Promise<void>
    exportBinaryFileBase64(contentBase64: string, defaultName: string): Promise<void>
    importJsonFile(): Promise<string | null>
    exportJsonFile(content: string, defaultName: string): Promise<void>
    scanCommonDirs(): Promise<ScanCommonDirsResult>
    readCredentialFile(path: string): Promise<ReadCredentialFileResult>
    readSshConfig(): Promise<SshConfigEntry[]>
  }
  vault: {
    getRoot(): Promise<string | null>
    setRoot(vaultPath: string | null): Promise<void>
    exists(relativePath: string): Promise<boolean>
    mkdir(relativePath: string): Promise<void>
    readText(relativePath: string): Promise<string>
    writeText(relativePath: string, content: string): Promise<void>
    readBinaryBase64(relativePath: string): Promise<string>
    writeBinaryBase64(relativePath: string, base64: string): Promise<void>
    rename(fromRelativePath: string, toRelativePath: string): Promise<void>
    delete(relativePath: string): Promise<void>
  }
  s3: {
    testConnection(config: any): Promise<S3DiagnosticResult>
    discoverBuckets(config: any, provider?: string): Promise<S3BucketDiscoveryResult>
    upload(file: S3UploadPayload, config: any): Promise<any>
    deleteFile(key: string, config: any): Promise<S3DiagnosticResult>
    listFiles(prefix: string, config: any): Promise<S3ListFilesResult>
    downloadFile(key: string, config: any): Promise<S3DownloadFileResult>
  }
  events: {
    onLockVault(callback: () => void): void
    onSwitchVault(callback: () => void): void
    onVaultFileChanged(callback: (event: any, data: VaultFileChangedEvent) => void): void
    onCriticalOperationBlocked(callback: (event: any, data: CriticalOperationBlockedEvent) => void): void
    offLockVault(): void
    offSwitchVault(): void
    offVaultFileChanged(): void
    offCriticalOperationBlocked(): void
  }
}
