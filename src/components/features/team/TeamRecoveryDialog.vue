<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.recoveryTitle2')"
    width="min(540px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="!newRecoveryCode" class="team-dialog-form">
      <p class="team-dialog-hint">{{ t('team.recoveryDesc2') }}</p>
      <FormField :label="t('team.recoveryCodeLabel')" orientation="vertical">
        <textarea
          v-model="code"
          class="team-recovery-input"
          rows="4"
          :placeholder="t('team.recoveryCodePlaceholder')"
        />
      </FormField>
    </div>
    <div v-else class="team-dialog-form">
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

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton variant="secondary" :disabled="submitting" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton v-if="!newRecoveryCode" variant="primary" :disabled="submitting || !code.trim()" @click="submitRecovery">
          {{ t('team.startRecovery') }}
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
import { Copy, Download } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const { t } = useI18n()
const teamWorkspace = useTeamWorkspaceStore()

const code = ref('')
const newRecoveryCode = ref('')
const submitting = ref(false)
const errorMessage = ref('')

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  code.value = ''
  newRecoveryCode.value = ''
  errorMessage.value = ''
})

async function submitRecovery() {
  if (!code.value.trim() || submitting.value) return
  submitting.value = true
  errorMessage.value = ''
  try {
    const result = await teamWorkspace.recoverWithCode(code.value.trim())
    if (result.pendingApproval) {
      notificationService.info(t('team.recoveryPendingApproval'))
      emit('update:modelValue', false)
      return
    }
    if (result.newRecoveryCode) {
      newRecoveryCode.value = result.newRecoveryCode
    } else {
      emit('update:modelValue', false)
    }
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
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
.team-recovery-input {
  width: 100%;
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--app-font-sm);
  resize: vertical;
}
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
