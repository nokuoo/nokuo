import type { ConfigItem, Project } from '@/stores/devWorkspace'
import type { ConfigTemplateDefinition } from '@/components/features/dev-workspace/templates'

export type TeamRole = 'owner' | 'admin' | 'editor' | 'viewer'

/** 三空间：个人 / 项目沿用 DevWorkspaceStore，本类型仅在 UI 作用域切换中使用 */
export type WorkspaceUiScope = 'personal' | 'project' | 'team'

export interface TeamWorkspaceContext {
  scope: 'team'
  teamId: string
  vaultId: string
  teamVaultId: string
  projectId: string | null
  role: TeamRole
  keyVersion: number
}

export interface TeamWorkspaceData {
  projects: Project[]
  sharedItems: ConfigItem[]
  projectItems: Record<string, ConfigItem[]>
  customTemplates: ConfigTemplateDefinition[]
}

export type TeamRecordKind = 'project' | 'config' | 'template'

export interface TeamRecordEnvelope {
  ciphertext: string
  nonce: string
}

export interface TeamKeyEnvelopeInput {
  algorithm: string
  ciphertext: string
  nonce: string
}

export interface TeamKeyEnvelopeSnapshot extends TeamKeyEnvelopeInput {
  id: string
  teamVaultId: string
  userId: string
  keyVersion: number
  envelopeVersion: number
  salt: string | null
  updatedAt: string
}

export interface TeamWorkspaceState {
  teamId: string
  vaultId: string
  teamVaultId: string
  purpose: string
  role: TeamRole
  keyVersion: number
  status: string
  changeSequence: string
  membershipVersion: number
  keyApproved: boolean
  rotating: boolean
}

export interface TeamWorkspaceRecord {
  recordId: string
  kind: TeamRecordKind
  projectId: string | null
  ciphertext: string
  nonce: string
  keyVersion: number
  revision: number
  changeSequence: string
  createdById: string | null
  updatedById: string | null
  deleted: boolean
  createdAt: string
  updatedAt: string
}

export interface TeamRecordWriteResult {
  success: boolean
  recordId: string
  revision: number
  changeSequence: string
  keyVersion: number
  deleted?: boolean
}

export interface TeamJoinRequestSnapshot {
  id: string
  teamId: string
  teamName?: string
  userId: string
  email?: string
  displayName?: string
  inviteId: string | null
  type: string
  role: TeamRole
  publicKey: string
  keyFingerprint: string | null
  status: string
  createdAt: string
}

export interface TeamInvitePreview {
  id: string
  teamId: string
  teamName: string
  email: string | null
  role: TeamRole
  status: string
  expiresAt: string
  isPersonal: boolean
  invitedById?: string
  invitedByName?: string | null
}

export interface TeamStagedRotationEnvelope extends TeamKeyEnvelopeInput {
  userId: string
}

export interface TeamKeyRotationSnapshot {
  id: string
  teamVaultId: string
  fromKeyVersion: number
  toKeyVersion: number
  status: string
  reason: string | null
  processedRecords: number
  totalRecords: number
  stagedEnvelope?: TeamStagedRotationEnvelope | null
  migratedRecordIds?: string[]
  errorMessage?: string | null
  failedAt?: string | null
  createdAt: string
  completedAt: string | null
}

export interface TeamRecoveryEnvelopeSnapshot {
  teamVaultId: string
  keyVersion: number
  algorithm: string
  ciphertext: string
  nonce: string
  recoveryPublicKey: string
  signPublicKey: string | null
  updatedAt: string
}

export type TeamApiErrorCode =
  | 'UNAUTHORIZED'
  | 'TEAM_ACCESS_REVOKED'
  | 'TEAM_READ_ONLY'
  | 'KEY_APPROVAL_REQUIRED'
  | 'RECORD_NOT_FOUND'
  | 'REVISION_CONFLICT'
  | 'KEY_VERSION_CHANGED'
  | 'TEAM_ROTATING'
  | 'INVITE_EXPIRED'
  | 'INVITE_NOT_PENDING'
  | 'PAYLOAD_TOO_LARGE'
  | 'TEAM_SHARING_DISABLED'

export class TeamApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: TeamApiErrorCode | string,
  ) {
    super(message)
    this.name = 'TeamApiError'
  }
}

export const isTeamApiError = (error: unknown, code: TeamApiErrorCode): error is TeamApiError =>
  error instanceof TeamApiError && error.code === code
