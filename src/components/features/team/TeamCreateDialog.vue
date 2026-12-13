<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.createTitle')"
    :show-close-button="step === 'form' || savedConfirmed"
    width="min(540px, calc(100vw - 32px))"
    @update:model-value="handleDialogVisibility"
  >
    <div v-if="!vaultUnlocked" class="team-dialog-state">
      <AppAlert :title="t('settings.security.locked')" type="warning" />
    </div>
    <template v-else-if="step === 'form'">
      <div class="team-dialog-form">
        <FormField :label="t('team.teamNameLabel')" orientation="vertical">
          <Input v-model="name" :placeholder="t('team.teamNamePlaceholder')" maxlength="80" />
        </FormField>
        <p class="team-dialog-hint">{{ t('team.recoveryDesc') }}</p>
      </div>
    </template>
    <template v-else>
      <div class="team-dialog-form">
        <strong>{{ t('team.recoveryTitle') }}</strong>
        <p class="team-dialog-hint">{{ t('team.recoveryDesc') }}</p>
        <pre class="team-recovery-code">{{ recoveryCode }}</pre>
        <div class="team-dialog-row">
          <AppButton variant="secondary" @click="copyCode">
            <Copy :size="14" />{{ t('team.copyRecovery') }}
          </AppButton>
          <AppButton variant="secondary" @click="saveCodeToFile">
            <Download :size="14" />{{ t('team.saveRecoveryFile') }}
          </AppButton>
        </div>
        <label class="team-dialog-checkbox">
          <input v-model="savedConfirmed" type="checkbox" />
          <span>{{ t('team.savedConfirm') }}</span>
        </label>
      </div>
    </template>

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton v-if="step === 'form'" variant="secondary" :disabled="submitting" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton
          v-if="step === 'form'"
          variant="primary"
          :disabled="submitting || !name.trim()"
          @click="submitCreate"
        >
          {{ submitting ? t('team.creating') : t('team.createTeam') }}
        </AppButton>
        <AppButton v-else variant="primary" :disabled="!savedConfirmed" @click="finish">
          {{ t('team.finishCreate') }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Download } from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { Input } from '@/components/ui/input'
import FormField from '@/components/ui/form/FormField.vue'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import { useTeamsStore } from '@/stores/teams'
import { useVaultStore } from '@/stores/vault'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'created', teamId: string): void
}>()

const { t } = useI18n()
const teamsStore = useTeamsStore()
const vaultStore = useVaultStore()

const step = ref<'form' | 'recovery'>('form')
const name = ref('')
const recoveryCode = ref('')
const createdTeamId = ref('')
const savedConfirmed = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

const vaultUnlocked = computed(() => vaultStore.state.isUnlocked)

watch(() => props.modelValue, (visible) => {
  if (visible) {
    step.value = 'form'
    name.value = ''
    recoveryCode.value = ''
    createdTeamId.value = ''
    savedConfirmed.value = false
    errorMessage.value = ''
  }
})

async function submitCreate() {
  if (!name.value.trim() || submitting.value) return
  submitting.value = true
  errorMessage.value = ''
  try {
    const result = await teamsStore.createSharedTeam(name.value.trim())
    createdTeamId.value = result.team.id
    recoveryCode.value = result.recoveryCode
    step.value = 'recovery'
  } catch (error: any) {
    errorMessage.value = error?.message || t('common.operationFailed')
  } finally {
    submitting.value = false
  }
}

async function copyCode() {
  try {
    await clipboardService.writeText(recoveryCode.value)
    notificationService.success(t('devWorkspace.configCard.notifications.copied', { label: t('team.recoveryCodeLabel') }))
  } catch {
    notificationService.error(t('devWorkspace.configCard.notifications.copyFailed'))
  }
}

function saveCodeToFile() {
  const blob = new Blob([`${t('team.recoveryTitle')}\n\n${recoveryCode.value}\n`], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nokuo-team-recovery-code.txt'
  link.click()
  URL.revokeObjectURL(url)
}

function handleDialogVisibility(value: boolean) {
  if (!value && step.value === 'recovery' && !savedConfirmed.value) return
  emit('update:modelValue', value)
}

function finish() {
  emit('update:modelValue', false)
  if (createdTeamId.value) emit('created', createdTeamId.value)
}
</script>

<style scoped>
.team-dialog-form { display: grid; gap: var(--app-space-3); }
.team-dialog-hint { margin: 0; color: var(--app-text-muted); font-size: var(--app-font-sm); line-height: 1.6; }
.team-recovery-code {
  margin: 0;
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
  color: var(--app-text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--app-font-sm);
  line-height: 1.8;
  letter-spacing: 0.08em;
  word-break: break-all;
  user-select: all;
}
.team-dialog-row { display: flex; gap: var(--app-space-2); flex-wrap: wrap; }
.team-dialog-checkbox { display: flex; align-items: center; gap: 8px; font-size: var(--app-font-sm); cursor: pointer; }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }
.team-dialog-state { display: grid; gap: var(--app-space-2); }
</style>
