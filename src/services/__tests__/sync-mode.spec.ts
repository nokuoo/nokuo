import { beforeEach, describe, expect, it } from 'vitest'
import {
  deriveSyncMode,
  isAccountBoundSharing,
  loadSyncModeMap,
  saveSyncMode,
  type VaultSyncMode,
} from '@/services/sync-mode'
import { browserStorage } from '@/services/browser-storage'

const boundSharing = { mode: 'team' as const, teamId: 'team-1', role: 'owner' as const }
const s3On = { enabled: true, syncEnabled: true }
const s3Off = { enabled: false, syncEnabled: false }

const derive = (over: Partial<Parameters<typeof deriveSyncMode>[0]> = {}): VaultSyncMode =>
  deriveSyncMode({ vaultId: 'vault-1', sharing: undefined, s3: s3Off, modeMap: {}, ...over })

describe('deriveSyncMode', () => {
  it('bound sharing always derives account, whatever the map and flags say', () => {
    expect(derive({ sharing: boundSharing, modeMap: { 'vault-1': 'local' }, s3: s3On })).toBe('account')
    expect(derive({ sharing: boundSharing, modeMap: { 'vault-1': 's3' }, s3: s3Off })).toBe('account')
    expect(derive({ sharing: boundSharing })).toBe('account')
  })

  it('explicit local/s3 map entries win over legacy flags when unbound', () => {
    expect(derive({ modeMap: { 'vault-1': 'local' }, s3: s3On })).toBe('local')
    expect(derive({ modeMap: { 'vault-1': 's3' }, s3: s3Off })).toBe('s3')
  })

  it('stale account map entry without binding falls back to local, never account', () => {
    expect(derive({ modeMap: { 'vault-1': 'account' }, s3: s3On })).toBe('local')
    expect(derive({ modeMap: { 'vault-1': 'account' }, s3: s3Off })).toBe('local')
  })

  it('without a map entry, legacy s3 flags keep existing users on s3', () => {
    expect(derive({ s3: s3On })).toBe('s3')
  })

  it('without a map entry, partially configured s3 stays local (no silent upload channel)', () => {
    expect(derive({ s3: { enabled: true, syncEnabled: false } })).toBe('local')
    expect(derive({ s3: { enabled: false, syncEnabled: true } })).toBe('local')
    expect(derive({ s3: s3Off })).toBe('local')
  })

  it('no vault loaded derives local unless bound', () => {
    expect(derive({ vaultId: null, s3: s3On })).toBe('local')
    expect(derive({ vaultId: null, sharing: boundSharing })).toBe('account')
  })

  it('personal sharing shape is not treated as bound', () => {
    expect(isAccountBoundSharing({ mode: 'personal' })).toBe(false)
    expect(isAccountBoundSharing(undefined)).toBe(false)
    expect(isAccountBoundSharing(null)).toBe(false)
    expect(isAccountBoundSharing({ mode: 'team' })).toBe(false)
    expect(isAccountBoundSharing(boundSharing)).toBe(true)
  })
})

describe('sync mode map persistence', () => {
  beforeEach(() => {
    browserStorage.remove('nokuo-sync-modes')
  })

  it('round-trips modes per vault', () => {
    expect(loadSyncModeMap()).toEqual({})
    saveSyncMode('vault-1', 's3')
    saveSyncMode('vault-2', 'local')
    expect(loadSyncModeMap()).toEqual({ 'vault-1': 's3', 'vault-2': 'local' })
    saveSyncMode('vault-1', 'local')
    expect(loadSyncModeMap()).toEqual({ 'vault-1': 'local', 'vault-2': 'local' })
  })

  it('drops invalid stored values', () => {
    browserStorage.setJson('nokuo-sync-modes', { 'vault-1': 'carrier-pigeon', 'vault-2': 's3' })
    expect(loadSyncModeMap()).toEqual({ 'vault-2': 's3' })
  })
})
