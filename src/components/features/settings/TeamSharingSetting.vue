<template>
  <div class="team-sharing">
    <div class="settings-card team-hero">
      <div>
        <h3>{{ $t('settings.team.title') }}</h3>
        <p>{{ $t('settings.team.desc') }}</p>
      </div>
      <AppButton variant="secondary" :disabled="teamsStore.loading || !accountStore.isAuthenticated" @click="teamsStore.loadTeams">
        <RefreshCw :class="{ spin: teamsStore.loading }" :size="15" />
        {{ $t('settings.team.refresh') }}
      </AppButton>
    </div>

    <div v-if="!accountStore.isAuthenticated" class="settings-card empty-card">
      <strong>{{ $t('settings.team.loginRequired') }}</strong>
      <span>{{ $t('settings.team.loginRequiredDesc') }}</span>
    </div>

    <template v-else>
      <TeamCreateDialog v-model="createDialogOpen" @created="handleTeamCreated" />
      <TeamJoinDialog v-model="joinDialogOpen" />

      <div class="settings-card team-create">
        <div class="section-head compact">
          <h3>{{ $t('settings.team.createTeam') }}</h3>
          <p>{{ $t('settings.team.createTeamDesc') }}</p>
        </div>
        <div class="inline-form">
          <AppButton variant="secondary" :disabled="submitting" @click="joinDialogOpen = true">
            {{ $t('team.joinTeam') }}
          </AppButton>
          <AppButton variant="primary" :disabled="submitting" @click="createDialogOpen = true">
            {{ $t('settings.team.create') }}
          </AppButton>
        </div>
      </div>

      <div class="settings-card team-grid">
        <aside class="team-list">
          <button
            v-for="team in teamsStore.sharedTeams"
            :key="team.id"
            type="button"
            class="team-list-item"
            :class="{ active: team.id === teamsStore.selectedTeamId }"
            @click="teamsStore.selectTeam(team.id)"
          >
            <strong>{{ team.name }}</strong>
            <span>{{ $t(`settings.team.roles.${team.role}`) }}</span>
          </button>
          <div v-if="teamsStore.sharedTeams.length === 0" class="empty-inline">
            {{ $t('settings.team.noTeams') }}
          </div>
        </aside>

        <section class="team-detail">
          <template v-if="teamsStore.selectedTeam">
            <div class="section-head inline compact">
              <div>
                <h3>{{ teamsStore.selectedTeam.name }}</h3>
                <p>{{ $t('settings.team.currentRole', { role: $t(`settings.team.roles.${teamsStore.selectedTeam.role}`) }) }}</p>
              </div>
            </div>

            <div class="team-section">
              <div class="section-head compact">
                <h3>{{ $t('settings.team.members') }}</h3>
              </div>
              <div class="team-table">
                <div v-for="member in teamsStore.members" :key="member.id" class="team-row">
                  <div>
                    <strong>{{ member.displayName }}</strong>
                    <span>{{ member.email }}</span>
                  </div>
                  <span class="role-pill">{{ $t(`settings.team.roles.${member.role}`) }}</span>
                  <span class="role-pill key-status" :class="{ approved: member.keyApproved }">{{ member.keyApproved ? $t('team.keyApproved') : $t('team.keyPending') }}</span>
                </div>
              </div>
            </div>

            <div v-if="teamsStore.canManageSelectedTeam" class="team-section">
              <div class="section-head compact">
                <h3>{{ $t('settings.team.inviteMember') }}</h3>
                <p>{{ $t('settings.team.inviteDesc') }}</p>
              </div>
              <div class="inline-form">
                <Input v-model="inviteEmail" :placeholder="$t('settings.team.inviteEmailPlaceholder')" />
                <AppSelect v-model="inviteRole" :options="roleOptions" />
                <AppButton variant="secondary" :disabled="submitting || !inviteEmail.trim()" @click="createInvite">
                  {{ $t('settings.team.createInvite') }}
                </AppButton>
              </div>
              <p v-if="teamsStore.latestInvite?.token" class="invite-token">
                {{ $t('settings.team.inviteToken') }}:
                <code>{{ teamsStore.latestInvite.token }}</code>
              </p>
            </div>

            <div class="team-section">
              <div class="section-head compact">
                <h3>{{ $t('settings.team.vaults') }}</h3>
                <p>{{ $t('settings.team.vaultsDesc') }}</p>
              </div>
              <div class="team-table">
                <div v-for="vault in teamsStore.vaults" :key="vault.id" class="team-row">
                  <div>
                    <strong>{{ vault.name }}</strong>
                    <span>{{ vault.storagePrefix }}</span>
                  </div>
                  <span class="role-pill">v{{ vault.keyVersion }}</span>
                </div>
                <div v-if="teamsStore.vaults.length === 0" class="empty-inline">
                  {{ $t('settings.team.noVaults') }}
                </div>
              </div>
            </div>
          </template>

          <div v-else class="empty-inline">
            {{ $t('settings.team.selectTeam') }}
          </div>
        </section>
      </div>

      <p v-if="teamsStore.error" class="error-text">{{ teamsStore.error }}</p>
      <p v-if="actionError" class="error-text">{{ actionError }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RefreshCw } from 'lucide-vue-next'
