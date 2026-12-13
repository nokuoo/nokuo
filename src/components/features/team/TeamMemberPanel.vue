<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.membersTitle')"
    width="min(680px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="team-members">
      <div v-if="canManage" class="team-members-rename">
        <Input v-model="teamNameDraft" :placeholder="t('team.teamNameLabel')" maxlength="80" />
        <AppButton variant="secondary" :disabled="busy || !teamNameDraft.trim() || teamNameDraft.trim() === teamsStore.selectedTeam?.name" @click="renameTeam">
          {{ t('team.renameTeam') }}
        </AppButton>
      </div>

      <div class="team-members-head">
        <strong>{{ t('team.membersTitle') }} ({{ filteredMembers.length }})</strong>
        <div class="team-members-head-actions">
          <AppButton v-if="canManage" variant="secondary" :disabled="busy" @click="inviteDialogOpen = true">
            <Plus :size="14" />{{ t('team.inviteMember') }}
          </AppButton>
        </div>
      </div>
      <div class="team-members-search">
        <Search :size="14" />
        <input v-model="query" type="text" :placeholder="t('team.searchMembers')" @keydown.stop />
      </div>

      <div v-if="canManage" class="team-members-section team-members-section-grid">
        <button type="button" class="team-members-section-head" @click="approvalDialogOpen = true">
          <span>{{ t('team.pendingRequests') }}</span>
          <span class="team-members-count">{{ teamsStore.pendingJoinRequestCount }}</span>
        </button>
        <button type="button" class="team-members-section-head" @click="inviteDialogOpen = true">
          <span>{{ t('team.pendingInvites') }}</span>
          <span class="team-members-count">{{ pendingInvitesCount }}</span>
        </button>
      </div>

      <div class="team-members-list">
        <div v-for="member in filteredMembers" :key="member.id" class="team-member-row">
          <span class="team-member-main">
            <strong>{{ member.displayName }}</strong>
            <small>{{ member.email }} · {{ t('team.joinedAt') }} {{ formatJoinedDate(member.joinedAt) }}</small>
          </span>
          <span class="team-member-key" :class="{ approved: member.keyApproved }">
            {{ member.keyApproved ? t('team.keyApproved') : t('team.keyPending') }}
          </span>
          <AppSelect
            v-if="canManageRole(member)"
            :model-value="member.role"
            :options="roleOptionsFor(member)"
            @update:model-value="(value: string | number | boolean) => changeRole(member.userId, String(value) as TeamRole)"
          />
          <span v-else class="team-member-role">{{ t(`settings.team.roles.${member.role}`) }}</span>
          <span class="team-member-actions">
            <button
              v-if="isOwner && member.role !== 'owner' && member.keyApproved && member.userId !== meId"
              type="button"
              :title="t('team.transferOwnership')"
              @click="transfer(member)"
            >
              <Crown :size="14" />
            </button>
            <button
              v-if="canRemove(member)"
              type="button"
              :title="t('team.removeMember')"
              @click="remove(member)"
            >
              <Trash2 :size="14" />
            </button>
          </span>
        </div>
      </div>

      <div v-if="canManage" class="team-members-audit">
        <strong>{{ t('team.auditTitle') }}</strong>
        <div v-if="auditLogs.length === 0" class="team-dialog-hint">{{ t('team.auditEmpty') }}</div>
        <div v-for="log in auditLogs" :key="log.id" class="team-members-audit-row">
          <span class="team-members-audit-action">{{ formatAuditSummary(log) }}</span>
          <span class="team-members-audit-meta">{{ log.actorEmail || '—' }} · {{ formatAuditTime(log.createdAt) }}</span>
        </div>
      </div>

      <div class="team-members-tools">
        <AppButton variant="secondary" :disabled="busy" @click="reauthorizeSelf">
          {{ t('team.reauthorizeSelf') }}
        </AppButton>
        <AppButton v-if="hasPendingTransferForMe" variant="secondary" :disabled="busy" @click="acceptTransfer">
          {{ t('team.acceptTransfer') }}
        </AppButton>
        <AppButton v-if="canManage" variant="secondary" :disabled="busy" @click="emit('open-rotation')">
          <RefreshCcw :size="14" />{{ t('team.rotateKeys') }}
        </AppButton>
        <AppButton v-if="isOwner" variant="secondary" :disabled="busy" @click="resetRecovery">
          <KeyRound :size="14" />{{ t('team.resetRecovery') }}
        </AppButton>
      </div>

      <div v-if="newRecoveryCode" class="team-members-recovery">
        <strong>{{ t('team.newRecoveryCodeTitle') }}</strong>
        <p class="team-dialog-hint">{{ t('team.newRecoveryCodeDesc') }}</p>
        <pre class="team-recovery-code">{{ newRecoveryCode }}</pre>
        <div class="team-members-recovery-actions">
          <AppButton variant="secondary" @click="copyRecoveryCode">
            <Copy :size="14" />{{ t('team.copyRecovery') }}
          </AppButton>
          <AppButton variant="secondary" @click="saveRecoveryCodeToFile">
            <Download :size="14" />{{ t('team.saveRecoveryFile') }}
          </AppButton>
          <AppButton variant="primary" @click="newRecoveryCode = ''">{{ t('common.confirm') }}</AppButton>
        </div>
      </div>

      <div class="team-members-danger">
        <span v-if="isOwner" class="team-dialog-hint">{{ t('team.ownerCannotLeave') }}</span>
        <AppButton variant="danger" :disabled="busy || isOwner" @click="leaveTeam">
          {{ t('team.leaveTeam') }}
        </AppButton>
      </div>
    </div>

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton variant="secondary" @click="emit('update:modelValue', false)">{{ t('common.cancel') }}</AppButton>
      </div>
    </template>

    <TeamInviteDialog v-model="inviteDialogOpen" />
    <TeamApprovalDialog v-model="approvalDialogOpen" />
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Crown, Download, KeyRound, Plus, RefreshCcw, Search, Trash2 } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import { Input } from '@/components/ui/input'
import { clipboardService } from '@/services/clipboard-service'
import { confirmDialogService } from '@/services/confirm-dialog-service'
import { notificationService } from '@/services/notification-service'
import { useAccountStore } from '@/stores/account'
import { teamWorkspaceService } from '@/services/team-workspace-service'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import type { TeamMemberSnapshot, TeamRole } from '@/services/team-service'
import TeamApprovalDialog from './TeamApprovalDialog.vue'
import TeamInviteDialog from './TeamInviteDialog.vue'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'open-rotation'): void
  (e: 'left-team'): void
}>()

