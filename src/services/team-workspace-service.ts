import { accountService } from '@/services/account-service'
import { TeamApiError, type TeamInvitePreview, type TeamJoinRequestSnapshot, type TeamKeyEnvelopeInput, type TeamKeyEnvelopeSnapshot, type TeamKeyRotationSnapshot, type TeamRecoveryEnvelopeSnapshot, type TeamRecordKind, type TeamRecordWriteResult, type TeamWorkspaceRecord, type TeamWorkspaceState } from '@/types/team-workspace'
import type { TeamInviteSnapshot, TeamMemberSnapshot, TeamRole, TeamSnapshot } from '@/services/team-service'

interface ApiErrorShape {
  success?: boolean
  code?: string
  message?: string
}

const httpRequest = async <T>(path: string, init: RequestInit = {}, accessToken?: string | null): Promise<T> => {
  const method = (init.method || 'GET').toUpperCase()
  let response: Response
  try {
    response = await fetch(`${accountService.resolveBaseUrl()}${path}`, {
      ...init,
      body: init.body ?? (method === 'POST' || method === 'PUT' || method === 'PATCH' ? '{}' : undefined),
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    })
  } catch (error) {
    throw new TeamApiError(error instanceof Error ? error.message : 'Network error', 0, 'NETWORK_ERROR')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok || (data && typeof data === 'object' && 'success' in data && data.success === false)) {
    const shape = data as ApiErrorShape
    throw new TeamApiError(shape.message || `Request failed with status ${response.status}`, response.status, shape.code || 'REQUEST_FAILED')
  }
  return data as T
}

const enc = encodeURIComponent

export interface SharedTeamCreatePayload {
  id?: string
  name: string
  vaultId: string
  ownerPublicKey: string
  ownerKeyFingerprint: string
  ownerEnvelope: TeamKeyEnvelopeInput
  recoveryPublicKey: string
  signPublicKey?: string | null
  recoveryEnvelope: TeamKeyEnvelopeInput
}

export interface RecordWritePayload {
  operationId: string
  kind: TeamRecordKind
  projectId?: string | null
  expectedRevision: number
  keyVersion: number
  nonce: string
  ciphertext: string
}

export type BatchRecordPayload =
  | ({ op: 'upsert' } & RecordWritePayload & { recordId: string })
  | { op: 'delete'; recordId: string; operationId?: string; expectedRevision: number; keyVersion: number }

export interface RecordsPage {
  records: TeamWorkspaceRecord[]
  nextCursor: string | null
  headSequence: string
  keyVersion: number
}

