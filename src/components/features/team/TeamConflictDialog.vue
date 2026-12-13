<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.conflictTitle')"
    width="min(480px, calc(100vw - 32px))"
    :close-on-outside="false"
    @update:model-value="handleVisibility"
  >
    <div class="team-conflict">
      <AppAlert :title="t('team.conflictTitle')" type="warning">
        {{ t('team.conflictDesc') }}
      </AppAlert>
      <div v-if="conflict" class="team-conflict-item">
        <strong>{{ conflict.draft.name }}</strong>
        <span>{{ t('team.draftKept') }}</span>
      </div>
    </div>

    <template #footer>
      <div class="team-conflict-actions">
        <AppButton variant="secondary" :disabled="busy" @click="keepDraft">
          {{ t('team.conflictKeepDraft') }}
        </AppButton>
        <AppButton variant="secondary" :disabled="busy" @click="reloadLatest">
          {{ t('team.conflictReload') }}
        </AppButton>
        <AppButton variant="primary" :disabled="busy" @click="saveAsNew">
          {{ t('team.conflictSaveAsNew') }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { notificationService } from '@/services/notification-service'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'draft-kept'): void
}>()

const { t } = useI18n()
const teamWorkspace = useTeamWorkspaceStore()
const conflict = computed(() => teamWorkspace.conflict)
const busy = ref(false)

function handleVisibility(value: boolean) {
  if (!value) emit('draft-kept')
  emit('update:modelValue', value)
}

async function run(action: () => Promise<void>) {
  busy.value = true
  try {
    await action()
    emit('update:modelValue', false)
  } catch (error: any) {
    notificationService.error(error?.message || t('common.operationFailed'))
  } finally {
    busy.value = false
  }
}

function keepDraft() {
  emit('draft-kept')
  emit('update:modelValue', false)
}

async function reloadLatest() {
  await run(async () => {
    await teamWorkspace.resolveConflictReload()
  })
}

async function saveAsNew() {
  await run(async () => {
    await teamWorkspace.resolveConflictSaveAsNew()
  })
}
</script>

<style scoped>
.team-conflict { display: grid; gap: var(--app-space-3); }
.team-conflict-item { display: grid; gap: 4px; padding: var(--app-space-3); border: 1px solid var(--app-border-soft); border-radius: var(--app-radius-md); background: var(--app-surface-muted); font-size: var(--app-font-sm); }
.team-conflict-item span { color: var(--app-text-muted); }
.team-conflict-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); flex-wrap: wrap; }
</style>
