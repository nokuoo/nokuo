import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useAccountStore } from '@/stores/account'
import { useVaultStore } from '@/stores/vault'
import { createLogger } from '@/services/logger-service'
import { t } from '@/i18n'
import { teamCryptoService } from '@/services/team-crypto-service'
import { generateRecoveryMaterial } from '@/services/team-recovery-service'
import {
  teamService,
  type TeamInviteSnapshot,
  type TeamMemberSnapshot,
  type TeamRole,
  type TeamSnapshot,
  type TeamVaultSnapshot,
} from '@/services/team-service'
import { teamWorkspaceService } from '@/services/team-workspace-service'
import type { TeamJoinRequestSnapshot } from '@/types/team-workspace'

const logger = createLogger('TeamsStore')

export const useTeamsStore = defineStore('teams', () => {
  const teams = ref<TeamSnapshot[]>([])
  const members = ref<TeamMemberSnapshot[]>([])
  const vaults = ref<TeamVaultSnapshot[]>([])
  const invites = ref<TeamInviteSnapshot[]>([])
  const joinRequests = ref<TeamJoinRequestSnapshot[]>([])
  const myJoinRequests = ref<TeamJoinRequestSnapshot[]>([])
  const latestInvite = ref<TeamInviteSnapshot | null>(null)
  const selectedTeamId = ref<string | null>(null)
  const loading = ref(false)
  const error = ref('')

  const accountStore = useAccountStore()
  const vaultStore = useVaultStore()
  const selectedTeam = computed(() => teams.value.find(team => team.id === selectedTeamId.value) || null)
  /** 真实协作团队（不含内部个人同步团队） */
  const sharedTeams = computed(() => teams.value.filter(team => !team.isPersonal))
  const pendingJoinRequestCount = computed(() => joinRequests.value.length)
  const myPendingRequest = computed(() => myJoinRequests.value.find(request => request.status === 'pending') || null)
  const canManageSelectedTeam = computed(() => selectedTeam.value?.role === 'owner' || selectedTeam.value?.role === 'admin')
  const canWriteSelectedVault = computed(() => selectedTeam.value?.role === 'owner' || selectedTeam.value?.role === 'admin' || selectedTeam.value?.role === 'editor')

  const getFreshToken = async () => {
    const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
    if (!token) throw new Error(t('team.loginRequired'))
    return token
  }

  function clearAll() {
    teams.value = []
    members.value = []
    vaults.value = []
    invites.value = []
    joinRequests.value = []
    myJoinRequests.value = []
    latestInvite.value = null
    selectedTeamId.value = null
    error.value = ''
  }

  watch(() => accountStore.isAuthenticated, (authenticated) => {
    if (!authenticated) clearAll()
  })
  watch(() => vaultStore.state.isUnlocked, (unlocked) => {
    if (!unlocked) {
      members.value = []
      invites.value = []
      joinRequests.value = []
      latestInvite.value = null
    }
  })

  const selectTeam = async (teamId: string | null) => {
    selectedTeamId.value = teamId
    members.value = []
    vaults.value = []
    invites.value = []
    joinRequests.value = []
    latestInvite.value = null
    if (teamId) {
      await Promise.all([loadMembers(teamId), loadVaults(teamId)])
    }
  }

  const loadTeams = async () => {
    if (!accountStore.isAuthenticated) {
      clearAll()
      return
    }

    loading.value = true
    error.value = ''
    try {
      const token = await getFreshToken()
      const result = await teamService.listTeams(token)
      teams.value = result.teams
      const shared = result.teams.filter(team => !team.isPersonal)
      if (selectedTeamId.value && !shared.some(team => team.id === selectedTeamId.value)) {
        selectedTeamId.value = null
      }
      if (!selectedTeamId.value && shared.length > 0) {
        selectedTeamId.value = shared[0].id
      }
      if (selectedTeamId.value) {
        await Promise.all([loadMembers(selectedTeamId.value), loadVaults(selectedTeamId.value)])
      }
    } catch (e: any) {
      error.value = e?.message || 'Failed to load teams'
      logger.warn('Failed to load teams', e)
    } finally {
      loading.value = false
    }
  }

  const createTeam = async (name: string) => {
    const result = await teamService.createTeam(await getFreshToken(), { name })
    teams.value = [result.team, ...teams.value.filter(team => team.id !== result.team.id)]
    await selectTeam(result.team.id)
    return result.team
  }

  async function loadMembers(teamId = selectedTeamId.value) {
    if (!teamId) return
    const result = await teamService.listMembers(await getFreshToken(), teamId)
    // 快速切换团队时丢弃过期响应，避免成员列表串队
    if (teamId !== selectedTeamId.value) return
    members.value = result.members
  }

  async function loadVaults(teamId = selectedTeamId.value) {
    if (!teamId) return
    const result = await teamService.listVaults(await getFreshToken(), teamId)
    if (teamId !== selectedTeamId.value) return
    vaults.value = result.vaults
  }

  const createInvite = async (payload: { email?: string; role: TeamRole; expiresInDays?: number }) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const result = await teamService.createInvite(await getFreshToken(), selectedTeamId.value, payload)
    latestInvite.value = result.invite
    return result.invite
  }

  const updateMemberRole = async (userId: string, role: TeamRole) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const result = await teamService.updateMemberRole(await getFreshToken(), selectedTeamId.value, userId, role)
    members.value = members.value.map(member => member.userId === userId ? result.member : member)
    return result.member
  }

  const removeMember = async (userId: string) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    await teamService.removeMember(await getFreshToken(), selectedTeamId.value, userId)
    members.value = members.value.filter(member => member.userId !== userId)
  }

  const createVault = async (payload: { vaultId: string; name: string }) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const result = await teamService.createVault(await getFreshToken(), selectedTeamId.value, payload)
    vaults.value = [result.vault, ...vaults.value.filter(vault => vault.id !== result.vault.id)]
    return result.vault
  }

  /** 创建共享团队（规格 §4.1）：生成团队密钥/所有者信封/恢复码后单事务提交 */
  const createSharedTeam = async (name: string) => {
    const accountId = accountStore.user?.id
    if (!accountId) throw new Error(t('team.loginRequired'))
    if (!vaultStore.state.isUnlocked || !vaultStore.state.masterKey) throw new Error(t('settings.security.locked'))
    const masterKey = vaultStore.state.masterKey

    // 客户端预生成团队 ID，成员公钥派生上下文与之一致，多设备可重现
    const teamId = crypto.randomUUID()
    const keyPair = await teamCryptoService.createMemberKeyPair(masterKey, accountId, teamId)
    const teamMasterKey = await teamCryptoService.generateTeamMasterKey()
    let recoverySeed: Uint8Array | null = null
    try {
      const ownerEnvelope = await teamCryptoService.sealTeamKey(teamMasterKey, keyPair.publicKey)
      const recovery = await generateRecoveryMaterial(teamMasterKey)
      recoverySeed = recovery.seed

      const result = await teamWorkspaceService.createSharedTeam(await getFreshToken(), {
        id: teamId,
        name,
        vaultId: `shared-${crypto.randomUUID()}`,
        ownerPublicKey: keyPair.publicKey,
        ownerKeyFingerprint: keyPair.keyFingerprint,
        ownerEnvelope,
        recoveryPublicKey: recovery.boxPublicKey,
        signPublicKey: recovery.signPublicKey,
        recoveryEnvelope: recovery.envelope,
      })
      await loadTeams()
      await selectTeam(result.team.id)
      return { ...result, recoveryCode: recovery.code }
    } finally {
      keyPair.privateKey.fill(0)
      teamMasterKey.fill(0)
      recoverySeed?.fill(0)
    }
  }

  const loadInvites = async (teamId = selectedTeamId.value) => {
    if (!teamId) return
    const result = await teamWorkspaceService.listInvites(await getFreshToken(), teamId)
    if (teamId !== selectedTeamId.value) return
    invites.value = result.invites
  }

  const revokeInvite = async (inviteId: string) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    await teamWorkspaceService.revokeInvite(await getFreshToken(), selectedTeamId.value, inviteId)
    await loadInvites(selectedTeamId.value)
  }

  const loadJoinRequests = async (teamId = selectedTeamId.value) => {
    if (!teamId) return
    const result = await teamWorkspaceService.listJoinRequests(await getFreshToken(), teamId)
    if (teamId !== selectedTeamId.value) return
    joinRequests.value = result.requests
  }

  const loadMyJoinRequests = async () => {
    if (!accountStore.isAuthenticated) {
      myJoinRequests.value = []
      return
    }
    const result = await teamWorkspaceService.listMyJoinRequests(await getFreshToken())
    myJoinRequests.value = result.requests
  }

  const approveJoinRequest = async (request: TeamJoinRequestSnapshot) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const { useTeamWorkspaceStore } = await import('@/stores/teamWorkspace')
    const teamWorkspace = useTeamWorkspaceStore()
    if (teamWorkspace.context?.teamId !== selectedTeamId.value) {
      throw new Error(t('team.openTeamWorkspaceFirst'))
    }
    const envelope = await teamWorkspace.sealForMember(request.publicKey)
    const result = await teamWorkspaceService.approveJoinRequest(await getFreshToken(), selectedTeamId.value, request.id, envelope)
    joinRequests.value = joinRequests.value.filter((item) => item.id !== request.id)
    members.value = [...members.value.filter((member) => member.userId !== result.member.userId), result.member]
    return result.member
  }

  const rejectJoinRequest = async (requestId: string) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    await teamWorkspaceService.rejectJoinRequest(await getFreshToken(), selectedTeamId.value, requestId)
    joinRequests.value = joinRequests.value.filter((item) => item.id !== requestId)
  }

  const cancelMyJoinRequest = async (requestId: string) => {
    await teamWorkspaceService.cancelJoinRequest(await getFreshToken(), requestId)
    myJoinRequests.value = myJoinRequests.value.filter((item) => item.id !== requestId)
  }

  const renameSelectedTeam = async (name: string) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const result = await teamWorkspaceService.renameTeam(await getFreshToken(), selectedTeamId.value, name)
    teams.value = teams.value.map((team) => team.id === result.team.id ? result.team : team)
    return result.team
  }

  const leaveSelectedTeam = async () => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const result = await teamWorkspaceService.leaveTeam(await getFreshToken(), selectedTeamId.value)
    const leftTeamId = selectedTeamId.value
    teams.value = teams.value.filter((team) => team.id !== leftTeamId)
    selectedTeamId.value = sharedTeams.value[0]?.id ?? null
    return result
  }

  const initiateOwnershipTransfer = async (targetUserId: string) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    return teamWorkspaceService.initiateTransfer(await getFreshToken(), selectedTeamId.value, targetUserId)
  }

  const acceptOwnershipTransfer = async (payload: { recoveryPublicKey: string; signPublicKey?: string | null; recoveryEnvelope: { algorithm: string; ciphertext: string; nonce: string } }) => {
    if (!selectedTeamId.value) throw new Error(t('team.selectTeamFirst'))
    const result = await teamWorkspaceService.acceptTransfer(await getFreshToken(), selectedTeamId.value, payload)
    await loadTeams()
    return result
  }

  const requestReauthorization = async (teamId = selectedTeamId.value) => {
    if (!teamId) throw new Error(t('team.selectTeamFirst'))
    const accountId = accountStore.user?.id
    if (!accountId) throw new Error(t('team.loginRequired'))
    if (!vaultStore.state.isUnlocked || !vaultStore.state.masterKey) throw new Error(t('settings.security.locked'))
    const keyPair = await teamCryptoService.createMemberKeyPair(vaultStore.state.masterKey, accountId, teamId)
    try {
      return await teamWorkspaceService.requestReauthorization(await getFreshToken(), teamId, {
        publicKey: keyPair.publicKey,
        keyFingerprint: keyPair.keyFingerprint,
      })
    } finally {
      keyPair.privateKey.fill(0)
    }
  }

  return {
    teams,
    sharedTeams,
    members,
    vaults,
    invites,
    joinRequests,
    myJoinRequests,
    pendingJoinRequestCount,
    myPendingRequest,
    latestInvite,
    selectedTeamId,
    selectedTeam,
    canManageSelectedTeam,
    canWriteSelectedVault,
    loading,
    error,
    loadTeams,
    selectTeam,
    createTeam,
    createSharedTeam,
    loadMembers,
    loadVaults,
    createInvite,
    loadInvites,
    revokeInvite,
    loadJoinRequests,
    loadMyJoinRequests,
    approveJoinRequest,
    rejectJoinRequest,
    cancelMyJoinRequest,
    renameSelectedTeam,
    leaveSelectedTeam,
    initiateOwnershipTransfer,
    acceptOwnershipTransfer,
    requestReauthorization,
    updateMemberRole,
    removeMember,
    createVault,
  }
})
