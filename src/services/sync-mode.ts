import { browserStorage } from '@/services/browser-storage'
import type { VaultConfigV1 } from '@/services/vault-types'

export type VaultSyncMode = 'local' | 'account' | 's3'

const SYNC_MODES_STORAGE_KEY = 'nokuo-sync-modes'

const SYNC_MODES: readonly VaultSyncMode[] = ['local', 'account', 's3']

const isVaultSyncMode = (value: unknown): value is VaultSyncMode =>
  typeof value === 'string' && (SYNC_MODES as readonly string[]).includes(value)

export const isAccountBoundSharing = (
  sharing?: VaultConfigV1['sharing'] | null,
): boolean => sharing?.mode === 'team' && Boolean(sharing.teamId)

export function loadSyncModeMap(): Record<string, VaultSyncMode> {
  const saved = browserStorage.getJson<Record<string, unknown>>(SYNC_MODES_STORAGE_KEY)
  if (!saved || typeof saved !== 'object') return {}
  const map: Record<string, VaultSyncMode> = {}
  for (const [vaultId, mode] of Object.entries(saved)) {
    if (isVaultSyncMode(mode)) map[vaultId] = mode
  }
  return map
}

export function saveSyncMode(vaultId: string, mode: VaultSyncMode): void {
  if (!vaultId) return
  const map = loadSyncModeMap()
  map[vaultId] = mode
  browserStorage.setJson(SYNC_MODES_STORAGE_KEY, map)
}

/**
 * 派生当前库的同步模式：绑定恒优先，其次设备级映射，最后旧 S3 标志。
 * account 永不由映射或标志单独派生——绑定共有信息只存在于 vaultConfig.sharing。
 */
export function deriveSyncMode(input: {
  vaultId: string | null
  sharing?: VaultConfigV1['sharing'] | null
  s3: { enabled: boolean; syncEnabled: boolean }
  modeMap: Record<string, VaultSyncMode>
}): VaultSyncMode {
  if (isAccountBoundSharing(input.sharing)) return 'account'
  if (!input.vaultId) return 'local'
  const mapped = input.modeMap[input.vaultId]
  if (mapped === 'local' || mapped === 's3') return mapped
  if (mapped === 'account') return 'local'
  return input.s3.enabled && input.s3.syncEnabled ? 's3' : 'local'
}