export const teamWorkspaceService = {
  createSharedTeam(accessToken: string, payload: SharedTeamCreatePayload) {
    return httpRequest<{ success: boolean; team: TeamSnapshot; vaultId: string; teamVaultId: string; keyVersion: number }>('/api/teams/shared', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  renameTeam(accessToken: string, teamId: string, name: string) {
    return httpRequest<{ success: boolean; team: TeamSnapshot }>(`/api/teams/${enc(teamId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }, accessToken)
  },
  leaveTeam(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; left: boolean; rotationRequired: boolean }>(`/api/teams/${enc(teamId)}/leave`, { method: 'POST' }, accessToken)
  },
  initiateTransfer(accessToken: string, teamId: string, targetUserId: string) {
    return httpRequest<{ success: boolean; transfer: { id: string; teamId: string; fromOwnerId: string; toOwnerId: string; status: string } }>(`/api/teams/${enc(teamId)}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }, accessToken)
  },
  acceptTransfer(accessToken: string, teamId: string, payload: { recoveryPublicKey: string; signPublicKey?: string | null; recoveryEnvelope: TeamKeyEnvelopeInput }) {
    return httpRequest<{ success: boolean; transferred: boolean; teamId: string; ownerId: string }>(`/api/teams/${enc(teamId)}/transfer/accept`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  listInvites(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; invites: TeamInviteSnapshot[] }>(`/api/teams/${enc(teamId)}/invites`, {}, accessToken)
  },
  revokeInvite(accessToken: string, teamId: string, inviteId: string) {
    return httpRequest<{ success: boolean }>(`/api/teams/${enc(teamId)}/invites/${enc(inviteId)}`, { method: 'DELETE' }, accessToken)
  },
  previewInvite(accessToken: string | null, token: string) {
    return httpRequest<{ success: boolean; invite: TeamInvitePreview }>('/api/team-invites/preview', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }, accessToken)
  },
  applyToTeam(accessToken: string, payload: { token: string; publicKey: string; keyFingerprint?: string | null }) {
    return httpRequest<{ success: boolean; request: TeamJoinRequestSnapshot }>('/api/team-invites/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  listMyJoinRequests(accessToken: string) {
    return httpRequest<{ success: boolean; requests: TeamJoinRequestSnapshot[] }>('/api/team-join-requests/mine', {}, accessToken)
  },
  cancelJoinRequest(accessToken: string, requestId: string) {
    return httpRequest<{ success: boolean }>(`/api/team-join-requests/${enc(requestId)}`, { method: 'DELETE' }, accessToken)
  },
  listJoinRequests(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; requests: TeamJoinRequestSnapshot[] }>(`/api/teams/${enc(teamId)}/requests`, {}, accessToken)
  },
  approveJoinRequest(accessToken: string, teamId: string, requestId: string, envelope: TeamKeyEnvelopeInput) {
    return httpRequest<{ success: boolean; member: TeamMemberSnapshot }>(`/api/teams/${enc(teamId)}/requests/${enc(requestId)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ envelope }),
    }, accessToken)
  },
  rejectJoinRequest(accessToken: string, teamId: string, requestId: string) {
    return httpRequest<{ success: boolean }>(`/api/teams/${enc(teamId)}/requests/${enc(requestId)}/reject`, { method: 'POST' }, accessToken)
  },
  listAuditLogs(accessToken: string, teamId: string, limit = 30) {
    return httpRequest<{ success: boolean; auditLogs: Array<{ id: string; action: string; target: string | null; actorId: string | null; actorEmail: string | null; metadata: Record<string, unknown> | null; createdAt: string }> }>(`/api/teams/${enc(teamId)}/audit-logs?limit=${limit}`, {}, accessToken)
  },
  requestReauthorization(accessToken: string, teamId: string, payload: { publicKey: string; keyFingerprint?: string | null }) {
    return httpRequest<{ success: boolean; request: TeamJoinRequestSnapshot }>(`/api/teams/${enc(teamId)}/reauthorize`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },

  getState(accessToken: string, teamId: string, signal?: AbortSignal) {
    return httpRequest<{ success: boolean; state: TeamWorkspaceState }>(`/api/teams/${enc(teamId)}/workspace/state`, { signal }, accessToken)
  },
  listRecords(accessToken: string, teamId: string, options: { cursor?: string; since?: string; until?: string; kind?: TeamRecordKind; projectId?: string; limit?: number; signal?: AbortSignal } = {}) {
    const params = new URLSearchParams()
    if (options.cursor) params.set('cursor', options.cursor)
    if (options.since !== undefined) params.set('since', options.since)
    if (options.until !== undefined) params.set('until', options.until)
    if (options.kind) params.set('kind', options.kind)
    if (options.projectId) params.set('projectId', options.projectId)
    if (options.limit) params.set('limit', String(options.limit))
    const query = params.toString()
    return httpRequest<{ success: boolean } & RecordsPage>(`/api/teams/${enc(teamId)}/workspace/records${query ? `?${query}` : ''}`, { signal: options.signal }, accessToken)
  },
  getChanges(accessToken: string, teamId: string, since: string, cursor?: string, signal?: AbortSignal, until?: string) {
    const params = new URLSearchParams({ since })
    if (cursor) params.set('cursor', cursor)
    if (until !== undefined) params.set('until', until)
    return httpRequest<{ success: boolean } & RecordsPage>(`/api/teams/${enc(teamId)}/workspace/changes?${params.toString()}`, { signal }, accessToken)
  },
  getRecord(accessToken: string, teamId: string, recordId: string) {
    return httpRequest<{ success: boolean; record: TeamWorkspaceRecord }>(`/api/teams/${enc(teamId)}/workspace/records/${enc(recordId)}`, {}, accessToken)
  },
  putRecord(accessToken: string, teamId: string, recordId: string, payload: RecordWritePayload) {
    return httpRequest<{ success: boolean } & TeamRecordWriteResult>(`/api/teams/${enc(teamId)}/workspace/records/${enc(recordId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  deleteRecord(accessToken: string, teamId: string, recordId: string, payload: { operationId: string; expectedRevision: number; keyVersion: number }) {
    return httpRequest<{ success: boolean } & TeamRecordWriteResult>(`/api/teams/${enc(teamId)}/workspace/records/${enc(recordId)}`, {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  batchWrite(accessToken: string, teamId: string, payload: { operationId: string; records: BatchRecordPayload[] }) {
    return httpRequest<{ success: boolean; results: TeamRecordWriteResult[] }>(`/api/teams/${enc(teamId)}/workspace/batch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  getKeyEnvelope(accessToken: string, teamId: string, signal?: AbortSignal) {
    return httpRequest<{ success: boolean; envelope: TeamKeyEnvelopeSnapshot }>(`/api/teams/${enc(teamId)}/workspace/key-envelope`, { signal }, accessToken)
  },

  getRotation(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; rotation: TeamKeyRotationSnapshot | null }>(`/api/teams/${enc(teamId)}/keys/rotation`, {}, accessToken)
  },
  startRotation(accessToken: string, teamId: string, payload?: string | { reason?: string; stagedEnvelope?: TeamKeyEnvelopeInput; restart?: boolean }) {
    const body = typeof payload === 'string' ? { reason: payload } : (payload ?? {})
    return httpRequest<{ success: boolean; rotation: TeamKeyRotationSnapshot }>(`/api/teams/${enc(teamId)}/keys/rotation/start`, {
      method: 'POST',
      body: JSON.stringify(body),
    }, accessToken)
  },
  submitRotationBatch(accessToken: string, teamId: string, payload: { toKeyVersion: number; records: Array<{ recordId: string; kind: string; projectId?: string | null; expectedRevision: number; nonce: string; ciphertext: string }> }) {
    return httpRequest<{ success: boolean; processedRecords: number; totalRecords: number; toKeyVersion: number }>(`/api/teams/${enc(teamId)}/keys/rotation/batch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  completeRotation(accessToken: string, teamId: string, payload: { envelopes: Array<{ userId: string } & TeamKeyEnvelopeInput>; recoveryEnvelope: TeamKeyEnvelopeInput; recoveryPublicKey?: string; signPublicKey?: string | null }) {
    return httpRequest<{ success: boolean; completed: boolean; keyVersion: number; rotationId: string }>(`/api/teams/${enc(teamId)}/keys/rotation/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  getRecoveryEnvelope(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; recoveryEnvelope: TeamRecoveryEnvelopeSnapshot }>(`/api/teams/${enc(teamId)}/keys/recovery-envelope`, {}, accessToken)
  },
  putRecoveryEnvelope(accessToken: string, teamId: string, payload: { recoveryPublicKey?: string; signPublicKey?: string | null; envelope: TeamKeyEnvelopeInput }) {
    return httpRequest<{ success: boolean; recoveryEnvelope: TeamRecoveryEnvelopeSnapshot }>(`/api/teams/${enc(teamId)}/keys/recovery-envelope`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }, accessToken)
  },
  createRecoveryChallenge(accessToken: string, teamId: string) {
    return httpRequest<{ success: boolean; challengeId: string; nonce: string; expiresAt: string }>(`/api/teams/${enc(teamId)}/keys/recovery/challenge`, { method: 'POST' }, accessToken)
  },
  confirmRecovery(accessToken: string, teamId: string, payload: { challengeId: string; nonce: string; signature: string }) {
    return httpRequest<{ success: boolean; verified: boolean; keyVersion: number; recoveryEnvelope: TeamRecoveryEnvelopeSnapshot }>(`/api/teams/${enc(teamId)}/keys/recovery/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },
}

export type { TeamRole }
