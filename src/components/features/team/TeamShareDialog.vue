<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('team.shareTitle')"
    width="min(560px, calc(100vw - 32px))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="team-share">
      <template v-if="allowPickLocal && !effectiveItem && !projectSource">
        <FormField :label="t('team.pickLocalItem')" orientation="vertical">
          <AppSelect v-model="pickedItemId" :options="localItemOptions" :placeholder="t('team.noLocalItems')" />
        </FormField>
      </template>

      <template v-if="projectSource">
        <div class="team-share-summary">
          <div class="team-share-row"><span>{{ t('team.projectLabel') }}</span><strong>{{ projectSource.project.name }}</strong></div>
          <div v-for="(count, category) in previewCounts.byCategory" :key="category" class="team-share-row">
            <span>{{ categoryLabel(String(category)) }}</span><strong>{{ count }}</strong>
          </div>
          <div class="team-share-row team-share-row--total"><span>{{ t('team.summaryTotal') }}</span><strong>{{ previewCounts.total }}</strong></div>
          <div class="team-share-row"><span>{{ t('team.summarySensitiveItems') }}</span><strong>{{ previewCounts.sensitiveItems }}</strong></div>
          <div class="team-share-row"><span>{{ t('team.summaryTemplates') }}</span><strong>{{ previewCounts.templates }}</strong></div>
        </div>
        <FormField :label="t('team.targetProjectName')" orientation="vertical">
          <Input v-model="targetProjectName" maxlength="80" />
        </FormField>
        <p v-if="duplicateProjectName" class="team-dialog-error">{{ t('team.projectNameDuplicated') }}</p>
      </template>

      <template v-else-if="effectiveItem">
        <div class="team-share-summary">
          <div class="team-share-row"><span>{{ t('team.itemLabel') }}</span><strong>{{ effectiveItem.name }}</strong></div>
          <div class="team-share-fields-label">{{ t('team.sharedFields') }}</div>
          <div v-for="field in effectiveFields" :key="field.key" class="team-share-row">
            <span>{{ field.label }}</span>
            <strong v-if="field.secret" class="team-share-secret">{{ t('team.sensitiveField') }}</strong>
          </div>
        </div>
      </template>

      <FormField :label="t('team.targetTeam')" orientation="vertical">
        <AppSelect v-model="targetTeamId" :options="teamOptions" :placeholder="t('team.selectTeamFirst')" />
      </FormField>
      <FormField v-if="!projectSource" :label="t('team.targetPosition')" orientation="vertical">
        <AppSelect v-model="targetProjectId" :options="positionOptions" />
      </FormField>
      <p v-if="targetTeamRole === 'viewer'" class="team-dialog-error">{{ t('team.viewerCannotEdit') }}</p>
      <p class="team-dialog-hint">{{ t('team.shareWarning') }}</p>
    </div>

    <p v-if="errorMessage" class="team-dialog-error">{{ errorMessage }}</p>

    <template #footer>
      <div class="team-dialog-actions">
        <AppButton variant="secondary" :disabled="submitting" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton variant="primary" :disabled="!canConfirm || submitting" @click="confirmShare">
          {{ t('team.confirmCopy') }}
        </AppButton>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppSelect, { type AppSelectOption } from '@/components/ui/select/AppSelect.vue'
import { Input } from '@/components/ui/input'
import FormField from '@/components/ui/form/FormField.vue'
import { notificationService } from '@/services/notification-service'
import {
  prepareConfigCopy,
  prepareProjectCopy,
  summarizeConfigFields,
} from '@/services/team-sharing-service'
import { useDevWorkspaceStore, type ConfigItem, type Project } from '@/stores/devWorkspace'
import { isTeamApiError } from '@/types/team-workspace'
import { useTeamsStore } from '@/stores/teams'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { getConfigCategories, type ConfigTemplateDefinition } from '@/components/features/dev-workspace/templates'

const PUBLIC_ZONE_VALUE = '__public__'

const props = withDefaults(defineProps<{
  modelValue: boolean
  item?: ConfigItem | null
  projectSource?: { project: Project; items: ConfigItem[]; customTemplates: ConfigTemplateDefinition[] } | null
  allowPickLocal?: boolean
}>(), {
  item: null,
  projectSource: null,
  allowPickLocal: false,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'shared', teamId: string): void
}>()

const { t } = useI18n()
const teamsStore = useTeamsStore()
const teamWorkspace = useTeamWorkspaceStore()
const devWorkspace = useDevWorkspaceStore()

const pickedItemId = ref('')
const targetTeamId = ref('')
const targetProjectId = ref(PUBLIC_ZONE_VALUE)
const targetProjectName = ref('')
const operationId = ref('')
const submitting = ref(false)
const errorMessage = ref('')

const localItems = computed<ConfigItem[]>(() => {
  const data = devWorkspace.workspaceData
  if (!data) return []
  return [...data.personalItems, ...Object.values(data.projectItems).flat()]
})
const localItemOptions = computed<AppSelectOption[]>(() =>
  localItems.value.map((item) => ({ label: item.name, value: item.id })))
const pickedItem = computed(() => localItems.value.find((item) => item.id === pickedItemId.value) ?? null)
const effectiveItem = computed(() => props.item ?? pickedItem.value)
const effectiveFields = computed(() =>
  effectiveItem.value ? summarizeConfigFields(effectiveItem.value, devWorkspace.customTemplates) : [])
