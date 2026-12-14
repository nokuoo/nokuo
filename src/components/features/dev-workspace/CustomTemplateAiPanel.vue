<template>
  <section class="template-ai">
    <div class="ai-heading">
      <strong><Sparkles :size="15" />{{ t('devWorkspace.customTemplate.ai.title') }}</strong>
      <button v-if="canUseAi" class="example" type="button" :disabled="busy" @click="request = t('devWorkspace.customTemplate.ai.example')">
        {{ t('devWorkspace.customTemplate.ai.useExample') }}
      </button>
    </div>
    <template v-if="canUseAi">
      <div class="ai-input">
        <Input
          v-model="request"
          :aria-label="t('devWorkspace.customTemplate.ai.title')"
          :placeholder="t('devWorkspace.customTemplate.ai.placeholder')"
          :disabled="busy" maxlength="500"
        />
        <AppButton variant="primary" size="sm" :disabled="!request.trim() || busy" @click="generate">
          {{ t(busy ? 'devWorkspace.customTemplate.ai.busy' : 'devWorkspace.customTemplate.ai.generate') }}
        </AppButton>
      </div>
      <p>{{ t('devWorkspace.customTemplate.ai.hint', { model: defaultProvider?.name }) }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-if="draft" class="ai-result" aria-live="polite">
        <strong>{{ draft.name }} · {{ t('devWorkspace.customTemplate.formTypes.' + draft.formType) }}</strong>
        <p v-if="draft.description">{{ draft.description }}</p>
        <ul>
          <li v-for="field in draft.fields" :key="field.key" :title="field.key">
            <LockKeyhole v-if="field.secret" :size="12" :aria-label="t('devWorkspace.customTemplate.secret')" />
            {{ field.label }}{{ field.required ? ' *' : '' }}
          </li>
        </ul>
        <div class="ai-actions">
          <AppButton variant="ghost" size="sm" @click="draft = null">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="secondary" size="sm" @click="apply">
            {{ t(hasInput ? 'devWorkspace.customTemplate.ai.replace' : 'devWorkspace.customTemplate.ai.apply') }}
          </AppButton>
        </div>
      </div>
    </template>
    <p v-else>{{ t('devWorkspace.customTemplate.ai.setup') }}</p>
  </section>
  <AiActionConfirmDialog
    v-model="confirmOpen"
    :raw-payload="request.trim()"
    :title="t('devWorkspace.customTemplate.ai.title')"
    :is-team-context="isTeamContext"
    :busy="busy"
    :error="error"
    @confirm="execute"
  />
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { LockKeyhole, Sparkles } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import { Input } from '@/components/ui/input'
import AiActionConfirmDialog from '../settings/AiActionConfirmDialog.vue'
import { useAiProviders, type DirectAiExecutionPayload } from '../settings/useAiProviders'
import { generateTemplateSuggestion, type TemplateSuggestion } from './custom-template-ai'

defineProps<{ hasInput: boolean; isTeamContext: boolean }>()
const emit = defineEmits<{ (event: 'apply', draft: TemplateSuggestion): void }>()
const { t, locale } = useI18n()
const { canUseAi, defaultProvider, runAiOrConfirm } = useAiProviders()
const request = ref('')
const busy = ref(false)
const error = ref('')
const confirmOpen = ref(false)
const draft = ref<TemplateSuggestion | null>(null)

watch(request, () => {
  draft.value = null
  error.value = ''
})

function generate() {
  if (!canUseAi.value || !request.value.trim() || busy.value) return
  draft.value = null
  error.value = ''
  runAiOrConfirm(request.value.trim(), () => { confirmOpen.value = true }, execute)
}

async function execute(payload: DirectAiExecutionPayload) {
  if (!canUseAi.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    draft.value = await generateTemplateSuggestion(payload, locale.value, t('devWorkspace.customTemplate.ai.provider'))
    confirmOpen.value = false
  } catch {
    error.value = t('devWorkspace.customTemplate.ai.failed')
  } finally {
    busy.value = false
  }
}

function apply() {
  if (!draft.value) return
  emit('apply', draft.value)
  draft.value = null
}
</script>

<style scoped>
.template-ai, .ai-result { display: grid; gap: 8px; min-width: 0; padding: 12px; border: 1px solid var(--workspace-accent-line); border-radius: var(--app-radius-lg); background: var(--workspace-accent-soft); }
.ai-heading, .ai-actions, .ai-heading strong, li { display: flex; align-items: center; gap: 6px; }
.ai-heading { justify-content: space-between; flex-wrap: wrap; color: var(--workspace-accent-ink); }
.example { color: inherit; font-size: var(--app-font-sm); cursor: pointer; background: none; border: 0; }
.example:hover { text-decoration: underline; }
.ai-input { display: grid; align-items: center; gap: 8px; grid-template-columns: minmax(0, 1fr) auto; }
p { margin: 0; color: var(--workspace-muted); font-size: var(--app-font-sm); line-height: 1.5; }
p[role="alert"] { color: var(--app-danger); }
.ai-result { background: var(--app-surface); overflow-wrap: anywhere; }
ul { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; }
li { background: var(--workspace-sidebar); color: var(--workspace-ink); padding: 4px 8px; font-size: var(--app-font-sm); border-radius: var(--app-radius-sm); }
li svg { color: var(--workspace-accent-ink); flex: none; }
.ai-actions { justify-content: flex-end; }
</style>
