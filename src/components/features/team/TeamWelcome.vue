<template>
  <div class="team-welcome">
    <AppEmptyState :description="stateCopy.description">
      <template #default>
        <div class="team-welcome-actions">
          <p class="team-welcome-title">{{ stateCopy.title }}</p>
          <div v-if="kind === 'not-authenticated'" class="team-welcome-buttons">
            <AppButton variant="primary" @click="emit('open-account')">{{ t('account.login') }}</AppButton>
          </div>
          <div v-else-if="kind === 'no-team'" class="team-welcome-buttons">
            <AppButton variant="primary" @click="emit('open-create')">
              <Plus :size="14" />{{ t('team.createTeam') }}
            </AppButton>
            <AppButton variant="secondary" @click="emit('open-join')">
              <LogIn :size="14" />{{ t('team.joinTeam') }}
            </AppButton>
          </div>
          <div v-else-if="kind === 'awaiting'" class="team-welcome-buttons">
            <AppButton variant="secondary" :disabled="busy" @click="cancelApplication">
              {{ t('team.cancelApplication') }}
            </AppButton>
            <AppButton variant="secondary" :disabled="busy" @click="retry">
              <RefreshCw :size="14" />{{ t('team.retry') }}
            </AppButton>
            <AppButton v-if="isOwner" variant="primary" @click="emit('open-recovery')">
              <KeyRound :size="14" />{{ t('team.useRecoveryCode') }}
            </AppButton>
          </div>
          <div v-else-if="kind === 'decrypt-failed'" class="team-welcome-buttons">
            <AppButton variant="secondary" :disabled="busy" @click="reauthorize">
              {{ t('team.reauthorize') }}
            </AppButton>
            <AppButton v-if="isOwner" variant="primary" @click="emit('open-recovery')">
              <KeyRound :size="14" />{{ t('team.useRecoveryCode') }}
            </AppButton>
          </div>
          <div v-else class="team-welcome-buttons">
            <AppButton variant="primary" :disabled="busy" @click="retry">
              <RefreshCw :size="14" />{{ t('team.retry') }}
            </AppButton>
            <AppButton
              v-if="kind === 'revoked'"
              variant="secondary"
              @click="backToTeamSelect"
            >
              {{ t('team.backToTeamSelect') }}
            </AppButton>
            <AppButton
              v-if="kind === 'revoked'"
              variant="secondary"
              @click="emit('open-join')"
            >
              {{ t('team.joinTeam') }}
            </AppButton>
          </div>
          <p v-if="errorMessage" class="team-welcome-error">{{ errorMessage }}</p>
        </div>
      </template>
    </AppEmptyState>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { KeyRound, LogIn, Plus, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppEmptyState from '@/components/ui/empty/AppEmptyState.vue'
import { notificationService } from '@/services/notification-service'
import { useAccountStore } from '@/stores/account'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'

const emit = defineEmits<{
  (e: 'open-create'): void
  (e: 'open-join'): void
  (e: 'open-recovery'): void
  (e: 'open-account'): void
}>()

const { t } = useI18n()
const accountStore = useAccountStore()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()

const isOwner = computed(() =>
  teamWorkspace.role === 'owner' || teamsStore.selectedTeam?.role === 'owner')
const busy = ref(false)
const errorMessage = ref('')

type WelcomeKind = 'not-authenticated' | 'awaiting' | 'revoked' | 'offline' | 'decrypt-failed' | 'no-team' | 'error'
const isDecryptErrorMessage = (message: string) => /decrypt|envelope|key|cipher|mac|wrong secret|unlock|locked/i.test(message)
const kind = computed<WelcomeKind>(() => {
  if (!accountStore.isAuthenticated) return 'not-authenticated'
  if (teamWorkspace.status === 'awaiting-approval') return 'awaiting'
  if (teamsStore.sharedTeams.length === 0 && teamsStore.myPendingRequest) return 'awaiting'
  if (teamWorkspace.status === 'revoked') return 'revoked'
  if (teamWorkspace.status === 'offline') return 'offline'
  if (teamWorkspace.status === 'error') {
    return isDecryptErrorMessage(teamWorkspace.errorMessage) ? 'decrypt-failed' : 'error'
  }
  if (teamsStore.sharedTeams.length === 0 && !teamWorkspace.context) return 'no-team'
  return 'error'
})

const stateCopy = computed(() => {
  switch (kind.value) {
    case 'not-authenticated':
      return { title: t('team.loginRequired'), description: t('team.loginRequiredDesc') }
    case 'awaiting':
      return { title: t('team.awaitingTitle'), description: t('team.awaitingDesc') }
    case 'revoked':
      return { title: t('team.revokedTitle'), description: t('team.revokedDesc') }
    case 'offline':
      return { title: t('team.offlineTitle'), description: t('team.offlineDesc') }
    case 'decrypt-failed':
      return { title: t('team.decryptFailedTitle'), description: t('team.decryptFailedDesc') }
    case 'no-team':
      return { title: t('team.noTeamTitle'), description: t('team.noTeamDesc') }
    default:
      return { title: t('team.errorTitle'), description: teamWorkspace.errorMessage || t('team.offlineDesc') }
  }
})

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

async function cancelApplication() {
  const requestId = teamsStore.myPendingRequest?.id
  if (!requestId) return
  await run(async () => {
    await teamsStore.cancelMyJoinRequest(requestId)
    await teamWorkspace.enterTeamScope()
  })
}

async function reauthorize() {
  const teamId = teamWorkspace.context?.teamId ?? teamsStore.selectedTeamId
  if (!teamId) return
  await run(async () => {
    await teamsStore.requestReauthorization(teamId)
    await teamsStore.loadMyJoinRequests()
    teamWorkspace.status = 'awaiting-approval'
    notificationService.info(t('team.applicationSubmitted'))
  })
}

async function backToTeamSelect() {
  await run(async () => {
    await teamWorkspace.enterTeamScope()
  })
}

async function retry() {
  await run(async () => {
    const teamId = teamWorkspace.context?.teamId ?? teamsStore.selectedTeamId
    if (teamId) {
      await teamWorkspace.openTeam(teamId)
    } else {
      await teamWorkspace.enterTeamScope()
    }
  })
}
</script>

<style scoped>
.team-welcome { display: grid; place-items: center; min-height: 320px; }
.team-welcome-actions { display: grid; gap: var(--app-space-3); justify-items: center; text-align: center; }
.team-welcome-title { margin: 0; color: var(--app-text-primary); font-size: var(--app-font-base); font-weight: 650; }
.team-welcome-buttons { display: flex; gap: var(--app-space-2); flex-wrap: wrap; justify-content: center; }
.team-welcome-error { margin: 0; color: var(--app-danger); font-size: var(--app-font-sm); }
</style>
