import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { teamCryptoService } from '../team-crypto-service'
import { TeamApiError } from '@/types/team-workspace'

const mocks = vi.hoisted(() => ({
  getState: vi.fn(),
  getKeyEnvelope: vi.fn(),
  listRecords: vi.fn(),
  getChanges: vi.fn(),
  putRecord: vi.fn(),
  getFreshAccessToken: vi.fn(),
}))

vi.mock('@/services/team-workspace-service', () => ({
  teamWorkspaceService: {
    getState: mocks.getState,
    getKeyEnvelope: mocks.getKeyEnvelope,
    listRecords: mocks.listRecords,
    getChanges: mocks.getChanges,
    putRecord: mocks.putRecord,
  },
}))

vi.mock('@/stores/account', () => ({
  useAccountStore: () => ({
    isAuthenticated: true,
    user: { id: 'account-1', email: 'a@example.com', displayName: 'A' },
    session: { accessToken: 'token-1' },
    getFreshAccessToken: mocks.getFreshAccessToken,
  }),
}))

const vaultState = {
  isUnlocked: true,
  masterKey: new Uint8Array(32).fill(7),
}

vi.mock('@/stores/vault', () => ({
  useVaultStore: () => ({ state: vaultState }),
}))

vi.mock('@/stores/devWorkspace', () => ({
  useDevWorkspaceStore: () => ({ customTemplates: [] }),
}))

import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'

describe('useTeamWorkspaceStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vaultState.isUnlocked = true
    vaultState.masterKey = new Uint8Array(32).fill(7)
    mocks.getFreshAccessToken.mockResolvedValue('token-1')
  })

  it('does not skip missed concurrent sequences when local write advances cursor past +1, and classifies refresh errors accurately', async () => {
    const teamKey = await teamCryptoService.generateTeamMasterKey()
    const memberPair = await teamCryptoService.createMemberKeyPair(vaultState.masterKey, 'account-1', 'team-1')
    const envelope = await teamCryptoService.sealTeamKey(teamKey, memberPair.publicKey)
    memberPair.privateKey.fill(0)

    mocks.getState.mockResolvedValue({
      success: true,
      state: {
        teamId: 'team-1',
        vaultId: 'shared-1',
        teamVaultId: 'tv-1',
        purpose: 'shared-workspace',
        role: 'owner',
        keyVersion: 1,
        status: 'active',
        changeSequence: '10',
        membershipVersion: 1,
        keyApproved: true,
        rotating: false,
      },
    })
    mocks.getKeyEnvelope.mockResolvedValue({ success: true, envelope })
    mocks.listRecords.mockResolvedValue({ success: true, records: [], nextCursor: null, headSequence: '10', keyVersion: 1 })

    const store = useTeamWorkspaceStore()
    store.isTeamScopeActive = true
    await store.openTeam('team-1')
    expect(store.cursor).toBe('10')

    // 若远端已有他人写入了 seq 11，本机写入得到 seq 12 时，游标必须停在 10 而非跳到 12
    mocks.putRecord.mockResolvedValue({ success: true, recordId: 'r-1', revision: 1, changeSequence: '12', keyVersion: 1 })
    await store.createConfig({
      name: 'Redis',
      type: 'database',
      templateId: 'database',
      categoryId: 'infrastructure',
      environment: 'production',
      status: 'active',
      tags: [],
      fields: { host: '10.0.0.2' },
    })
    expect(store.cursor).toBe('10')

    // 紧接着本机写入如果紧邻 cursor+1（假设为 11），则可安全推进
    mocks.putRecord.mockResolvedValue({ success: true, recordId: 'r-2', revision: 1, changeSequence: '11', keyVersion: 1 })
    await store.createConfig({
      name: 'MySQL',
      type: 'database',
      templateId: 'database',
      categoryId: 'infrastructure',
      environment: 'production',
      status: 'active',
      tags: [],
      fields: { host: '10.0.0.3' },
    })
    expect(store.cursor).toBe('11')

    // 网络错误 → offline；服务端 500 错误 → error；权限撤销 → revoked
    mocks.getState.mockRejectedValueOnce(new TeamApiError('offline', 0, 'NETWORK_ERROR'))
    await store.refreshChanges()
    expect(store.status).toBe('offline')

    mocks.getState.mockRejectedValueOnce(new TeamApiError('internal', 500, 'INTERNAL_ERROR'))
    await store.refreshChanges()
    expect(store.status).toBe('error')

    mocks.getState.mockRejectedValueOnce(new TeamApiError('revoked', 403, 'TEAM_ACCESS_REVOKED'))
    await store.refreshChanges()
    expect(store.status).toBe('revoked')
    expect(store.context).toBeNull()

    teamKey.fill(0)
  })
})
