<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.inviteTitle')"
    width="min(560px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="team-dialog-form">
      <FormField :label="t('team.inviteEmailLabel')" required orientation="vertical">
        <Input v-model="email" type="email" :placeholder="t('team.inviteEmailPlaceholder')" />
      </FormField>
      <div class="team-invite-grid">
        <FormField :label="t('team.roleLabel')" orientation="vertical">
          <AppSelect v-model="role" :options="roleOptions" />
        </FormField>
        <FormField :label="t('team.expiryLabel')" orientation="vertical">
          <AppSelect v-model="expiresInDays" :options="expiryOptions" />
        </FormField>
      </div>
      <div class="team-dialog-row">
        <AppButton variant="primary" :disabled="submitting || !email.trim()" @click="createInvite">
          {{ t('team.createInviteCode') }}
        </AppButton>
      </div>

      <div v-if="teamsStore.latestInvite?.token" class="team-invite-code">
        <strong>{{ t('team.inviteCodeTitle') }}</strong>
        <p class="team-dialog-hint">{{ t('team.inviteCodeNote') }}</p>
        <div class="team-invite-code-row">
          <code>{{ teamsStore.latestInvite.token }}</code>
          <AppButton variant="secondary" @click="copyToken">
            <Copy :size="14" />{{ t('common.copy') }}
          </AppButton>
        </div>
      </div>

      <div class="team-invite-list">
        <strong>{{ t('team.pendingInvites') }}</strong>
        <div v-if="teamsStore.invites.length === 0" class="team-dialog-hint">{{ t('team.noInvites') }}</div>
        <div
          v-for="invite in teamsStore.invites"
          :key="invite.id"
          class="team-invite-row"
        >
          <span class="team-invite-row-main">
            <strong>{{ invite.email || '—' }}</strong>
            <small>{{ t(`settings.team.roles.${invite.role}`) }} · {{ t('team.expiresAt') }} {{ formatDate(invite.expiresAt) }} · {{ inviteStatusLabel(invite.status) }}</small>
          </span>
          <AppButton
            v-if="invite.status === 'pending'"
            variant="ghost"
            :disabled="submitting"
            @click="revokeInvite(invite.id)"
          >
            {{ t('team.revokeInvite') }}
          </AppButton>
        </div>
      </div>
    </div>

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton variant="secondary" @click="emit('update:modelValue', false)">{{ t('common.cancel') }}</AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import { Input } from '@/components/ui/input'
import FormField from '@/components/ui/form/FormField.vue'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import { useTeamsStore } from '@/stores/teams'
import type { TeamRole } from '@/services/team-service'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const { t } = useI18n()
const teamsStore = useTeamsStore()

const email = ref('')
const role = ref<TeamRole>('editor')
const expiresInDays = ref(7)
const submitting = ref(false)
const errorMessage = ref('')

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
const expiryOptions = computed<AppSelectOption[]>(() => [
  { label: t('team.days7'), value: 7 },
  { label: t('team.days14'), value: 14 },
  { label: t('team.days30'), value: 30 },
])

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  email.value = ''
  errorMessage.value = ''
  void teamsStore.loadInvites()
})

const formatDate = (value: string) => new Date(value).toLocaleDateString()
const inviteStatusLabel = (status: string) => {
  const key = `team.inviteStatuses.${status}`
  const label = t(key)
  return label === key ? status : label
}

async function createInvite() {
  if (!email.value.trim() || submitting.value) return
  submitting.value = true
  errorMessage.value = ''
  try {
    await teamsStore.createInvite({
      email: email.value.trim(),
      role: role.value,
      expiresInDays: Number(expiresInDays.value),
    })
    email.value = ''
    await teamsStore.loadInvites()
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
  }
}

async function revokeInvite(inviteId: string) {
  submitting.value = true
  errorMessage.value = ''
  try {
    await teamsStore.revokeInvite(inviteId)
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
  }
}

async function copyToken() {
  const token = teamsStore.latestInvite?.token
  if (!token) return
  try {
    await clipboardService.writeText(token)
    notificationService.success(t('devWorkspace.configCard.notifications.copied', { label: t('team.inviteCodeLabel') }))
  } catch {
    notificationService.error(t('devWorkspace.configCard.notifications.copyFailed'))
  }
}
</script>

<style scoped>
.team-dialog-form { display: grid; gap: var(--app-space-3); }
.team-dialog-hint { margin: 0; color: var(--app-text-muted); font-size: var(--app-font-sm); line-height: 1.6; }
.team-invite-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--app-space-3); }
.team-dialog-row { display: flex; }
.team-invite-code { display: grid; gap: var(--app-space-2); padding: var(--app-space-3); border: 1px solid var(--app-border-soft); border-radius: var(--app-radius-md); background: var(--app-surface-muted); }
.team-invite-code-row { display: flex; gap: var(--app-space-2); align-items: center; }
.team-invite-code-row code { flex: 1; min-width: 0; word-break: break-all; user-select: all; color: var(--app-text-primary); font-size: var(--app-font-sm); }
.team-invite-list { display: grid; gap: var(--app-space-2); }
.team-invite-row { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-3); padding: var(--app-space-2) var(--app-space-3); border: 1px solid var(--app-border-soft); border-radius: var(--app-radius-md); }
.team-invite-row-main { display: grid; gap: 2px; min-width: 0; }
.team-invite-row-main strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.team-invite-row-main small { color: var(--app-text-muted); }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; }
@media (max-width: 560px) { .team-invite-grid { grid-template-columns: 1fr; } }
</style>
