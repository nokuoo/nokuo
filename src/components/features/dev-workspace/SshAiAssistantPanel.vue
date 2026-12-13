<template>
  <section class="ssh-ai-panel">
    <div v-if="!canUseAi" class="ssh-ai-setup-prompt">
      <div class="ssh-ai-setup-prompt__copy">
        <Sparkles :size="15" class="ssh-ai-setup-prompt__icon" />
        <div>
          <strong>{{ t('devWorkspace.sshTerminal.ai.toggleBtn') }}</strong>
          <p>{{ t('aiAssistant.sceneHints.ssh') }}</p>
        </div>
      </div>
      <AppButton variant="primary" size="sm" @click="openAiSettings">
        <Sparkles :size="13" />
        {{ t('aiAssistant.configureShortBtn') }}
      </AppButton>
    </div>

    <template v-else>
    <div class="ssh-ai-header">
      <div class="ssh-ai-tabs">
        <button
          type="button"
          class="ssh-ai-tab"
          :class="{ active: mode === 'command' }"
          @click="mode = 'command'"
        >
          <Terminal :size="13" />
          {{ t('devWorkspace.sshTerminal.ai.commandTab') }}
        </button>
        <button
          type="button"
          class="ssh-ai-tab"
          :class="{ active: mode === 'diagnose' }"
          @click="mode = 'diagnose'"
        >
          <Sparkles :size="13" />
          {{ t('devWorkspace.sshTerminal.ai.diagnoseTab') }}
        </button>
      </div>
      <span class="ssh-ai-safety-note">{{ t('devWorkspace.sshTerminal.ai.neverAutoExecuteHint') }}</span>
    </div>

    <div v-if="mode === 'command'" class="ssh-ai-body">
      <div class="ssh-ai-input-row">
        <input
          v-model="intentPrompt"
          type="text"
          class="ssh-ai-input"
          :placeholder="t('devWorkspace.sshTerminal.ai.commandPlaceholder')"
          @keydown.enter.prevent="openConfirmForCommand"
        />
        <AppButton
          variant="primary"
          size="sm"
          :disabled="!intentPrompt.trim() || busy"
          @click="openConfirmForCommand"
        >
          <Loader2 v-if="busy" :size="13" class="ssh-ai-spin" />
          <Sparkles v-else :size="13" />
          {{ t('devWorkspace.sshTerminal.ai.generateBtn') }}
        </AppButton>
      </div>

      <div v-if="commandResult" class="ssh-ai-result">
        <div class="ssh-ai-result__head">
          <span class="ssh-risk-badge" :class="`is-${commandResult.riskLevel}`">
            {{ t(`devWorkspace.sshTerminal.ai.risk.${commandResult.riskLevel}`) }}
          </span>
          <span class="ssh-ai-result__explain">{{ commandResult.explanation }}</span>
        </div>
        <div class="ssh-ai-cmd-row">
          <input v-model="editableCommand" type="text" class="ssh-ai-cmd-input" />
          <AppButton variant="secondary" size="sm" @click="copyText(editableCommand)">
            <Copy :size="13" />
            {{ t('common.copy') }}
          </AppButton>
          <AppButton
            variant="primary"
            size="sm"
            :disabled="!connected || !editableCommand.trim()"
            @click="emit('insertCommand', editableCommand)"
          >
            {{ t('devWorkspace.sshTerminal.ai.insertBtn') }}
          </AppButton>
        </div>
      </div>
    </div>

    <div v-else class="ssh-ai-body">
      <div class="ssh-ai-input-row">
        <input
          v-model="diagnoseQuestion"
          type="text"
          class="ssh-ai-input"
          :placeholder="t('devWorkspace.sshTerminal.ai.diagnosePlaceholder')"
        />
        <AppButton
          variant="primary"
          size="sm"
          :disabled="!hasExcerpt || busy"
          @click="openConfirmForDiagnose"
        >
          <Loader2 v-if="busy" :size="13" class="ssh-ai-spin" />
          <Sparkles v-else :size="13" />
          {{ hasSelection ? t('devWorkspace.sshTerminal.ai.diagnoseSelectionBtn') : t('devWorkspace.sshTerminal.ai.diagnoseRecentBtn') }}
        </AppButton>
      </div>

      <div v-if="diagnoseResult" class="ssh-ai-result">
        <strong class="ssh-ai-summary">{{ diagnoseResult.summary }}</strong>
        <p class="ssh-ai-cause">{{ diagnoseResult.probableCause }}</p>
        <div v-for="(s, idx) in diagnoseResult.suggestions" :key="idx" class="ssh-ai-suggestion-row">
          <div class="ssh-ai-suggestion-meta">
            <span class="ssh-risk-badge" :class="`is-${s.riskLevel}`">
              {{ t(`devWorkspace.sshTerminal.ai.risk.${s.riskLevel}`) }}
            </span>
            <code>{{ s.command }}</code>
          </div>
          <div class="ssh-ai-suggestion-actions">
            <span class="ssh-ai-suggestion-desc">{{ s.explanation }}</span>
            <AppButton
              variant="secondary"
              size="sm"
              :disabled="!connected"
              @click="emit('insertCommand', s.command)"
            >
              {{ t('devWorkspace.sshTerminal.ai.insertBtn') }}
            </AppButton>
          </div>
        </div>
      </div>
    </div>
    </template>

    <AiActionConfirmDialog
      v-model="confirmOpen"
      :raw-payload="confirmRawPayload"
      :title="mode === 'command' ? t('devWorkspace.sshTerminal.ai.confirmCommandTitle') : t('devWorkspace.sshTerminal.ai.confirmDiagnoseTitle')"
      :busy="busy"
      :error="aiError"
      @confirm="executeAiAction"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Loader2, Sparkles, Terminal } from 'lucide-vue-next'