const { t } = useI18n()
const accountStore = useAccountStore()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()

const query = ref('')
const teamNameDraft = ref('')
const busy = ref(false)
const errorMessage = ref('')
const inviteDialogOpen = ref(false)
const approvalDialogOpen = ref(false)
const newRecoveryCode = ref('')
interface TeamAuditEntry {
  id: string
  action: string
  target: string | null
  actorId: string | null
  actorEmail: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
}

const auditLogs = ref<TeamAuditEntry[]>([])

const meId = computed(() => accountStore.user?.id ?? '')
const isOwner = computed(() => teamsStore.selectedTeam?.role === 'owner')
const canManage = computed(() => teamsStore.canManageSelectedTeam)
const hasPendingTransferForMe = computed(() => !isOwner.value && teamsStore.selectedTeam?.pendingOwnerId === meId.value)
const pendingInvitesCount = computed(() => teamsStore.invites.filter((invite) => invite.status === 'pending').length)
const filteredMembers = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return teamsStore.members
  return teamsStore.members.filter((member) =>
    `${member.displayName} ${member.email}`.toLowerCase().includes(keyword))
})

async function refreshAuditLogs() {
  if (!canManage.value || !teamsStore.selectedTeamId) {
    auditLogs.value = []
    return
  }
  try {
    const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
    if (!token) return
    const result = await teamWorkspaceService.listAuditLogs(token, teamsStore.selectedTeamId)
    auditLogs.value = result.auditLogs
  } catch {
    auditLogs.value = []
  }
}

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  errorMessage.value = ''
  newRecoveryCode.value = ''
  teamNameDraft.value = teamsStore.selectedTeam?.name ?? ''
  void Promise.all([
    teamsStore.loadMembers(),
    teamsStore.loadJoinRequests(),
    teamsStore.loadInvites(),
    refreshAuditLogs(),
  ])
})

