<template>
  <AppDialog
    :model-value="modelValue"
    :title="t('devWorkspace.sshTerminal.title', { name: item?.name || '' })"
    :description="connectionDescription"
    placement="right"
    width="min(980px, calc(100vw - 24px))"
    :close-on-outside="false"
    @update:model-value="handleOpenChange"
  >
    <section class="ssh-terminal-drawer">
      <div class="ssh-terminal-toolbar">
        <div class="ssh-terminal-endpoint">
          <span class="ssh-terminal-status" :class="`is-${status}`">
            <span class="ssh-terminal-status-dot" />
            {{ statusLabel }}
          </span>
          <span class="ssh-terminal-address">{{ endpoint }}</span>
        </div>
        <div class="ssh-terminal-toolbar-actions">
          <AppButton
            variant="secondary"
            size="sm"
            @click="aiPanelOpen = !aiPanelOpen"
          >
            <Sparkles :size="14" />
            {{ t('devWorkspace.sshTerminal.ai.toggleBtn') }}
            <span v-if="!canUseAi" class="ssh-ai-setup-tag">{{ t('aiAssistant.unconfiguredTag') }}</span>
          </AppButton>
          <AppButton
            v-if="status === 'connected' || status === 'connecting'"
          variant="danger"
          size="sm"
          :disabled="status === 'connecting'"
          @click="disconnect"
        >
          <LoaderCircle v-if="status === 'connecting'" :size="14" class="is-spinning" />
          <Square v-else :size="14" />
          {{ status === 'connecting' ? t('devWorkspace.sshTerminal.status.connecting') : t('devWorkspace.sshTerminal.disconnect') }}
        </AppButton>
        <AppButton
          v-else
          variant="primary"
          size="sm"
          :disabled="!canConnect"
          @click="connect"
        >
          <Terminal :size="14" />
          {{ t('devWorkspace.sshTerminal.connect') }}
        </AppButton>
        </div>
      </div>

      <SshAiAssistantPanel
        v-if="aiPanelOpen"
        :connected="status === 'connected'"
        :server-context="serverAiContext"
        :get-selection-text="getTerminalSelection"
        :recent-output="terminalOutputBuffer"
        @insert-command="insertAiCommandIntoTerminal"
      />

      <AppAlert
        v-if="!canConnect && status === 'idle'"
        type="warning"
        :title="t('devWorkspace.sshTerminal.missingCredentials')"
      />

      <div v-if="authType === 'key'" class="ssh-terminal-key-passphrase">
        <label for="ssh-key-passphrase">{{ t('devWorkspace.sshTerminal.keyPassphrase') }}</label>
        <AppInput
          id="ssh-key-passphrase"
          v-model="keyPassphrase"
          type="password"
          :placeholder="t('devWorkspace.sshTerminal.keyPassphraseHint')"
          autocomplete="off"
        />
      </div>

      <AppAlert v-if="errorMessage" type="error" :title="t('devWorkspace.sshTerminal.connectionFailed')">
        {{ errorMessage }}
      </AppAlert>

      <div v-if="hostKeyPrompt" class="ssh-host-key-prompt" role="alertdialog" aria-live="assertive">
        <div class="ssh-host-key-copy">
          <strong>
            {{ hostKeyPrompt.previousFingerprint
              ? t('devWorkspace.sshTerminal.hostKeyChanged')
              : t('devWorkspace.sshTerminal.hostKeyFirstUse') }}
          </strong>
          <span>{{ t('devWorkspace.sshTerminal.hostKeyConfirmHint') }}</span>
          <code v-if="hostKeyPrompt.previousFingerprint">
            {{ t('devWorkspace.sshTerminal.previousFingerprint') }}：{{ hostKeyPrompt.previousFingerprint }}
          </code>
          <code>{{ t('devWorkspace.sshTerminal.fingerprint') }}：{{ hostKeyPrompt.fingerprint }}</code>
        </div>
        <div class="ssh-host-key-actions">
          <AppButton variant="ghost" size="sm" @click="confirmHostKey(false)">
            {{ t('devWorkspace.sshTerminal.rejectHostKey') }}
          </AppButton>
          <AppButton variant="primary" size="sm" @click="confirmHostKey(true)">
            {{ hostKeyPrompt.previousFingerprint
              ? t('devWorkspace.sshTerminal.updateTrustedKey')
              : t('devWorkspace.sshTerminal.trustHostKey') }}
          </AppButton>
        </div>
      </div>

      <div ref="terminalElement" class="ssh-terminal-view" :aria-label="t('devWorkspace.sshTerminal.terminalLabel')" />
      <p class="ssh-terminal-hint">{{ t('devWorkspace.sshTerminal.terminalHint') }}</p>
    </section>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal as XtermTerminal } from '@xterm/xterm'