import { useAccountStore } from '@/stores/account'
import { useTeamsStore } from '@/stores/teams'
import { Input } from '@/components/ui/input'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import type { TeamRole } from '@/services/team-service'
import TeamCreateDialog from '@/components/features/team/TeamCreateDialog.vue'
import TeamJoinDialog from '@/components/features/team/TeamJoinDialog.vue'

const { t } = useI18n()
const accountStore = useAccountStore()
const teamsStore = useTeamsStore()
const inviteEmail = ref('')
const inviteRole = ref<TeamRole>('editor')
const submitting = ref(false)
const actionError = ref('')
const createDialogOpen = ref(false)
const joinDialogOpen = ref(false)

const roleOptions = computed<AppSelectOption[]>(() => {
  const options: AppSelectOption[] = [
    { label: t('settings.team.roles.editor'), value: 'editor' },
    { label: t('settings.team.roles.viewer'), value: 'viewer' },
  ]
  if (teamsStore.selectedTeam?.role === 'owner') {
    options.push({ label: t('settings.team.roles.admin'), value: 'admin' })
  }
  return options
})

onMounted(() => {
  if (accountStore.isAuthenticated) {
    void teamsStore.loadTeams()
  }
})

async function handleTeamCreated() {
  await teamsStore.loadTeams()
}

async function createInvite() {
  const email = inviteEmail.value.trim()
  if (!email) {
    actionError.value = t('team.inviteEmailPlaceholder')
    return
  }
  submitting.value = true
  actionError.value = ''
  try {
    await teamsStore.createInvite({
      email,
      role: inviteRole.value,
    })
    inviteEmail.value = ''
  } catch (e: any) {
    actionError.value = e?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.team-sharing {
  display: grid;
  gap: 10px;
}

.settings-card {
  padding: var(--app-space-3) 14px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin-bottom: 10px;
}

.section-head.compact {
  display: grid;
  justify-content: stretch;
  margin-bottom: 10px;
}

.section-head h3,
.team-hero h3,
.team-create h3,
.team-detail h3 {
  margin: 0;
  font-size: var(--app-font-base);
  line-height: 1.35;
  font-weight: 650;
}

.section-head p,
.team-hero p,
.team-create p,
.team-detail p,
.empty-card span,
.team-row span {
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.team-hero,
.inline-form,
.team-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.empty-card {
  display: grid;
  gap: var(--app-space-1);
}

.empty-card strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}

.team-grid {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: var(--app-space-3);
}

.team-list {
  display: grid;
  align-content: start;
  gap: var(--app-space-15);
  border-right: 1px solid var(--app-border-soft);
  padding-right: 12px;
}

.team-list-item {
  display: grid;
  gap: 3px;
  width: 100%;
  padding: 9px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-primary);
  text-align: left;
  cursor: pointer;
}

.team-list-item.active {
  border-color: color-mix(in srgb, var(--app-accent) 45%, var(--app-border-soft));
  background: var(--app-surface-selected);
}

.team-list-item strong {
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
}

.team-list-item span,
.empty-inline {
  color: var(--app-text-muted);
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.team-detail,
.team-section,
.team-table {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.team-row {
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 82%, var(--app-surface-muted));
}

.team-row > div {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.team-row strong {
  color: var(--app-text-primary);
  font-size: var(--app-font-base);
  font-weight: 650;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.role-pill {
  flex: 0 0 auto;
  padding: var(--app-space-1) var(--app-space-2);
  border-radius: var(--app-radius-pill);
  background: var(--app-surface-subtle);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
  font-weight: 700;
}

.key-status.approved {
  background: var(--workspace-accent-soft);
  color: var(--workspace-accent-ink);
}

.invite-token {
  display: grid;
  gap: 5px;
  padding: 9px 10px;
  border-radius: var(--app-radius-md);
  background: var(--app-surface-subtle);
  margin: 0;
  font-size: var(--app-font-sm);
  line-height: 1.45;
}

.invite-token code {
  user-select: all;
  color: var(--app-text-primary);
  word-break: break-all;
}

.error-text {
  margin: 0;
  padding: 10px var(--app-space-3);
  border-radius: var(--app-radius-md);
  background: var(--app-danger-soft);
  color: var(--app-danger);
  font-size: var(--app-font-sm);
  line-height: 1.5;
}

.spin {
  animation: rotate 0.9s linear infinite;
}

@keyframes rotate {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 720px) {
  .team-grid,
  .team-hero,
  .inline-form,
  .team-row {
    grid-template-columns: 1fr;
    align-items: stretch;
    display: grid;
  }

  .team-list {
    border-right: 0;
    border-bottom: 1px solid var(--app-border-soft);
    padding-right: 0;
    padding-bottom: 12px;
  }
}
</style>