watch([approvalDialogOpen, inviteDialogOpen], ([approvalOpen, inviteOpen]) => {
  if (!approvalOpen && !inviteOpen && props.modelValue) {
    void refreshAuditLogs()
  }
})

const roleOptionsFor = (member: TeamMemberSnapshot): AppSelectOption[] => {
  const options: AppSelectOption[] = [
    { label: t('settings.team.roles.editor'), value: 'editor' },
    { label: t('settings.team.roles.viewer'), value: 'viewer' },
  ]
  if (isOwner.value && member.role !== 'owner') {
    options.push({ label: t('settings.team.roles.admin'), value: 'admin' })
  }
  return options
}

const canManageRole = (member: TeamMemberSnapshot) => {
  if (!canManage.value || member.userId === meId.value) return false
  if (member.role === 'owner') return false
  if (!isOwner.value && member.role === 'admin') return false
  return true
}

const canRemove = (member: TeamMemberSnapshot) => {
  if (member.userId === meId.value) return false
  if (!canManage.value) return false
  if (member.role === 'owner') return false
  if (!isOwner.value && member.role === 'admin') return false
  return true
}

const formatAuditTime = (value: string) => new Date(value).toLocaleString()
const formatJoinedDate = (value: string) => new Date(value).toLocaleDateString()

const resolveTargetName = (target: string | null): string => {
  if (!target) return ''
  const project = teamWorkspace.data.projects.find((entry) => entry.id === target)
  if (project) return project.name
  const item = teamWorkspace.findItem(target)
  if (item) return item.name
  const template = teamWorkspace.data.customTemplates.find((entry) => entry.id === target)
  if (template) return template.name
  const member = teamsStore.members.find((entry) => entry.userId === target)
  if (member) return member.displayName || member.email
  return ''
}

const formatAuditSummary = (log: TeamAuditEntry): string => {
  const key = `team.auditActions.${log.action}`
  const actionLabel = t(key) === key ? log.action : t(key)
  const targetName = resolveTargetName(log.target)
  if (log.action === 'team.workspace.batch' && typeof log.metadata?.count === 'number') {
    return `${actionLabel} (${log.metadata.count})`
  }
  return targetName ? `${actionLabel} · ${targetName}` : actionLabel
}

async function run(action: () => Promise<void>) {
  busy.value = true
  errorMessage.value = ''
  try {
    await action()
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    busy.value = false
  }
}

async function renameTeam() {
  await run(async () => {
    await teamsStore.renameSelectedTeam(teamNameDraft.value.trim())
    await refreshAuditLogs()
    notificationService.success(t('team.synced'))
  })
}

async function changeRole(userId: string, role: TeamRole) {
  await run(async () => {
    await teamsStore.updateMemberRole(userId, role)
    await refreshAuditLogs()
  })
}

