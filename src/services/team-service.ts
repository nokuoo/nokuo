import { accountService } from '@/services/account-service'

export type TeamRole = 'owner' | 'admin' | 'editor' | 'viewer'

export interface TeamSnapshot {
  id: string
  name: string
  slug: string
  planId: string
  role: TeamRole
  isPersonal: boolean
  pendingOwnerId?: string | null
  createdAt: string
}

export interface TeamMemberSnapshot {
  id: string
  teamId: string
  userId: string
  email: string
  displayName: string
  role: TeamRole
  joinedAt: string
  publicKey?: string | null
  keyFingerprint?: string | null
  keyApprovedAt?: string | null
  keyApproved: boolean
}

export interface TeamInviteSnapshot {
  id: string
  teamId: string
  teamName: string
  email: string | null
  role: TeamRole
  status: string
  expiresAt: string
  token?: string
}

export interface TeamVaultSnapshot {
  id: string
  teamId: string
  vaultId: string
  name: string
  storagePrefix: string
  purpose: string
  keyVersion: number
  status: string
  changeSequence: string
  membershipVersion: number
  createdAt: string
}

export interface MemberKeyEnvelopeSnapshot {
  id: string
  teamVaultId: string
  userId: string
  keyVersion: number
  envelopeVersion: number
  algorithm: string
  ciphertext: string
  nonce: string
  salt: string | null
  updatedAt: string
}

interface ApiErrorShape {
  success?: boolean
  message?: string
}

const httpRequest = async <T>(path: string, init: RequestInit = {}, accessToken?: string | null): Promise<T> => {
  const method = (init.method || 'GET').toUpperCase()
  const response = await fetch(`${accountService.resolveBaseUrl()}${path}`, {
    ...init,
    // Fastify rejects an empty body with a JSON content-type; bodyless writes send '{}'.
    body: init.body ?? (method === 'POST' || method === 'PUT' || method === 'PATCH' ? '{}' : undefined),
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || (data && typeof data === 'object' && 'success' in data && data.success === false)) {
    throw new Error((data as ApiErrorShape).message || `Request failed with status ${response.status}`)
  }
  return data as T
}

export const teamService = {
  listTeams(accessToken: string) {
    return httpRequest<{ success: boolean; teams: TeamSnapshot[] }>('/api/teams', {}, accessToken)
  },
  ensurePersonalTeam(accessToken: string) {
    return httpRequest<{ success: boolean; team: TeamSnapshot }>('/api/teams/personal/ensure', {
      method: 'POST',
    }, accessToken)
  },
  createTeam(accessToken: string, payload: { name: string }) {
    return httpRequest<{ success: boolean; team: TeamSnapshot }>('/api/teams', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  listMembers(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; members: TeamMemberSnapshot[] }>(`/api/teams/${encodeURIComponent(teamId)}/members`, {}, accessToken)
  },
  createInvite(accessToken: string, teamId: string, payload: { email?: string; role: TeamRole; expiresInDays?: number }) {
    return httpRequest<{ success: boolean; invite: TeamInviteSnapshot }>(`/api/teams/${encodeURIComponent(teamId)}/invites`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  updateMemberRole(accessToken: string, teamId: string, userId: string, role: TeamRole) {
    return httpRequest<{ success: boolean; member: TeamMemberSnapshot }>(`/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }, accessToken)
  },
  removeMember(accessToken: string, teamId: string, userId: string) {
    return httpRequest<{ success: boolean }>(`/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }, accessToken)
  },
  listVaults(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; vaults: TeamVaultSnapshot[] }>(`/api/teams/${encodeURIComponent(teamId)}/vaults`, {}, accessToken)
  },
  createVault(accessToken: string, teamId: string, payload: { vaultId: string; name: string }) {
    return httpRequest<{ success: boolean; vault: TeamVaultSnapshot }>(`/api/teams/${encodeURIComponent(teamId)}/vaults`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  getMyKeyEnvelope(accessToken: string, teamId: string, vaultId: string) {
    return httpRequest<{ success: boolean; envelope: MemberKeyEnvelopeSnapshot }>(`/api/teams/${encodeURIComponent(teamId)}/vaults/${encodeURIComponent(vaultId)}/key-envelope`, {}, accessToken)
  },
}
