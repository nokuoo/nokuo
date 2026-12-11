export class UnsupportedVaultKdfError extends Error {
  constructor() {
    super('Vault key-derivation parameters are invalid or unsupported')
    this.name = 'UnsupportedVaultKdfError'
  }
}

export interface VaultConfigV1 {
  version: 1
  vaultId: string
  sharing?: {
    mode: 'personal' | 'team'
    teamId?: string
    teamVaultId?: string
    storagePrefix?: string
    role?: 'owner' | 'admin' | 'editor' | 'viewer'
    keyVersion?: number
  }
  kdf: {
    alg: 'argon2id'
    salt: string
    params: {
      memory: number
      iterations: number
      parallelism: number
    }
  }
  crypto: {
    alg: 'XChaCha20-Poly1305'
  }
  keys?: {
    masterKeyEnc: string
    masterKeyNonce: string
    masterKeyByRecoveryEnc: string
    masterKeyByRecoveryNonce: string
    recoverySalt: string
  }
  createdAt: number
}

export interface ManifestDocEntryV1 {
  file: string
  updatedAt: number
  revision: number
  lastSyncedRevision?: number
  deleted?: boolean
  deletedAt?: number
  docKeyEnc: string
}

export interface ManifestAssetEntry {
  file: string
  [key: string]: unknown
}

/** Minimal shape of a manifest file-tree node — used where the full
 *  tree structure is opaque but `.id` / `.name` are accessed. */
export interface ManifestNodeShape {
  id: string
  name?: string
  type?: string
  parentId?: string
  children?: ManifestNodeShape[]
  [key: string]: unknown
}

export interface ManifestV1 {
  version: 1
  nodes: ManifestNodeShape[]
  expandedFolders: string[]
  docs: Record<string, ManifestDocEntryV1>
  assets: Record<string, ManifestAssetEntry>
}

export interface ManifestDocEntryV2 extends ManifestDocEntryV1 {
  revisionId: string
  parentRevisionId?: string
  contentHash: string
  lastWriterDeviceId: string
}

export interface ManifestV2 extends Omit<ManifestV1, 'docs'> {
  schemaVersion: 2
  deviceId: string
  docs: Record<string, ManifestDocEntryV2>
}

export type VaultManifest = ManifestV2

export interface VaultState {
  vaultRoot: string | null
  vaultConfig: VaultConfigV1 | null
  isUnlocked: boolean
  masterKey: Uint8Array | null
  manifest: VaultManifest | null
  currentDocId: string | null
  autoLockDuration: number
  lastVerifiedTime: number
}

export type RemoteSyncState = 'idle' | 'pending' | 'syncing' | 'error'

export interface RemoteSyncStatusEntry {
  state: RemoteSyncState
  lastError?: string
  lastQueuedAt?: number
  lastSyncedAt?: number
  lastQueuedRevision?: number
  lastSyncedRevision?: number
}

export type LocalSyncOutboxKind =
  | 'upload'
  | 'delete'
  | 'sync-manifest'
  | 'sync-doc-meta'
  | 'sync-doc-index'
export type LocalSyncFlushMode = 'immediate' | 'debounced'

export interface LocalSyncOutboxInput {
  kind: LocalSyncOutboxKind
  relativePath: string
  base64Data?: string
  docId?: string
  revision?: number
  revisionId?: string
  content?: string
  contentHash?: string
  baseRevisionId?: string
  baseContent?: string
  baseContentHash?: string
  flush?: LocalSyncFlushMode
}

export interface RemoteSyncConflictEntry {
  docId: string
  relativePath: string
  localRevision: number | string
  remoteRevision: number | string
  localContent?: string
  remoteContent?: string
  detectedAt: number
  reason: string
}

export interface LocalSyncDocState {
  baseRevisionId?: string
  baseContentHash?: string
  baseContent?: string
  localContentHash?: string
  dirty: boolean
}

export interface LocalSyncFileState {
  baseContentHash?: string
  localContentHash?: string
  dirty: boolean
  lastSyncedAt?: number
}

export interface LocalSyncOutboxItem {
  id: string
  kind: LocalSyncOutboxKind
  relativePath: string
  docId?: string
  revision?: number
  revisionId?: string
  contentHash?: string
  content?: string
  baseRevisionId?: string
  baseContent?: string
  baseContentHash?: string
  base64Data?: string
  queuedAt: number
}

export interface LocalSyncState {
  version: 1
  vaultId: string
  deviceId: string
  lastPulledAt: number
  lastPushedAt: number
  docs: Record<string, LocalSyncDocState>
  files: Record<string, LocalSyncFileState>
  outbox: LocalSyncOutboxItem[]
  // 上次与远端达成一致的节点树，作为节点三方合并的基线；旧状态无此字段（走旧合并行为）。
  lastSyncedNodes?: ManifestNodeShape[]
}