import { LoaderCircle, Sparkles, Square, Terminal } from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppInput from '@/components/ui/input/Input.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import SshAiAssistantPanel from './SshAiAssistantPanel.vue'
import { sanitizeTerminalCommandForDraft } from './ssh-ai-assistant'
import { host } from '@/platform/host'
import type { ConfigItem } from '@/stores/devWorkspace'
import { t } from '@/i18n'
import '@xterm/xterm/css/xterm.css'

type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

interface TerminalStatusPayload {
  sessionId: string
  status: Exclude<ConnectionStatus, 'idle'>
  message?: string | null
}

interface TerminalOutputPayload {
  sessionId: string
  data: number[]
}

interface HostKeyPromptPayload {
  sessionId: string
  fingerprint: string
  previousFingerprint: string | null
}

const props = defineProps<{
  modelValue: boolean
  item: ConfigItem | null
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

const terminalElement = ref<HTMLElement | null>(null)
const status = ref<ConnectionStatus>('idle')
const errorMessage = ref('')
const keyPassphrase = ref('')
const sessionId = ref('')
const hostKeyPrompt = ref<HostKeyPromptPayload | null>(null)
const { canUseAi } = useAiProviders()
const aiPanelOpen = ref(false)
const terminalOutputBuffer = ref('')
const outputDecoder = new TextDecoder('utf-8', { fatal: false })

let terminal: XtermTerminal | null = null
let fitAddon: FitAddon | null = null
let inputDisposable: { dispose: () => void } | null = null
let resizeObserver: ResizeObserver | null = null
let unlisteners: UnlistenFn[] = []

const authType = computed(() => String(props.item?.fields.authType || 'password'))
const hostName = computed(() => String(props.item?.fields.host || ''))
const username = computed(() => String(props.item?.fields.username || ''))
const port = computed(() => Math.trunc(Number(props.item?.fields.port) || 22))
const endpoint = computed(() => `${username.value ? `${username.value}@` : ''}${hostName.value}${port.value === 22 ? '' : `:${port.value}`}`)
const connectionDescription = computed(() => statusLabel.value)
const statusLabel = computed(() => t(`devWorkspace.sshTerminal.status.${status.value}`))
const serverAiContext = computed(() =>
  props.item ? `${props.item.name} (${props.item.environment || 'other'})` : '',
)
const canConnect = computed(() => (
  Boolean(props.item)
  && Boolean(hostName.value.trim())
  && Boolean(username.value.trim())
  && port.value >= 1
  && port.value <= 65535
  && (authType.value === 'password'
    ? Boolean(props.item?.fields.password)
    : authType.value === 'key' && Boolean(props.item?.fields.privateKey))
))

watch(() => props.modelValue, async (isOpen) => {
  if (isOpen) {
    await nextTick()
    initializeTerminal()
    return
  }
  await cleanupSession()
}, { flush: 'post' })

watch(() => props.item?.id, async (itemId, previousId) => {
  if (itemId && previousId && itemId !== previousId && props.modelValue) {
    await cleanupSession()
    await nextTick()
    initializeTerminal()
  }
})

onBeforeUnmount(() => {
  void cleanupSession()
})

function initializeTerminal() {
  if (!terminalElement.value || terminal) return

  terminal = new XtermTerminal({
    cursorBlink: true,
    convertEol: false,
    scrollback: 5000,
    fontSize: 13,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    theme: {
      background: '#10151c',
      foreground: '#e6edf3',
      cursor: '#a7c7ff',
      selectionBackground: '#36516f',
    },
    disableStdin: true,
  })
  fitAddon = new FitAddon()
  terminal.loadAddon(fitAddon)
  terminal.open(terminalElement.value)
  fitTerminal()

  inputDisposable = terminal.onData((data) => {
    if (status.value !== 'connected' || !sessionId.value) return
    void invoke('ssh_send_input', { sessionId: sessionId.value, data }).catch(handleInvokeError)
  })

  resizeObserver = new ResizeObserver(fitTerminal)
  resizeObserver.observe(terminalElement.value)
  window.addEventListener('resize', fitTerminal)
}

function fitTerminal() {
  try {
    fitAddon?.fit()
  } catch {
    return
  }

  if (status.value === 'connected' && sessionId.value && terminal) {
    void invoke('ssh_resize_terminal', {
      sessionId: sessionId.value,
      cols: terminal.cols,
      rows: terminal.rows,
    }).catch(handleInvokeError)
  }
}

async function connect() {
  if (!props.item || status.value === 'connecting' || status.value === 'connected') return
  if (!host.runtime.hasNativeHost) {
    errorMessage.value = t('devWorkspace.sshTerminal.nativeOnly')
    status.value = 'error'
    return
  }
  if (!canConnect.value) {
    errorMessage.value = t('devWorkspace.sshTerminal.missingCredentials')
    status.value = 'error'
    return
  }

  initializeTerminal()
  if (!terminal) {
    errorMessage.value = t('devWorkspace.sshTerminal.terminalUnavailable')
    status.value = 'error'
    return
  }

  errorMessage.value = ''
  hostKeyPrompt.value = null
  const previousSessionId = sessionId.value
  if (previousSessionId) {
    try {
      await invoke('ssh_close_session', { sessionId: previousSessionId })
    } catch {
      // A previous connection may already have ended.
    }
  }
  await removeListeners()
  status.value = 'connecting'
  const currentSessionId = crypto.randomUUID()
  sessionId.value = currentSessionId
  const attemptUnlisteners: UnlistenFn[] = []

  try {
    attemptUnlisteners.push(await listen<TerminalStatusPayload>('ssh-terminal-status', ({ payload }) => {
        if (payload.sessionId !== sessionId.value) return
        status.value = payload.status
        if (payload.status === 'connected') {
          errorMessage.value = ''
          hostKeyPrompt.value = null
          if (terminal) terminal.options.disableStdin = false
          terminal?.focus()
        } else if (payload.status === 'error') {
          errorMessage.value = payload.message || t('devWorkspace.sshTerminal.connectionFailed')
          if (terminal) terminal.options.disableStdin = true
        } else if (payload.status === 'disconnected' && terminal) {
          terminal.options.disableStdin = true
        }
      }))
    attemptUnlisteners.push(await listen<TerminalOutputPayload>('ssh-terminal-output', ({ payload }) => {
        if (payload.sessionId !== sessionId.value) return
        const bytes = Uint8Array.from(payload.data)
        terminal?.write(bytes)
        const chunk = outputDecoder.decode(bytes, { stream: true })
        if (chunk) {
          const combined = terminalOutputBuffer.value + chunk
          terminalOutputBuffer.value = combined.length > 16384 ? combined.slice(-16384) : combined
        }
      }))
    attemptUnlisteners.push(await listen<HostKeyPromptPayload>('ssh-host-key-prompt', ({ payload }) => {
        if (payload.sessionId === sessionId.value) hostKeyPrompt.value = payload
      }))

    if (sessionId.value !== currentSessionId || !props.modelValue) {
      await disposeListeners(attemptUnlisteners)
      return
    }
    unlisteners = attemptUnlisteners

    const fields = props.item.fields
    await invoke('ssh_start_session', {
      request: {
        sessionId: currentSessionId,
        host: hostName.value.trim(),
        port: port.value,
        username: username.value.trim(),
        authType: authType.value,
        password: authType.value === 'password' ? String(fields.password || '') : null,
        privateKey: authType.value === 'key' ? String(fields.privateKey || '') : null,
        privateKeyPassphrase: authType.value === 'key' ? keyPassphrase.value || null : null,
        initialCols: terminal.cols,
        initialRows: terminal.rows,
      },
    })
    if (sessionId.value !== currentSessionId || !props.modelValue) {
      await invoke('ssh_close_session', { sessionId: currentSessionId }).catch(() => undefined)
      await disposeListeners(attemptUnlisteners)
      if (unlisteners === attemptUnlisteners) unlisteners = []
    }
  } catch (error) {
    if (sessionId.value === currentSessionId) {
      errorMessage.value = getErrorMessage(error)
      status.value = 'error'
      if (terminal) terminal.options.disableStdin = true
      sessionId.value = ''
    }
    await disposeListeners(attemptUnlisteners)
    if (unlisteners === attemptUnlisteners) unlisteners = []
  }
}

async function confirmHostKey(accepted: boolean) {
  const currentSessionId = sessionId.value
  if (!currentSessionId || !hostKeyPrompt.value) return
  hostKeyPrompt.value = null
  try {
    await invoke('ssh_confirm_host_key', { sessionId: currentSessionId, accepted })
  } catch (error) {
    handleInvokeError(error)
  }
}

async function disconnect() {
  const currentSessionId = sessionId.value
  if (!currentSessionId) return
  status.value = 'disconnected'
  hostKeyPrompt.value = null
  if (terminal) terminal.options.disableStdin = true
  try {
    await invoke('ssh_close_session', { sessionId: currentSessionId })
  } catch (error) {
    handleInvokeError(error)
  }
}

async function handleOpenChange(open: boolean) {
  if (!open) await cleanupSession()
  emit('update:modelValue', open)
}

async function cleanupSession() {
  const currentSessionId = sessionId.value
  sessionId.value = ''
  hostKeyPrompt.value = null
  keyPassphrase.value = ''
  status.value = 'idle'
  errorMessage.value = ''
  aiPanelOpen.value = false
  terminalOutputBuffer.value = ''

  if (currentSessionId && host.runtime.hasNativeHost) {
    try {
      await invoke('ssh_close_session', { sessionId: currentSessionId })
    } catch {
      // Drawer cleanup should finish even if the native session already ended.
    }
  }
  await removeListeners()
  resizeObserver?.disconnect()
  resizeObserver = null
  window.removeEventListener('resize', fitTerminal)
  inputDisposable?.dispose()
  inputDisposable = null
  terminal?.dispose()
  terminal = null
  fitAddon = null
}

async function removeListeners() {
  const listeners = unlisteners
  unlisteners = []
  await disposeListeners(listeners)
}

async function disposeListeners(listeners: UnlistenFn[]) {
  await Promise.all(listeners.map((unlisten) => unlisten()))
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function handleInvokeError(error: unknown) {
  errorMessage.value = getErrorMessage(error)
  status.value = 'error'
  if (terminal) terminal.options.disableStdin = true
}

function getTerminalSelection() {
  return terminal?.getSelection() ?? ''
}

function insertAiCommandIntoTerminal(rawCommand: string) {
  if (status.value !== 'connected' || !sessionId.value) return
  const draft = sanitizeTerminalCommandForDraft(rawCommand)
  if (!draft) return
  void invoke('ssh_send_input', { sessionId: sessionId.value, data: draft }).catch(handleInvokeError)
  terminal?.focus()
}
</script>

<style scoped>
.ssh-terminal-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 12px;
}

.ssh-terminal-toolbar,
.ssh-terminal-toolbar-actions,
.ssh-terminal-endpoint,
.ssh-host-key-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ssh-terminal-toolbar {
  justify-content: space-between;
  flex: 0 0 auto;
}

.ssh-terminal-endpoint {
  min-width: 0;
}

.ssh-terminal-address {
  overflow: hidden;
  color: var(--app-text-secondary);
  font-family: var(--app-font-mono, ui-monospace, monospace);
  font-size: var(--app-font-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ssh-terminal-status {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 6px;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
  font-weight: 600;
}

.ssh-terminal-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.ssh-ai-setup-tag {
  margin-left: 4px;
  padding: 1px 5px;
  border-radius: var(--app-radius-pill);
  background: var(--app-bg-muted);
  color: var(--app-text-muted);
  font-size: 10px;
}

.ssh-terminal-status.is-connected { color: var(--app-success, #3cb179); }
.ssh-terminal-status.is-connecting { color: var(--app-warning, #d49d39); }
.ssh-terminal-status.is-error { color: var(--app-danger, #d95757); }

.ssh-terminal-key-passphrase {
  display: grid;
  grid-template-columns: minmax(120px, 180px) minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  flex: 0 0 auto;
  color: var(--app-text-secondary);
  font-size: var(--app-font-sm);
}

.ssh-host-key-prompt {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 12px;
  border: 1px solid var(--app-warning, #d49d39);
  border-radius: var(--app-radius-md);
  background: color-mix(in srgb, var(--app-warning, #d49d39) 8%, var(--app-surface));
}

.ssh-host-key-copy {
  display: grid;
  min-width: 0;
  gap: 5px;
  color: var(--app-text-secondary);
  font-size: var(--app-font-xs);
}

.ssh-host-key-copy strong { color: var(--app-text-primary); }
.ssh-host-key-copy code {
  overflow-wrap: anywhere;
  color: var(--app-text-primary);
  font-family: var(--app-font-mono, ui-monospace, monospace);
}

.ssh-host-key-actions { flex: 0 0 auto; }

.ssh-terminal-view {
  flex: 1 1 auto;
  min-height: 220px;
  overflow: hidden;
  padding: 8px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: #10151c;
}

.ssh-terminal-view :deep(.xterm) {
  height: 100%;
}

.ssh-terminal-hint {
  flex: 0 0 auto;
  margin: 0;
  color: var(--app-text-muted);
  font-size: var(--app-font-xs);
}

.is-spinning { animation: ssh-spin 1s linear infinite; }

@keyframes ssh-spin { to { transform: rotate(360deg); } }

@media (max-width: 700px) {
  .ssh-terminal-key-passphrase { grid-template-columns: 1fr; gap: 6px; }
  .ssh-host-key-prompt { align-items: stretch; flex-direction: column; }
  .ssh-host-key-actions { justify-content: flex-end; }
}
</style>
