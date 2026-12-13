<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.approvalTitle')"
    width="min(600px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="team-approval">
      <div v-if="teamsStore.joinRequests.length === 0" class="team-approval-empty">
        {{ t('team.noRequests') }}
      </div>
      <div
        v-for="request in teamsStore.joinRequests"
        :key="request.id"
        class="team-approval-card"
      >
        <div class="team-approval-head">
          <strong>{{ request.displayName || request.email || request.userId }}</strong>
          <span class="team-approval-role">{{ t(`settings.team.roles.${request.role}`) }}</span>
        </div>
        <div class="team-approval-meta">
          <span>{{ request.email }}</span>
          <span v-if="request.type === 'reauthorize'">{{ t('team.reauthorize') }}</span>
        </div>
        <div class="team-approval-fingerprint">
          <span>{{ t('team.keyFingerprint') }}</span>
          <code>{{ request.keyFingerprint || '—' }}</code>
        </div>
        <div class="team-approval-actions">
          <AppButton variant="secondary" :disabled="busyId === request.id" @click="reject(request.id)">
            {{ t('team.rejectApplication') }}
          </AppButton>
          <AppButton variant="primary" :disabled="busyId === request.id" @click="approve(request)">
            {{ t('team.approveAndAuthorize') }}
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
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { notificationService } from '@/services/notification-service'
import { useTeamsStore } from '@/stores/teams'
import type { TeamJoinRequestSnapshot } from '@/types/team-workspace'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const { t } = useI18n()
const teamsStore = useTeamsStore()
const busyId = ref<string | null>(null)
const errorMessage = ref('')

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  errorMessage.value = ''
  void teamsStore.loadJoinRequests()
})

async function approve(request: TeamJoinRequestSnapshot) {
  busyId.value = request.id
  errorMessage.value = ''
  try {
    await teamsStore.approveJoinRequest(request)
    await teamsStore.loadMembers()
    notificationService.success(t('team.approveDone'))
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    busyId.value = null
  }
}

async function reject(requestId: string) {
  busyId.value = requestId
  errorMessage.value = ''
  try {
    await teamsStore.rejectJoinRequest(requestId)
    notificationService.success(t('team.rejectDone'))
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    busyId.value = null
  }
}
</script>

<style scoped>
.team-approval { display: grid; gap: var(--app-space-3); }
.team-approval-empty { padding: var(--app-space-3); color: var(--app-text-muted); font-size: var(--app-font-sm); text-align: center; }
.team-approval-card { display: grid; gap: var(--app-space-2); padding: var(--app-space-3); border: 1px solid var(--app-border-soft); border-radius: var(--app-radius-md); background: var(--app-surface-muted); }
.team-approval-head { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-2); }
.team-approval-role { padding: 2px 8px; border-radius: var(--app-radius-pill); background: var(--app-surface-subtle); color: var(--app-text-secondary); font-size: var(--app-font-xs); font-weight: 700; }
.team-approval-meta { display: flex; gap: var(--app-space-2); flex-wrap: wrap; color: var(--app-text-muted); font-size: var(--app-font-sm); }
.team-approval-fingerprint { display: grid; gap: 4px; color: var(--app-text-muted); font-size: var(--app-font-xs); }
.team-approval-fingerprint code { color: var(--app-text-primary); font-size: var(--app-font-sm); word-break: break-all; user-select: all; }
.team-approval-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; }
</style>
