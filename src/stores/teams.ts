import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useAccountStore } from '@/stores/account'
import { createLogger } from '@/services/logger-service'
import {
  teamService,
  type TeamInviteSnapshot,
  type TeamMemberSnapshot,
  type TeamRole,
  type TeamSnapshot,
  type TeamVaultSnapshot,
} from '@/services/team-service'

const logger = createLogger('TeamsStore')

export const useTeamsStore = defineStore('teams', () => {
  const teams = ref<TeamSnapshot[]>([])
  const members = ref<TeamMemberSnapshot[]>([])
  const vaults = ref<TeamVaultSnapshot[]>([])
  const latestInvite = ref<TeamInviteSnapshot | null>(null)
  const selectedTeamId = ref<string | null>(null)
  const loading = ref(false)
  const error = ref('')

  const accountStore = useAccountStore()
  const selectedTeam = computed(() => teams.value.find(team => team.id === selectedTeamId.value) || null)
  const canManageSelectedTeam = computed(() => selectedTeam.value?.role === 'owner' || selectedTeam.value?.role === 'admin')
  const canWriteSelectedVault = computed(() => selectedTeam.value?.role === 'owner' || selectedTeam.value?.role === 'admin' || selectedTeam.value?.role === 'editor')

  const requireToken = () => {
    const token = accountStore.session.accessToken
    if (!token) throw new Error('Please login first')
    return token
  }

  const selectTeam = async (teamId: string | null) => {
    selectedTeamId.value = teamId
    members.value = []
    vaults.value = []
    latestInvite.value = null
    if (teamId) {
      await Promise.all([loadMembers(teamId), loadVaults(teamId)])
    }
  }

  const loadTeams = async () => {
    if (!accountStore.isAuthenticated) {
      teams.value = []
      selectedTeamId.value = null
      return
    }

    loading.value = true
    error.value = ''
    try {
      const result = await teamService.listTeams(requireToken())
      teams.value = result.teams
      if (!selectedTeamId.value && teams.value.length > 0) {
        selectedTeamId.value = teams.value[0].id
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
    const result = await teamService.createTeam(requireToken(), { name })
    teams.value = [result.team, ...teams.value.filter(team => team.id !== result.team.id)]
    await selectTeam(result.team.id)
    return result.team
  }

  async function loadMembers(teamId = selectedTeamId.value) {
    if (!teamId) return
    const result = await teamService.listMembers(requireToken(), teamId)
    members.value = result.members
  }

  async function loadVaults(teamId = selectedTeamId.value) {
    if (!teamId) return
    const result = await teamService.listVaults(requireToken(), teamId)
    vaults.value = result.vaults
  }

  const createInvite = async (payload: { email?: string; role: TeamRole; expiresInDays?: number }) => {
    if (!selectedTeamId.value) throw new Error('Please select a team first')
    const result = await teamService.createInvite(requireToken(), selectedTeamId.value, payload)
    latestInvite.value = result.invite
    return result.invite
  }

  const updateMemberRole = async (userId: string, role: TeamRole) => {
    if (!selectedTeamId.value) throw new Error('Please select a team first')
    const result = await teamService.updateMemberRole(requireToken(), selectedTeamId.value, userId, role)
    members.value = members.value.map(member => member.userId === userId ? result.member : member)
    return result.member
  }

  const removeMember = async (userId: string) => {
    if (!selectedTeamId.value) throw new Error('Please select a team first')
    await teamService.removeMember(requireToken(), selectedTeamId.value, userId)
    members.value = members.value.filter(member => member.userId !== userId)
  }

  const createVault = async (payload: { vaultId: string; name: string }) => {
    if (!selectedTeamId.value) throw new Error('Please select a team first')
    const result = await teamService.createVault(requireToken(), selectedTeamId.value, payload)
    vaults.value = [result.vault, ...vaults.value.filter(vault => vault.id !== result.vault.id)]
    return result.vault
  }

  return {
    teams,
    members,
    vaults,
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
    loadMembers,
    loadVaults,
    createInvite,
    updateMemberRole,
    removeMember,
    createVault,
  }
})