import AppButton from '@/components/ui/button/AppButton.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { notificationService } from '@/services/notification-service'
import { clipboardService } from '@/services/clipboard-service'
import {
  diagnoseSshOutputWithAi,
  generateSshCommandWithAi,
  stripAnsiSequences,
  type SshAiCommandSuggestion,
  type SshAiDiagnosticOutput,
} from './ssh-ai-assistant'

const props = defineProps<{
  connected: boolean
  serverContext: string
  getSelectionText: () => string
  recentOutput: string
}>()

const emit = defineEmits<{
  (e: 'insertCommand', command: string): void
}>()

const { t } = useI18n()
const { canUseAi, openAiSettings, runAiOrConfirm } = useAiProviders()

const mode = ref<'command' | 'diagnose'>('command')
const intentPrompt = ref('')
const diagnoseQuestion = ref('')
const editableCommand = ref('')
const commandResult = ref<SshAiCommandSuggestion | null>(null)
const diagnoseResult = ref<SshAiDiagnosticOutput | null>(null)

const confirmOpen = ref(false)
const confirmRawPayload = ref('')
const activeSelectionExcerpt = ref('')
const busy = ref(false)
const aiError = ref('')

const hasSelection = computed(() => Boolean(props.getSelectionText().trim()))
const hasExcerpt = computed(() => Boolean(props.getSelectionText().trim() || stripAnsiSequences(props.recentOutput)))

function openConfirmForCommand() {
  if (!intentPrompt.value.trim()) return
  aiError.value = ''
  confirmRawPayload.value = props.serverContext
    ? `Server context: ${props.serverContext}\nRequest: ${intentPrompt.value.trim()}`
    : intentPrompt.value.trim()
  runAiOrConfirm(confirmRawPayload.value, () => { confirmOpen.value = true }, executeAiAction)
}

function openConfirmForDiagnose() {
  const selected = props.getSelectionText().trim()
  const rawExcerpt = selected || props.recentOutput.slice(-6000)
  const clean = stripAnsiSequences(rawExcerpt)
  if (!clean) return
  aiError.value = ''
  activeSelectionExcerpt.value = clean
  confirmRawPayload.value = diagnoseQuestion.value.trim()
    ? `Question: ${diagnoseQuestion.value.trim()}\n\nTerminal output:\n${clean}`
    : `Terminal output:\n${clean}`
  runAiOrConfirm(confirmRawPayload.value, () => { confirmOpen.value = true }, executeAiAction)
}