async function remove(member: TeamMemberSnapshot) {
  const confirmed = await confirmDialogService.confirm({
    title: t('team.removeMember'),
    message: t('team.removeMemberConfirm'),
    tone: 'danger',
    confirmLabel: t('team.removeMember'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  await run(async () => {
    await teamsStore.removeMember(member.userId)
    await Promise.all([teamsStore.loadJoinRequests(), refreshAuditLogs()])
    notificationService.warning(t('team.memberRemovedCredentialsWarning'))
  })
}

async function transfer(member: TeamMemberSnapshot) {
  const confirmed = await confirmDialogService.confirm({
    title: t('team.transferOwnership'),
    message: t('team.transferConfirm'),
    confirmLabel: t('team.transferOwnership'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  await run(async () => {
    await teamsStore.initiateOwnershipTransfer(member.userId)
    await refreshAuditLogs()
  })
}

async function acceptTransfer() {
  await run(async () => {
    const acceptance = await teamWorkspace.buildOwnershipAcceptance(teamsStore.selectedTeamId ?? undefined)
    await teamsStore.acceptOwnershipTransfer({
      recoveryPublicKey: acceptance.recoveryPublicKey,
      signPublicKey: acceptance.signPublicKey,
      recoveryEnvelope: acceptance.recoveryEnvelope,
    })
    newRecoveryCode.value = acceptance.recoveryCode
    await teamWorkspace.openTeam(teamsStore.selectedTeamId as string)
  })
}

async function leaveTeam() {
  const confirmed = await confirmDialogService.confirm({
    title: t('team.leaveTeam'),
    message: isOwner.value ? t('team.ownerCannotLeave') : t('team.leaveConfirm'),
    tone: 'danger',
    confirmLabel: t('team.leaveTeam'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  await run(async () => {
    const result = await teamsStore.leaveSelectedTeam()
    emit('update:modelValue', false)
    emit('left-team')
    if (result.rotationRequired) {
      notificationService.warning(t('team.rotationRequiredNotice'))
    }
  })
}

async function reauthorizeSelf() {
  await run(async () => {
    await teamsStore.requestReauthorization()
    await teamsStore.loadMyJoinRequests()
    notificationService.info(t('team.applicationSubmitted'))
  })
}

async function resetRecovery() {
  await run(async () => {
    newRecoveryCode.value = await teamWorkspace.resetRecoveryCode()
  })
}

async function copyRecoveryCode() {
  try {
    await clipboardService.writeText(newRecoveryCode.value)
    notificationService.success(t('devWorkspace.configCard.notifications.copied', { label: t('team.recoveryCodeLabel') }))
  } catch {
    notificationService.error(t('devWorkspace.configCard.notifications.copyFailed'))
  }
}

function saveRecoveryCodeToFile() {
  const blob = new Blob([`${t('team.newRecoveryCodeTitle')}\n\n${newRecoveryCode.value}\n`], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nokuo-team-recovery-code.txt'
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.team-members { display: grid; gap: var(--app-space-3); }
.team-members-rename { display: flex; gap: var(--app-space-2); }
.team-members-head { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-2); }
.team-members-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  color: var(--app-text-muted);
}
.team-members-search input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; color: var(--app-text-primary); font: inherit; font-size: var(--app-font-sm); }
.team-members-section-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--app-space-2); }
.team-members-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 34px;
  padding: 0 var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
  color: var(--app-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: var(--app-font-sm);
  font-weight: 600;
}
.team-members-count { padding: 2px 8px; border-radius: var(--app-radius-pill); background: var(--workspace-accent-soft); color: var(--workspace-accent-ink); font-size: var(--app-font-xs); font-weight: 700; }
.team-members-list { display: grid; gap: var(--app-space-2); }
.team-member-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
}
.team-member-main { flex: 1; min-width: 0; display: grid; gap: 2px; }
.team-member-main strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.team-member-main small { color: var(--app-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.team-member-key { padding: 2px 8px; border-radius: var(--app-radius-pill); background: var(--app-surface-subtle); color: var(--app-text-muted); font-size: var(--app-font-xs); font-weight: 700; white-space: nowrap; }
.team-member-key.approved { background: var(--workspace-accent-soft); color: var(--workspace-accent-ink); }
.team-member-role { color: var(--app-text-secondary); font-size: var(--app-font-sm); }
.team-member-actions { display: inline-flex; gap: 2px; }
.team-member-actions button {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-muted);
  cursor: pointer;
}
.team-member-actions button:hover { background: var(--app-surface); color: var(--app-text-primary); }
.team-members-audit { display: grid; gap: var(--app-space-2); }
.team-members-audit-row { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-2); padding: var(--app-space-2) var(--app-space-3); border: 1px solid var(--app-border-soft); border-radius: var(--app-radius-md); background: var(--app-surface-muted); font-size: var(--app-font-sm); }
.team-members-audit-action { font-weight: 600; color: var(--app-text-secondary); }
.team-members-audit-meta { color: var(--app-text-muted); font-size: var(--app-font-xs); white-space: nowrap; }
.team-members-tools { display: flex; gap: var(--app-space-2); flex-wrap: wrap; }
.team-members-danger { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-2); padding-top: var(--app-space-2); border-top: 1px solid var(--app-border-soft); }
.team-members-recovery { display: grid; gap: var(--app-space-2); padding: var(--app-space-3); border: 1px solid var(--app-border-soft); border-radius: var(--app-radius-md); background: var(--app-surface-muted); }
.team-dialog-hint { margin: 0; color: var(--app-text-muted); font-size: var(--app-font-sm); line-height: 1.6; }
.team-recovery-code { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: var(--app-font-sm); line-height: 1.8; letter-spacing: 0.08em; word-break: break-all; user-select: all; }
.team-members-recovery-actions { display: flex; gap: var(--app-space-2); flex-wrap: wrap; }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; }
</style>
