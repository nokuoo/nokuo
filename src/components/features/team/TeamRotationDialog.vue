<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.rotationTitle')"
    :show-close-button="!running"
    width="min(540px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="team-dialog-form">
      <p class="team-dialog-hint">{{ t('team.rotationDesc') }}</p>
      <AppAlert :title="t('team.rotationWarning')" type="warning" />
      <AppAlert :title="t('team.rotatedCredentialsWarning')" type="info" />

      <div v-if="rotationStatus" class="team-rotation-status">
        <span>{{ t('team.rotating') }}: v{{ rotationStatus.fromKeyVersion }} → v{{ rotationStatus.toKeyVersion }}</span>
        <span>{{ rotationStatus.processedRecords }} / {{ rotationStatus.totalRecords }}</span>
      </div>

      <div v-if="newRecoveryCode" class="team-rotation-recovery">
        <strong>{{ t('team.newRecoveryCodeTitle') }}</strong>
        <p class="team-dialog-hint">{{ t('team.newRecoveryCodeDesc') }}</p>
        <pre class="team-recovery-code">{{ newRecoveryCode }}</pre>
        <div class="team-dialog-row">
          <AppButton variant="secondary" @click="copyCode">
            <Copy :size="14" />{{ t('team.copyRecovery') }}
          </AppButton>
          <AppButton variant="secondary" @click="saveCodeToFile">
            <Download :size="14" />{{ t('team.saveRecoveryFile') }}
          </AppButton>
        </div>
      </div>
    </div>

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton variant="secondary" :disabled="running" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton v-if="!newRecoveryCode" variant="primary" :disabled="running" @click="startRotation">
          <RefreshCcw :size="14" />{{ running ? t('team.rotationRunning') : (rotationStatus?.status === 'in_progress' ? t('team.resumeRotation') : t('team.startRotation')) }}
        </AppButton>
        <AppButton v-else variant="primary" @click="emit('update:modelValue', false)">
          {{ t('common.confirm') }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Download, RefreshCcw } from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import { teamWorkspaceService } from '@/services/team-workspace-service'
import { useAccountStore } from '@/stores/account'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import type { TeamKeyRotationSnapshot } from '@/types/team-workspace'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const { t } = useI18n()
const accountStore = useAccountStore()
const teamWorkspace = useTeamWorkspaceStore()

const running = ref(false)
const errorMessage = ref('')
const rotationStatus = ref<TeamKeyRotationSnapshot | null>(null)
const newRecoveryCode = ref('')

watch(() => props.modelValue, async (visible) => {
  if (!visible) return
  errorMessage.value = ''
  rotationStatus.value = null
  newRecoveryCode.value = ''
  const teamId = teamWorkspace.context?.teamId
  const token = (await accountStore.getFreshAccessToken()) ?? accountStore.session.accessToken
  if (teamId && token) {
    try {
      const result = await teamWorkspaceService.getRotation(token, teamId)
      const current = result.rotation
      rotationStatus.value = current && (current.status === 'pending' || current.status === 'in_progress') ? current : null
    } catch {
      rotationStatus.value = null
    }
  }
})

async function startRotation() {
  if (running.value) return
  running.value = true
  errorMessage.value = ''
  try {
    const result = await teamWorkspace.runKeyRotation()
    notificationService.success(t('team.rotationDone'))
    if (result.newRecoveryCode) {
      newRecoveryCode.value = result.newRecoveryCode
    } else {
      emit('update:modelValue', false)
    }
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    running.value = false
  }
}

async function copyCode() {
  try {
    await clipboardService.writeText(newRecoveryCode.value)
    notificationService.success(t('devWorkspace.configCard.notifications.copied', { label: t('team.recoveryCodeLabel') }))
  } catch {
    notificationService.error(t('devWorkspace.configCard.notifications.copyFailed'))
  }
}

function saveCodeToFile() {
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
.team-dialog-form { display: grid; gap: var(--app-space-3); }
.team-dialog-hint { margin: 0; color: var(--app-text-muted); font-size: var(--app-font-sm); line-height: 1.6; }
.team-rotation-status {
  display: flex;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
}
.team-rotation-recovery { display: grid; gap: var(--app-space-2); }
.team-recovery-code {
  margin: 0;
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--app-font-sm);
  line-height: 1.8;
  letter-spacing: 0.08em;
  word-break: break-all;
  user-select: all;
}
.team-dialog-row { display: flex; gap: var(--app-space-2); flex-wrap: wrap; }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }
</style>
