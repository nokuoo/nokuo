<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.joinTitle')"
    width="min(520px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="team-dialog-form">
      <div v-if="teamsStore.myPendingRequest" class="team-join-pending">
        <AppAlert :title="t('team.awaitingTitle')" type="info">{{ t('team.awaitingDesc') }}</AppAlert>
        <div class="team-join-pending-actions">
          <AppButton variant="secondary" :disabled="submitting" @click="cancelApplication">
            {{ t('team.cancelApplication') }}
          </AppButton>
        </div>
      </div>

      <FormField :label="t('team.inviteCodeLabel')" orientation="vertical">
        <Input v-model="inviteCode" :placeholder="t('team.inviteCodePlaceholder')" />
      </FormField>
      <div class="team-dialog-row">
        <AppButton variant="secondary" :disabled="previewing || !inviteCode.trim()" @click="preview">
          {{ t('team.previewInvite') }}
        </AppButton>
      </div>

      <div v-if="previewResult" class="team-join-preview">
        <div class="team-join-row"><span>{{ t('settings.team.title') }}</span><strong>{{ previewResult.teamName }}</strong></div>
        <div v-if="previewResult.invitedByName || previewResult.invitedById" class="team-join-row">
          <span>{{ t('team.invitedBy') }}</span><strong>{{ previewResult.invitedByName || previewResult.invitedById }}</strong>
        </div>
        <div class="team-join-row"><span>{{ t('team.assignedRole') }}</span><strong>{{ t(`settings.team.roles.${previewResult.role}`) }}</strong></div>
        <div v-if="previewResult.email" class="team-join-row"><span>{{ t('team.inviteEmailLabel') }}</span><strong>{{ previewResult.email }}</strong></div>
        <div class="team-join-row"><span>{{ t('team.expiresAt') }}</span><strong>{{ previewExpiryText }}</strong></div>
      </div>
      <AppAlert v-else-if="previewError" :title="previewError" type="error" />
    </div>

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton variant="secondary" :disabled="submitting" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton
          variant="primary"
          :disabled="submitting || !previewResult || previewResult.status !== 'pending' || previewResult.isPersonal"
          @click="submitApplication"
        >
          {{ submitting ? t('team.creating') : t('team.submitApplication') }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { Input } from '@/components/ui/input'
import FormField from '@/components/ui/form/FormField.vue'
import { notificationService } from '@/services/notification-service'
import { teamCryptoService } from '@/services/team-crypto-service'
import { teamWorkspaceService } from '@/services/team-workspace-service'
import { useAccountStore } from '@/stores/account'
import { useTeamsStore } from '@/stores/teams'
import { useVaultStore } from '@/stores/vault'
import type { TeamInvitePreview } from '@/types/team-workspace'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const { t } = useI18n()
const accountStore = useAccountStore()
const teamsStore = useTeamsStore()
const vaultStore = useVaultStore()

const inviteCode = ref('')
const previewResult = ref<TeamInvitePreview | null>(null)
const previewError = ref('')
const previewing = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

const previewExpiryText = computed(() =>
  previewResult.value ? new Date(previewResult.value.expiresAt).toLocaleString() : '',
)

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  inviteCode.value = ''
  previewResult.value = null
  previewError.value = ''
  errorMessage.value = ''
  void teamsStore.loadMyJoinRequests()
})

async function preview() {
  const code = inviteCode.value.trim()
  if (!code || previewing.value) return
  previewing.value = true
  previewError.value = ''
  try {
    const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
    const result = await teamWorkspaceService.previewInvite(token, code)
    previewResult.value = result.invite
    if (result.invite.isPersonal) {
      previewError.value = t('team.errorTitle')
    }
  } catch (error: any) {
    previewResult.value = null
    previewError.value = error?.message || t('common.operationFailed')
  } finally {
    previewing.value = false
  }
}

async function submitApplication() {
  if (!previewResult.value || submitting.value) return
  const accountId = accountStore.user?.id
  if (!accountId) {
    errorMessage.value = t('team.loginRequired')
    return
  }
  if (!vaultStore.state.isUnlocked || !vaultStore.state.masterKey) {
    errorMessage.value = t('settings.security.locked')
    return
  }
  submitting.value = true
  errorMessage.value = ''
  try {
    const keyPair = await teamCryptoService.createMemberKeyPair(
      vaultStore.state.masterKey,
      accountId,
      previewResult.value.teamId,
    )
    try {
      const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
      await teamWorkspaceService.applyToTeam(token as string, {
        token: inviteCode.value.trim(),
        publicKey: keyPair.publicKey,
        keyFingerprint: keyPair.keyFingerprint,
      })
    } finally {
      keyPair.privateKey.fill(0)
    }
    notificationService.success(t('team.applicationSubmitted'))
    await teamsStore.loadMyJoinRequests()
    emit('update:modelValue', false)
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
  }
}

async function cancelApplication() {
  const request = teamsStore.myPendingRequest
  if (!request || submitting.value) return
  submitting.value = true
  try {
    await teamsStore.cancelMyJoinRequest(request.id)
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.team-dialog-form { display: grid; gap: var(--app-space-3); }
.team-dialog-row { display: flex; gap: var(--app-space-2); }
.team-join-pending { display: grid; gap: var(--app-space-2); }
.team-join-pending-actions { display: flex; justify-content: flex-end; }
.team-join-preview {
  display: grid;
  gap: var(--app-space-2);
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
}
.team-join-row { display: flex; justify-content: space-between; gap: var(--app-space-3); font-size: var(--app-font-sm); }
.team-join-row span { color: var(--app-text-muted); }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }
</style>