async function executeAiAction(payload: AiConfirmPayload) {
  aiError.value = ''
  busy.value = true
  try {
    if (mode.value === 'command') {
      const res = await generateSshCommandWithAi({
        intentPrompt: intentPrompt.value.trim(),
        serverContext: props.serverContext,
        provider: payload.provider,
        apiKey: payload.apiKey,
        preparedRedaction: payload.redaction,
      })
      commandResult.value = res
      editableCommand.value = res.command
    } else {
      diagnoseResult.value = await diagnoseSshOutputWithAi({
        terminalExcerpt: activeSelectionExcerpt.value,
        userQuestion: diagnoseQuestion.value.trim(),
        provider: payload.provider,
        apiKey: payload.apiKey,
        preparedRedaction: payload.redaction,
      })
    }
    confirmOpen.value = false
  } catch (err) {
    aiError.value = err instanceof Error ? err.message : String(err)
    if (!confirmOpen.value) {
      notificationService.error(aiError.value)
    }
  } finally {
    busy.value = false
  }
}

async function copyText(text: string) {
  if (!text) return
  try {
    await clipboardService.writeText(text)
    notificationService.success(t('common.copied'))
  } catch {
    // ignore clipboard restrictions
  }
}
</script>

<style scoped>
.ssh-ai-panel {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-surface) 90%, var(--app-surface-muted));
}

.ssh-ai-setup-prompt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.ssh-ai-setup-prompt__copy {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.ssh-ai-setup-prompt__icon {
  color: var(--app-accent);
  flex-shrink: 0;
  margin-top: 2px;
}

.ssh-ai-setup-prompt__copy strong {
  font-size: var(--app-font-sm);
  color: var(--app-text-primary);
}

.ssh-ai-setup-prompt__copy p {
  margin: 2px 0 0;
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
}

.ssh-ai-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.ssh-ai-tabs {
  display: inline-flex;
  gap: 4px;
}

.ssh-ai-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--app-radius-pill);
  background: transparent;
  color: var(--app-text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.ssh-ai-tab.active {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.ssh-ai-safety-note {
  font-size: 11px;
  color: var(--app-text-muted);
}

.ssh-ai-body {
  display: grid;
  gap: 8px;
}

.ssh-ai-input-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
}

.ssh-ai-input,
.ssh-ai-cmd-input {
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font-size: 12px;
}

.ssh-ai-cmd-input {
  font-family: var(--app-font-mono, ui-monospace, monospace);
}

.ssh-ai-result {
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
}

.ssh-ai-result__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.ssh-ai-result__explain,
.ssh-ai-cause,
.ssh-ai-suggestion-desc {
  margin: 0;
  font-size: 12px;
  color: var(--app-text-secondary);
}

.ssh-ai-summary {
  font-size: 12px;
  color: var(--app-text-primary);
}

.ssh-ai-cmd-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 6px;
}

.ssh-risk-badge {
  padding: 1px 7px;
  border-radius: var(--app-radius-pill);
  font-size: 11px;
  font-weight: 600;
}

.ssh-risk-badge.is-read-only {
  background: var(--app-success-soft);
  color: var(--app-success);
}

.ssh-risk-badge.is-mutating {
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.ssh-risk-badge.is-destructive {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.ssh-ai-spin {
  animation: ssh-ai-spin 1s linear infinite;
}

@keyframes ssh-ai-spin {
  to {
    transform: rotate(360deg);
  }
}

.ssh-ai-suggestion-row {
  display: grid;
  gap: 4px;
  padding-top: 6px;
  border-top: 1px solid var(--app-border-soft);
}

.ssh-ai-suggestion-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.ssh-ai-suggestion-meta code {
  font-family: var(--app-font-mono, ui-monospace, monospace);
  font-size: 12px;
}

.ssh-ai-suggestion-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

@media (max-width: 640px) {
  .ssh-ai-input-row,
  .ssh-ai-cmd-row {
    grid-template-columns: 1fr;
  }

  .ssh-ai-suggestion-actions {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
