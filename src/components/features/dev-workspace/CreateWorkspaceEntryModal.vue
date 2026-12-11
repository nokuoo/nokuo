<template>
  <AppDialog
    :model-value="dialogVisible"
    @update:model-value="dialogVisible = $event"
    :title="dialogTitle"
    width="520px"
    :close-on-outside="false"
  >
    <div class="modal-form">
      <FormField :label="t('devWorkspace.createWorkspaceEntry.projectName')" required orientation="vertical">
        <Input v-model="projectName" :placeholder="t('devWorkspace.createWorkspaceEntry.projectNamePlaceholder')" />
      </FormField>
      <FormField :label="t('devWorkspace.createWorkspaceEntry.affiliation')" orientation="vertical">
        <Input v-model="affiliation" :placeholder="t('devWorkspace.createWorkspaceEntry.affiliationPlaceholder')" />
      </FormField>
    </div>

    <template #footer>
      <div class="modal-actions">
        <AppButton variant="secondary" @click="dialogVisible = false">{{ t('devWorkspace.createWorkspaceEntry.cancel') }}</AppButton>
        <AppButton
          variant="primary"
          :disabled="!canSubmit"
          @click="handleSubmit"
        >
          {{ submitLabel }}
        </AppButton>
      </div>
    </template>

  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Input } from '@/components/ui/input'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import FormField from '@/components/ui/form/FormField.vue'

const props = defineProps<{
  modelValue: boolean
  mode: 'project' | 'rename-project'
  initialAffiliation?: string
  initialName?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'create-project', payload: { name: string; affiliation: string }): void
  (e: 'rename-project', payload: { name: string; affiliation: string }): void
}>()

const projectName = ref('')
const affiliation = ref('')
const { t } = useI18n()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const dialogTitle = computed(() => {
  if (props.mode === 'project') return t('devWorkspace.createWorkspaceEntry.titles.project')
  return t('devWorkspace.createWorkspaceEntry.titles.renameProject')
})
const submitLabel = computed(() => {
  if (props.mode === 'project') return t('devWorkspace.createWorkspaceEntry.create')
  return t('devWorkspace.createWorkspaceEntry.save')
})
const canSubmit = computed(() => !!projectName.value.trim())

watch(
  () => [props.modelValue, props.mode, props.initialAffiliation] as const,
  ([visible]) => {
    if (!visible) {
      return
    }

    projectName.value = props.initialName || ''
    affiliation.value = props.initialAffiliation || ''
  },
  { immediate: true }
)

function handleSubmit() {
  if (props.mode === 'project') {
    const name = projectName.value.trim()
    if (!name) return
    emit('create-project', { name, affiliation: affiliation.value.trim() })
    dialogVisible.value = false
    return
  }

  const name = projectName.value.trim()
  if (!name) return
  emit('rename-project', { name, affiliation: affiliation.value.trim() })
  dialogVisible.value = false
}
</script>

<style scoped>
.modal-form {
  display: grid;
  gap: 16px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

</style>