const categoryLabelMap = computed(() => new Map<string, string>(getConfigCategories().map((entry) => [entry.id, entry.name])))
const categoryLabel = (categoryId: string) => categoryLabelMap.value.get(categoryId) ?? categoryId

const isTargetOpenTeam = computed(() => teamWorkspace.context?.teamId === targetTeamId.value)
const targetSummary = ref<{ projects: Project[]; templates: ConfigTemplateDefinition[] } | null>(null)
const targetProjects = computed(() => (isTargetOpenTeam.value
  ? teamWorkspace.data.projects
  : (targetSummary.value?.projects ?? [])).filter((project) => !project.archived)
)
const targetTeamRole = computed(() => teamsStore.sharedTeams.find((team) => team.id === targetTeamId.value)?.role)
const teamOptions = computed<AppSelectOption[]>(() =>
  teamsStore.sharedTeams.map((team) => ({ label: team.name, value: team.id })))
const positionOptions = computed<AppSelectOption[]>(() => [
  { label: t('team.publicZone'), value: PUBLIC_ZONE_VALUE },
  ...targetProjects.value.map((project) => ({ label: project.name, value: project.id })),
])

const previewCounts = computed(() => {
  if (!props.projectSource) return { total: 0, sensitiveItems: 0, templates: 0, byCategory: {} as Record<string, number> }
  return prepareProjectCopy(props.projectSource.project, props.projectSource.items, props.projectSource.customTemplates).counts
})

const duplicateProjectName = computed(() => {
  if (!props.projectSource) return false
  const name = targetProjectName.value.trim()
  if (!name) return false
  const existing = isTargetOpenTeam.value ? teamWorkspace.data.projects : (targetSummary.value?.projects ?? [])
  return existing.some((project) => project.name === name)
})

const canConfirm = computed(() => {
  if (!targetTeamId.value || submitting.value) return false
  if (targetTeamRole.value === 'viewer') return false
  if (props.projectSource) return !duplicateProjectName.value && !!targetProjectName.value.trim()
  return !!effectiveItem.value
})

watch(targetTeamId, async (teamId) => {
  targetSummary.value = null
  if (!teamId || teamWorkspace.context?.teamId === teamId) return
  try {
    targetSummary.value = await teamWorkspace.loadTeamSummary(teamId)
  } catch {
    targetSummary.value = null
  }
})

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  void teamsStore.loadTeams()
  pickedItemId.value = ''
  targetProjectId.value = PUBLIC_ZONE_VALUE
  targetProjectName.value = props.projectSource?.project.name ?? ''
  operationId.value = crypto.randomUUID()
  errorMessage.value = ''
  targetTeamId.value = teamWorkspace.context?.teamId ?? teamsStore.sharedTeams[0]?.id ?? ''
})

async function confirmShare() {
  if (!canConfirm.value || submitting.value) return
  const teamId = targetTeamId.value
  submitting.value = true
  errorMessage.value = ''
  try {
    const existingTemplates = isTargetOpenTeam.value
      ? teamWorkspace.data.customTemplates
      : (targetSummary.value?.templates ?? [])
    const preparedRecords = props.projectSource
      ? prepareProjectCopy(props.projectSource.project, props.projectSource.items, props.projectSource.customTemplates, {
          targetProjectName: targetProjectName.value.trim(),
          existingTargetTemplates: existingTemplates,
        }).records
      : prepareConfigCopy(
          effectiveItem.value as ConfigItem,
          targetProjectId.value === PUBLIC_ZONE_VALUE ? null : targetProjectId.value,
          devWorkspace.customTemplates,
          existingTemplates,
        )

    const encrypted = await teamWorkspace.encryptBatchForTeam(teamId, preparedRecords)
    await teamWorkspace.submitBatchToTeam(teamId, operationId.value, encrypted)

    notificationService.success(t('team.shareSuccess'))
    if (isTargetOpenTeam.value) {
      await teamWorkspace.refreshChanges()
    }
    emit('update:modelValue', false)
    emit('shared', teamId)
  } catch (error: any) {
    errorMessage.value = isTeamApiError(error, 'TEAM_READ_ONLY')
      ? t('team.viewerCannotEdit')
      : (error?.message || t('team.shareFailed'))
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.team-share { display: grid; gap: var(--app-space-3); }
.team-dialog-hint { margin: 0; color: var(--app-text-muted); font-size: var(--app-font-sm); line-height: 1.6; }
.team-share-summary {
  display: grid;
  gap: var(--app-space-2);
  padding: var(--app-space-3);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-muted);
}
.team-share-row { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-3); font-size: var(--app-font-sm); }
.team-share-row span { color: var(--app-text-muted); }
.team-share-row--total { padding-top: var(--app-space-2); border-top: 1px solid var(--app-border-soft); }
.team-share-fields-label { color: var(--app-text-muted); font-size: var(--app-font-xs); font-weight: 700; }
.team-share-secret { padding: 2px 8px; border-radius: var(--app-radius-pill); background: var(--app-warning-soft, var(--app-surface-subtle)); color: var(--app-text-secondary); font-size: var(--app-font-xs); }
.team-dialog-error { margin: var(--app-space-3) 0 0; color: var(--app-danger); font-size: var(--app-font-sm); }
.team-dialog-actions { display: flex; justify-content: flex-end; gap: var(--app-space-2); }
</style>
