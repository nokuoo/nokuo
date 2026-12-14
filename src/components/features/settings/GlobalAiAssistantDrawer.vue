<template>
  <Teleport to="body" :disabled="docked">
    <div
      v-if="modelValue"
      class="ai-drawer-layer"
      :class="{ 'is-docked': docked }"
      :style="docked ? { width: dockWidth + 'px' } : undefined"
      @click.self="!docked && closeDrawer()"
    >
      <div
        v-if="docked"
        class="ai-divider"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        :aria-label="t('aiAssistant.resize')"
        :aria-valuemin="minWidth"
        :aria-valuemax="maxWidth"
        :aria-valuenow="dockWidth"
        @pointerdown="beginResize"
        @pointermove="resize"
        @lostpointercapture="endResize"
        @keydown.left.prevent="setWidth(dockWidth + 16)"
        @keydown.right.prevent="setWidth(dockWidth - 16)"
        @keydown.home.prevent="setWidth(minWidth)"
        @keydown.end.prevent="setWidth(maxWidth)"
        @dblclick="preferredWidth = 360"
      />
      <aside
        ref="panel"
        class="ai-drawer-panel"
        :role="docked ? 'complementary' : 'dialog'"
        :aria-modal="docked ? undefined : true"
        :aria-label="t('aiAssistant.title')"
      >
        <header class="ai-drawer-header">
          <div class="ai-drawer-heading">
            <h2 class="ai-drawer-title"><Sparkles :size="17" />{{ t('aiAssistant.sidebarTitle') }}</h2>
            <p v-if="canUseAi" class="ai-drawer-desc">{{ headerDescription }}</p>
          </div>
          <button
            v-if="canDock"
            type="button"
            class="ai-drawer-close ai-layout-toggle"
            :aria-label="t(docked ? 'aiAssistant.expand' : 'aiAssistant.dock')"
            :title="t(docked ? 'aiAssistant.expand' : 'aiAssistant.dock')"
            @click="expanded = !expanded"
          >
            <Maximize2 v-if="docked" :size="15" />
            <PanelRight v-else :size="16" />
          </button>
          <button
            type="button"
            class="ai-drawer-close"
            :aria-label="t('common.close')"
            @click="closeDrawer"
          >
            <X :size="16" />
          </button>
        </header>

        <div class="ai-drawer-body">
          <div class="global-ai-drawer">
      <div class="global-ai-status-bar">
        <div class="global-ai-status-left">
          <div class="global-ai-status-pill" :class="{ 'is-ready': canUseAi }">
            <span class="global-ai-status-dot" />
            <template v-if="canUseAi && defaultProvider">
              <span v-if="readyProviders.length <= 1">
                {{ t('aiAssistant.statusReady', { name: defaultProvider.name, model: defaultProvider.model }) }}
              </span>
              <select
                v-else
                class="global-ai-provider-select"
                :value="defaultProvider.id"
                :aria-label="t('aiAssistant.switchModelAria')"
                @change="handleProviderSwitch"
              >
                <option v-for="p in readyProviders" :key="p.id" :value="p.id">
                  {{ p.name }} ({{ p.model }})
                </option>
              </select>
            </template>
            <span v-else>{{ t('aiAssistant.statusNotReady') }}</span>
          </div>
        </div>

        <div class="global-ai-status-actions">
          <AppButton v-if="canUseAi" variant="ghost" size="sm" :disabled="busy" @click="createNewSession">
            <Plus :size="13" />
            {{ t('aiAssistant.newChatBtn') }}
          </AppButton>
          <AppButton v-if="messages.length > 0 && !busy" variant="ghost" size="sm" @click="clearCurrentHistory">
            <Trash2 :size="13" />
            {{ t('aiAssistant.clearHistory') }}
          </AppButton>
          <AppButton variant="secondary" size="sm" @click="openAiSettings">
            <Settings :size="13" />
            {{ t('aiAssistant.openSettings') }}
          </AppButton>
        </div>
      </div>

      <!-- 会话切换栏（存在多个会话时展示） -->
      <div v-if="canUseAi && sessions.length > 1" class="global-ai-sessions-row">
        <button
          v-for="session in sessions"
          :key="session.id"
          type="button"
          class="global-ai-session-pill"
          :class="{ active: session.id === activeSessionId }"
          :disabled="busy"
          @click="switchSession(session.id)"
        >
          <MessageSquare :size="11" />
          <span>{{ session.title }}</span>
        </button>
      </div>

      <!-- 未启用或未配置模型引导 -->
      <div v-if="!canUseAi" class="global-ai-onboarding">
        <div class="global-ai-onboarding__icon">
          <Sparkles :size="24" />
        </div>
        <h3 class="global-ai-onboarding__title">{{ t('aiAssistant.onboarding.title') }}</h3>
        <p class="global-ai-onboarding__desc">{{ t('aiAssistant.onboarding.desc') }}</p>

        <div class="global-ai-capability-grid">
          <div class="global-ai-cap-item">
            <strong>{{ t('aiAssistant.onboarding.capPasteTitle') }}</strong>
            <span>{{ t('aiAssistant.onboarding.capPasteDesc') }}</span>
          </div>
          <div class="global-ai-cap-item">
            <strong>{{ t('aiAssistant.onboarding.capSshTitle') }}</strong>
            <span>{{ t('aiAssistant.onboarding.capSshDesc') }}</span>
          </div>
          <div class="global-ai-cap-item">
            <strong>{{ t('aiAssistant.onboarding.capNotesTitle') }}</strong>
            <span>{{ t('aiAssistant.onboarding.capNotesDesc') }}</span>
          </div>
          <div class="global-ai-cap-item">
            <strong>{{ t('aiAssistant.onboarding.capImportTitle') }}</strong>
            <span>{{ t('aiAssistant.onboarding.capImportDesc') }}</span>
          </div>
        </div>

        <AppAlert type="warning" :title="t('aiAssistant.onboarding.securityTitle')">
          {{ t('aiAssistant.onboarding.securityDesc') }}
        </AppAlert>

        <div class="global-ai-onboarding__cta">
          <AppButton variant="primary" @click="openAiSettings">
            <Sparkles :size="14" />
            {{ t('aiAssistant.onboarding.configureBtn') }}
          </AppButton>
        </div>
      </div>

      <!-- 已就绪对话区 -->
      <template v-else>
        <div class="global-ai-quick-row">
          <button
            v-for="item in quickPrompts"
            :key="item.id"
            type="button"
            class="global-ai-quick-chip"
            :disabled="busy"
            @click="applyQuickPrompt(item)"
          >
            <Sparkles :size="12" />
            {{ t(item.labelKey) }}
          </button>
        </div>

        <div ref="messagesContainerRef" class="global-ai-messages">
          <div v-if="messages.length === 0" class="global-ai-empty">
            <Sparkles :size="20" class="global-ai-empty__icon" />
            <p class="global-ai-empty__title">{{ t('aiAssistant.emptyTitle') }}</p>
            <p class="global-ai-empty__hint">{{ t('aiAssistant.emptyHint') }}</p>
          </div>

          <div
            v-for="msg in messages"
            :key="msg.id"
            class="global-ai-msg"
            :class="`is-${msg.role}`"
          >
            <div class="global-ai-msg__meta">
              <span class="global-ai-msg__role">
                {{ msg.role === 'user' ? t('aiAssistant.roleUser') : (msg.providerLabel || t('aiAssistant.roleAssistant')) }}
                <span v-if="msg.streaming" class="global-ai-streaming-tag">{{ t('aiAssistant.streamingTag') }}</span>
                <span v-else-if="msg.cancelled" class="global-ai-cancelled-tag">{{ t('aiAssistant.cancelledTag') }}</span>
              </span>
              <div v-if="msg.role === 'assistant' && !msg.streaming && msg.content.trim()" class="global-ai-msg__actions">
                <label v-if="msg.secretBindings?.length" class="global-ai-inline-secret-check">
                  <input
                    type="checkbox"
                    :checked="revealedMessageIds.has(msg.id)"
                    @change="toggleMessageSecrets(msg.id)"
                  />
                  <span>{{ t('aiAssistant.revealSecretsToggle') }}</span>
                </label>
                <button
                  v-if="msg.secretBindings?.length"
                  type="button"
                  class="global-ai-msg-action is-pill"
                  @click="copyHydratedMessage(msg)"
                >
                  <KeyRound :size="11" />
                  {{ t('aiAssistant.copyWithSecretsBtn') }}
                </button>
                <button type="button" class="global-ai-msg-action" @click="copyMessage(msg.content)">
                  <Copy :size="12" />
                  {{ t('common.copy') }}
                </button>
                <button
                  v-if="canSaveToProjectNotes"
                  type="button"
                  class="global-ai-msg-action"
                  @click="saveReplyToProjectNotes(msg.content)"
                >
                  <FilePlus2 :size="12" />
                  {{ t('aiAssistant.saveToProjectNotesBtn') }}
                </button>
                <button type="button" class="global-ai-msg-action" @click="sendReplyToPaste(msg.content)">
                  <ClipboardPaste :size="12" />
                  {{ t('aiAssistant.sendToPasteBtn') }}
                </button>
              </div>
            </div>

            <!-- 用户消息纯文本，助手消息轻量安全 Markdown + 代码块操作栏 -->
            <pre v-if="msg.role === 'user'" class="global-ai-msg__content">{{ msg.content }}</pre>
            <div v-else class="global-ai-markdown">
              <template v-for="(block, bIdx) in getMarkdownBlocksForMessage(msg)" :key="`${msg.id}-b-${bIdx}`">
                <div v-if="block.type === 'code'" class="ai-code-block">
                  <div class="ai-code-block__head">
                    <span class="ai-code-block__lang">{{ block.lang }}</span>
                    <div class="ai-code-block__actions">
                      <button type="button" class="ai-code-btn" @click="copyCodeBlock(block.code, msg)">
                        <Copy :size="11" />
                        {{ t('common.copy') }}
                      </button>
                      <button type="button" class="ai-code-btn" @click="sendReplyToPaste(block.code)">
                        <ClipboardPaste :size="11" />
                        {{ t('aiAssistant.parseCodeBtn') }}
                      </button>
                    </div>
                  </div>
                  <pre class="ai-code-block__pre"><code>{{ block.code }}</code></pre>
                </div>

                <component
                  :is="block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5'"
                  v-else-if="block.type === 'heading'"
                  class="ai-md-heading"
                >
                  {{ block.text }}
                </component>

                <component
                  :is="block.ordered ? 'ol' : 'ul'"
                  v-else-if="block.type === 'list'"
                  class="ai-md-list"
                >
                  <li v-for="(liText, lIdx) in block.items" :key="lIdx">
                    <template v-for="(span, sIdx) in parseInlineMarkdownSpans(liText)" :key="sIdx">
                      <code v-if="span.kind === 'code'" class="ai-md-inline-code">{{ span.text }}</code>
                      <strong v-else-if="span.kind === 'bold'">{{ span.text }}</strong>
                      <span v-else>{{ span.text }}</span>
                    </template>
                  </li>
                </component>

                <p v-else class="ai-md-para">
                  <template v-for="(span, sIdx) in parseInlineMarkdownSpans(block.text)" :key="sIdx">
                    <code v-if="span.kind === 'code'" class="ai-md-inline-code">{{ span.text }}</code>
                    <strong v-else-if="span.kind === 'bold'">{{ span.text }}</strong>
                    <span v-else>{{ span.text }}</span>
                  </template>
                </p>
              </template>
              <span v-if="msg.streaming && !msg.content" class="ai-md-typing">{{ t('aiAssistant.thinkingPlaceholder') }}</span>
            </div>
          </div>
        </div>

        <div class="global-ai-composer">
          <!-- @引用配置与上下文控制条 -->
          <div class="global-ai-ref-toolbar">
            <button
              type="button"
              class="global-ai-ref-btn"
              :class="{ active: refPickerOpen || referencedIds.length > 0 }"
              :disabled="busy"
              @click="refPickerOpen = !refPickerOpen"
            >
              <AtSign :size="12" />
              <span>{{ t('aiAssistant.referenceItemsBtn') }}</span>
              <span v-if="referencedIds.length > 0" class="global-ai-ref-count">{{ referencedIds.length }}</span>
            </button>

            <label class="global-ai-context-toggle">
              <input v-model="includeWorkspaceMetadata" type="checkbox" :disabled="busy" />
              <span>{{ t('aiAssistant.includeMetadataLabel') }}</span>
            </label>

            <label class="global-ai-context-toggle">
              <input v-model="includeHealthAudit" type="checkbox" :disabled="busy" />
              <span>{{ t('aiAssistant.includeAuditLabel') }}</span>
            </label>
          </div>

          <!-- 已选引用配置标签 -->
          <div v-if="referencedItems.length > 0" class="global-ai-ref-chips">
            <span v-for="refItem in referencedItems" :key="refItem.id" class="global-ai-ref-chip">
              <span>{{ refItem.name }}</span>
              <button type="button" :aria-label="t('common.delete')" @click="removeReferencedItem(refItem.id)">
                <X :size="11" />
              </button>
            </span>
          </div>

          <!-- @引用条目选择器弹层 -->
          <div v-if="refPickerOpen" class="global-ai-ref-picker">
            <div class="global-ai-ref-picker__head">
              <input
                v-model="refSearchQuery"
                type="text"
                class="global-ai-ref-search"
                :placeholder="t('aiAssistant.referenceSearchPlaceholder')"
              />
              <button type="button" class="global-ai-ref-close" @click="refPickerOpen = false">
                {{ t('devWorkspace.detailAi.collapseBtn') }}
              </button>
            </div>
            <div v-if="filteredReferenceCandidates.length === 0" class="global-ai-ref-empty">
              {{ t('aiAssistant.referenceEmpty') }}
            </div>
            <div v-else class="global-ai-ref-list">
              <label
                v-for="cand in filteredReferenceCandidates"
                :key="cand.id"
                class="global-ai-ref-row"
              >
                <input
                  type="checkbox"
                  :checked="referencedIds.includes(cand.id)"
                  @change="toggleReferencedItem(cand.id)"
                />
                <span class="global-ai-ref-name">{{ cand.name }}</span>
                <span class="global-ai-ref-type">{{ getConfigTypeLabel(cand.type) }}</span>
              </label>
            </div>
          </div>

          <div class="global-ai-input-wrap">
            <!-- / 能力菜单与 @ 引用菜单：浮在输入框上方 -->
            <div
              v-if="triggerMenuOpen"
              class="global-ai-trigger-menu"
              role="listbox"
            >
              <div class="global-ai-trigger-menu__head">
                <span>{{
                  activeTrigger?.type === 'slash'
                    ? t('aiAssistant.slashMenuTitle')
                    : t('aiAssistant.atMenuTitle')
                }}</span>
                <span class="global-ai-trigger-menu__kbd">{{ t('aiAssistant.triggerMenuHint') }}</span>
              </div>

              <div ref="triggerMenuListRef" class="global-ai-trigger-menu__list">
                <template v-if="activeTrigger?.type === 'slash'">
                  <button
                    v-for="(item, idx) in slashCandidates"
                    :key="item.id"
                    type="button"
                    role="option"
                    class="global-ai-trigger-row"
                    :class="{ active: idx === triggerIndex }"
                    :aria-selected="idx === triggerIndex"
                    data-trigger-row
                    @mouseenter="triggerIndex = idx"
                    @mousedown.prevent="selectSlashCandidate(item)"
                  >
                    <Sparkles :size="13" class="global-ai-trigger-row__icon" />
                    <span class="global-ai-trigger-row__main">
                      <span class="global-ai-trigger-row__name">{{ t(item.labelKey) }}</span>
                      <span class="global-ai-trigger-row__sub">{{ slashCandidatePreview(item) }}</span>
                    </span>
                    <span class="global-ai-trigger-row__cmd">/{{ item.id }}</span>
                  </button>
                  <div v-if="slashCandidates.length === 0" class="global-ai-trigger-empty">
                    {{ t('aiAssistant.slashEmpty') }}
                  </div>
                </template>

                <template v-else>
                  <button
                    v-for="(cand, idx) in atCandidates"
                    :key="cand.id"
                    type="button"
                    role="option"
                    class="global-ai-trigger-row"
                    :class="{ active: idx === triggerIndex }"
                    :aria-selected="idx === triggerIndex"
                    data-trigger-row
                    @mouseenter="triggerIndex = idx"
                    @mousedown.prevent="selectAtCandidate(cand)"
                  >
                    <AtSign :size="13" class="global-ai-trigger-row__icon" />
                    <span class="global-ai-trigger-row__main">
                      <span class="global-ai-trigger-row__name">{{ cand.name }}</span>
                      <span class="global-ai-trigger-row__sub">{{ getConfigTypeLabel(cand.type) }}</span>
                    </span>
                    <span
                      v-if="referencedIds.includes(cand.id)"
                      class="global-ai-trigger-row__tag"
                    >
                      <Check :size="11" />
                      {{ t('aiAssistant.referencedTag') }}
                    </span>
                  </button>
                  <div v-if="atCandidates.length === 0" class="global-ai-trigger-empty">
                    {{ t('aiAssistant.atEmpty') }}
                  </div>
                </template>
              </div>
            </div>

            <textarea
              ref="composerInputRef"
              v-model="draftPrompt"
              class="global-ai-textarea"
              rows="3"
              :placeholder="t('aiAssistant.inputPlaceholder')"
              :disabled="busy"
              @keydown="handleTextareaKeydown"
              @input="handleComposerInput"
              @click="handleComposerCaret"
              @keyup="handleComposerCaret"
            />
          </div>

          <div class="global-ai-composer__foot">
            <span class="global-ai-composer__hint">
              {{ t('aiAssistant.triggerHint') }} ·
              {{ shouldConfirmBeforeSend ? t('aiAssistant.sendShortcutConfirmHint') : t('aiAssistant.sendShortcutDirectHint') }}
            </span>
            <div class="global-ai-composer__btns">
              <AppButton
                v-if="busy && activeStreamHandle"
                variant="danger"
                size="sm"
                @click="cancelStreaming"
              >
                <Square :size="12" />
                {{ t('aiAssistant.stopBtn') }}
              </AppButton>
              <AppButton
                v-else
                variant="primary"
                size="sm"
                :disabled="!draftPrompt.trim() || busy"
                @click="openSendConfirm"
              >
                <Loader2 v-if="busy" :size="13" class="global-ai-spin" />
                <Send v-else :size="13" />
                <span>
                  {{ busy
                    ? t('aiAssistant.sending')
                    : (shouldConfirmBeforeSend ? t('aiAssistant.sendConfirmBtn') : t('aiAssistant.sendDirectBtn')) }}
                </span>
              </AppButton>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>

        <AiActionConfirmDialog
          v-model="confirmOpen"
          :raw-payload="pendingRawPayload"
          :title="t('aiAssistant.confirmSendTitle')"
          :confirm-label="t('aiAssistant.confirmSendAction')"
          :is-team-context="isTeamContext"
          :busy="busy"
          :error="sendError"
          @confirm="executeChat"
        />
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AtSign,
  Check,
  ClipboardPaste,
  Copy,
  FilePlus2,
  KeyRound,
  Loader2,
  Maximize2,
  PanelRight,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-vue-next'
import AppAlert from '@/components/ui/alert/AppAlert.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AiActionConfirmDialog, { type AiConfirmPayload } from '@/components/features/settings/AiActionConfirmDialog.vue'
import { useAiProviders } from '@/components/features/settings/useAiProviders'
import { restoreRedactedText } from '@/components/features/dev-workspace/paste-recognition/paste-redactor'
import { getConfigTypeLabel } from '@/components/features/dev-workspace/devWorkspaceSchema'
import { extractMarkdownFromNotes } from '@/components/features/dev-workspace/notes-ai-assistant'
import {
  buildAssistantConversationPrompt,
  buildReferencedItemsContext,
  detectComposerTrigger,
  type ComposerTrigger,
  buildWorkspaceHealthAuditSummary,
  buildWorkspaceMetadataSummary,
  GLOBAL_AI_QUICK_PROMPTS,
  GLOBAL_AI_SYSTEM_PROMPT,
  hydrateReplyWithSecretBindings,
  parseAssistantMarkdownBlocks,
  parseInlineMarkdownSpans,
  type GlobalAiMessage,
  type GlobalAiQuickPrompt,
  type GlobalAiSecretBinding,
  type GlobalAiSession,
} from '@/components/features/dev-workspace/global-ai-assistant'
import { aiService, type AiStreamHandle } from '@/services/ai-service'
import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import { useDevWorkspaceStore, type ConfigItem } from '@/stores/devWorkspace'
import { useTeamWorkspaceStore } from '@/stores/teamWorkspace'
import { useVaultStore } from '@/stores/vault'

const props = defineProps<{
  modelValue: boolean
  availableWidth?: number
  /** 外部入口（卡片菜单 / 详情页）预置的引用配置；nonce 变化即重新应用 */
  presetRefs?: { ids: string[]; nonce: number } | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'openSettings'): void
  (e: 'sendToPaste', text: string): void
  (e: 'referencesChange', ids: string[]): void
}>()

const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)
const expanded = ref(false)
const preferredWidth = ref(360)
const minWidth = 344
// Keep enough room for workspace actions even at the widest dock setting.
const maxWidth = computed(() => Math.min(620, (props.availableWidth ?? 0) - 520))
const canDock = computed(() => maxWidth.value >= minWidth)
const docked = computed(() => canDock.value && !expanded.value)
const dockWidth = computed(() => Math.min(preferredWidth.value, maxWidth.value))
let drag: { x: number; width: number } | null = null

function setWidth(width: number) {
  preferredWidth.value = Math.min(maxWidth.value, Math.max(minWidth, Math.round(width)))
}

function beginResize(event: PointerEvent) {
  if (event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  drag = { x: event.clientX, width: dockWidth.value }
}

function resize(event: PointerEvent) {
  if (drag && (event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) {
    setWidth(drag.width + drag.x - event.clientX)
  }
}

function endResize() {
  drag = null
}

watch(docked, endResize)

const devWorkspace = useDevWorkspaceStore()
const teamWorkspace = useTeamWorkspaceStore()
const vaultStore = useVaultStore()
const {
  settingsStore,
  readyProviders,
  canUseAi,
  defaultProvider,
  shouldConfirmBeforeSend,
  runAiOrConfirm,
} = useAiProviders()

function createSession(index = 1): GlobalAiSession {
  const nowTs = Date.now()
  return {
    id: crypto.randomUUID(),
    title: `${t('aiAssistant.sessionPrefix')} ${index}`,
    createdAt: nowTs,
    updatedAt: nowTs,
    messages: [],
  }
}

const isTeamContext = computed(() => teamWorkspace.isTeamScopeActive)
const headerDescription = computed(() => [
  t(settingsStore?.aiConfig?.defaultRedaction === false ? 'aiAssistant.redactionOff' : 'aiAssistant.redactionOn'),
  t(shouldConfirmBeforeSend.value ? 'aiAssistant.descriptionConfirm' : 'aiAssistant.descriptionDirect'),
].join(' · '))

const sessions = ref<GlobalAiSession[]>([createSession(1)])
const activeSessionId = ref(sessions.value[0].id)
const activeSession = computed(
  () => sessions.value.find((s) => s.id === activeSessionId.value) ?? sessions.value[0],
)
const messages = computed(() => activeSession.value?.messages ?? [])

const draftPrompt = ref('')
const includeWorkspaceMetadata = ref(false)
const includeHealthAudit = ref(false)
const referencedIds = ref<string[]>([])
const refPickerOpen = ref(false)
const refSearchQuery = ref('')

const confirmOpen = ref(false)
const busy = ref(false)
const sendError = ref('')
const pendingUserMessage = ref('')
const pendingRawPayload = ref('')
const pendingSecretBindings = ref<GlobalAiSecretBinding[]>([])
const activeStreamHandle = ref<AiStreamHandle | null>(null)
const revealedMessageIds = ref(new Set<string>())
const messagesContainerRef = ref<HTMLElement | null>(null)
const composerInputRef = ref<HTMLTextAreaElement | null>(null)

const availableWorkspaceItems = computed<ConfigItem[]>(() =>
  teamWorkspace.isTeamScopeActive ? teamWorkspace.currentItems : devWorkspace.currentItems,
)

const referencedItems = computed(() =>
  referencedIds.value
    .map((id) => availableWorkspaceItems.value.find((entry) => entry.id === id))
    .filter((entry): entry is ConfigItem => Boolean(entry)),
)

watch(referencedItems, (items) => emit('referencesChange', items.map((item) => item.id)))

const referencePrompts: GlobalAiQuickPrompt[] = [
  { id: 'env', labelKey: 'aiAssistant.quick.envLabel', promptKey: 'aiAssistant.quick.envPrompt' },
  { id: 'handoff', labelKey: 'aiAssistant.quick.handoffLabel', promptKey: 'aiAssistant.quick.handoffPrompt' },
]
const quickPrompts = computed(() => referencedItems.value.length
  ? [...referencePrompts, ...GLOBAL_AI_QUICK_PROMPTS]
  : GLOBAL_AI_QUICK_PROMPTS)

const filteredReferenceCandidates = computed(() => {
  const q = refSearchQuery.value.trim().toLowerCase()
  const items = availableWorkspaceItems.value
  if (!q) return items.slice(0, 40)
  return items
    .filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        getConfigTypeLabel(entry.type).toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q)),
    )
    .slice(0, 40)
})

/* ---- 输入框 / 与 @ 触发菜单 ---- */
const activeTrigger = ref<ComposerTrigger | null>(null)
/** Esc 关闭后抑制同一个 token，直到查询文本变化 */
const suppressedTriggerKey = ref('')
const triggerIndex = ref(0)
const triggerMenuListRef = ref<HTMLElement | null>(null)

const slashCandidates = computed(() => {
  const q = (activeTrigger.value?.type === 'slash' ? activeTrigger.value.query : '').trim().toLowerCase()
  if (!q) return quickPrompts.value
  return quickPrompts.value.filter(
    (item) =>
      item.id.toLowerCase().includes(q) ||
      t(item.labelKey).toLowerCase().includes(q) ||
      t(item.promptKey).toLowerCase().includes(q),
  )
})

const atCandidates = computed(() => {
  const q = (activeTrigger.value?.type === 'at' ? activeTrigger.value.query : '').trim().toLowerCase()
  const items = availableWorkspaceItems.value
  const matched = !q
    ? items
    : items.filter(
        (entry) =>
          entry.name.toLowerCase().includes(q) ||
          getConfigTypeLabel(entry.type).toLowerCase().includes(q) ||
          entry.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
  return matched.slice(0, 12)
})

const triggerCandidateCount = computed(() =>
  activeTrigger.value?.type === 'slash' ? slashCandidates.value.length : atCandidates.value.length,
)
const triggerMenuOpen = computed(() => Boolean(activeTrigger.value) && !busy.value)

const canSaveToProjectNotes = computed(
  () => !teamWorkspace.isTeamScopeActive && devWorkspace.currentWorkspaceScope === 'project' && Boolean(devWorkspace.currentProjectId),
)

watch(
  () => vaultStore.state.isUnlocked,
  (unlocked) => {
    if (!unlocked) {
      // Vault 锁定时清空所有会话内存，避免留存任何脱敏还原后的历史
      const fresh = createSession(1)
      sessions.value = [fresh]
      activeSessionId.value = fresh.id
      referencedIds.value = []
      revealedMessageIds.value = new Set()
    }
  },
)

watch(
  () => props.presetRefs?.nonce,
  () => {
    const ids = props.presetRefs?.ids ?? []
    if (ids.length === 0) return
    referencedIds.value = Array.from(new Set([...referencedIds.value, ...ids])).slice(0, 8)
    if (props.modelValue) {
      void nextTick(() => composerInputRef.value?.focus())
    }
  },
)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      endResize()
      expanded.value = false
      revealedMessageIds.value = new Set()
      refPickerOpen.value = false
      closeTriggerMenu()
    } else if (canUseAi.value) {
      void nextTick(() => composerInputRef.value?.focus())
    }
  },
)

function handleProviderSwitch(event: Event) {
  const select = event.target as HTMLSelectElement
  if (select.value) {
    settingsStore?.setDefaultAiProvider(select.value)
  }
}

function createNewSession() {
  const next = createSession(sessions.value.length + 1)
  sessions.value = [next, ...sessions.value].slice(0, 8)
  activeSessionId.value = next.id
}

function switchSession(id: string) {
  if (busy.value) return
  activeSessionId.value = id
}

function clearCurrentHistory() {
  if (!activeSession.value || busy.value) return
  activeSession.value.messages = []
  activeSession.value.updatedAt = Date.now()
}

function openAiSettings() {
  emit('openSettings')
}

function toggleReferencedItem(id: string) {
  if (referencedIds.value.includes(id)) {
    referencedIds.value = referencedIds.value.filter((entry) => entry !== id)
  } else {
    referencedIds.value = [...referencedIds.value, id].slice(0, 8)
  }
}

function removeReferencedItem(id: string) {
  referencedIds.value = referencedIds.value.filter((entry) => entry !== id)
}

function resolveScopeContext(): { scopeLabel: string; projects: typeof devWorkspace.projects; items: ConfigItem[] } {
  if (teamWorkspace.isTeamScopeActive) {
    const project = teamWorkspace.currentProjectId
      ? teamWorkspace.data.projects.find((p) => p.id === teamWorkspace.currentProjectId)?.name
      : null
    return {
      scopeLabel: project ? `${t('team.publicZone')} / ${project}` : t('team.publicZone'),
      projects: teamWorkspace.data.projects,
      items: teamWorkspace.currentItems,
    }
  }
  const scopeLabel =
    devWorkspace.currentWorkspaceScope === 'project'
      ? devWorkspace.projects.find((p) => p.id === devWorkspace.currentProjectId)?.name || t('nav.devWorkspace')
      : t('importWizard.scope.personalName')
  return {
    scopeLabel,
    projects: devWorkspace.projects,
    items: devWorkspace.currentItems,
  }
}

function applyQuickPrompt(item: GlobalAiQuickPrompt) {
  closeTriggerMenu()
  draftPrompt.value = t(item.promptKey)
  if (item.autoAttachHealthAudit) {
    includeHealthAudit.value = true
  }
  void nextTick(() => composerInputRef.value?.focus())
}

function scrollMessagesToBottom() {
  void nextTick(() => {
    const el = messagesContainerRef.value
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  })
}

function buildExtraContexts(): { contexts: string[]; secretBindings: GlobalAiSecretBinding[] } {
  const contexts: string[] = []
  let secretBindings: GlobalAiSecretBinding[] = []

  if (referencedItems.value.length > 0) {
    const built = buildReferencedItemsContext(referencedItems.value)
    if (built.contextText) contexts.push(built.contextText)
    secretBindings = built.secretBindings
  }

  if (includeWorkspaceMetadata.value || includeHealthAudit.value) {
    const scope = resolveScopeContext()
    if (includeWorkspaceMetadata.value) {
      contexts.push(buildWorkspaceMetadataSummary(scope.scopeLabel, scope.projects, scope.items))
    }
    if (includeHealthAudit.value) {
      contexts.push(buildWorkspaceHealthAuditSummary(scope.scopeLabel, scope.projects, scope.items))
    }
  }

  return { contexts, secretBindings }
}

function openSendConfirm() {
  const text = draftPrompt.value.trim()
  if (!text || busy.value) return
  sendError.value = ''
  refPickerOpen.value = false
  closeTriggerMenu()
  pendingUserMessage.value = text
  const { contexts, secretBindings } = buildExtraContexts()
  pendingSecretBindings.value = secretBindings
  pendingRawPayload.value = buildAssistantConversationPrompt(messages.value, text, contexts)
  runAiOrConfirm(pendingRawPayload.value, () => { confirmOpen.value = true }, executeChat)
}

function triggerKeyOf(trigger: ComposerTrigger): string {
  return `${trigger.type}:${trigger.start}:${trigger.query}`
}

function closeTriggerMenu() {
  activeTrigger.value = null
  triggerIndex.value = 0
}

/** 从输入框当前值与光标位置同步 / 或 @ 菜单状态 */
function syncTriggerFromComposer() {
  const el = composerInputRef.value
  if (!el || busy.value) {
    closeTriggerMenu()
    return
  }
  const found = detectComposerTrigger(el.value, el.selectionStart ?? el.value.length)
  if (!found || triggerKeyOf(found) === suppressedTriggerKey.value) {
    closeTriggerMenu()
    return
  }
  const prev = activeTrigger.value
  if (!prev || prev.type !== found.type || prev.query !== found.query) {
    triggerIndex.value = 0
  }
  activeTrigger.value = found
  // @ 菜单与工具栏的引用面板互斥，避免两块列表叠在一起
  if (found.type === 'at') refPickerOpen.value = false
}

function handleComposerInput() {
  syncTriggerFromComposer()
}

function handleComposerCaret() {
  syncTriggerFromComposer()
}

function scrollTriggerIntoView() {
  void nextTick(() => {
    const list = triggerMenuListRef.value
    const row = list?.querySelectorAll('[data-trigger-row]')[triggerIndex.value] as
      | HTMLElement
      | undefined
    if (typeof row?.scrollIntoView === 'function') {
      row.scrollIntoView({ block: 'nearest' })
    }
  })
}

function moveTriggerSelection(delta: number) {
  const count = triggerCandidateCount.value
  if (count === 0) return
  triggerIndex.value = (triggerIndex.value + delta + count) % count
  scrollTriggerIntoView()
}

/** 把触发 token（/query 或 @query）替换为 replacement，并把光标放到替换文本之后 */
function replaceActiveTriggerToken(replacement: string) {
  const trigger = activeTrigger.value
  const el = composerInputRef.value
  if (!trigger || !el) return
  const caret = el.selectionStart ?? trigger.start + 1 + trigger.query.length
  draftPrompt.value =
    draftPrompt.value.slice(0, trigger.start) + replacement + draftPrompt.value.slice(caret)
  closeTriggerMenu()
  suppressedTriggerKey.value = ''
  void nextTick(() => {
    el.focus()
    const pos = trigger.start + replacement.length
    el.setSelectionRange(pos, pos)
  })
}

function slashCandidatePreview(item: GlobalAiQuickPrompt): string {
  return t(item.promptKey).replace(/\s+/g, ' ').trim().slice(0, 36)
}

function selectSlashCandidate(item: GlobalAiQuickPrompt) {
  if (item.autoAttachHealthAudit) {
    includeHealthAudit.value = true
  }
  replaceActiveTriggerToken(t(item.promptKey))
}

function selectAtCandidate(item: ConfigItem) {
  if (!referencedIds.value.includes(item.id)) {
    if (referencedIds.value.length >= 8) {
      closeTriggerMenu()
      return
    }
    referencedIds.value = [...referencedIds.value, item.id]
  }
  replaceActiveTriggerToken(`@${item.name} `)
}

function selectActiveTriggerCandidate() {
  if (activeTrigger.value?.type === 'slash') {
    const item = slashCandidates.value[triggerIndex.value]
    if (item) selectSlashCandidate(item)
  } else if (activeTrigger.value?.type === 'at') {
    const item = atCandidates.value[triggerIndex.value]
    if (item) selectAtCandidate(item)
  }
}

function handleTextareaKeydown(event: KeyboardEvent) {
  if (triggerMenuOpen.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveTriggerSelection(event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      selectActiveTriggerCandidate()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      if (activeTrigger.value) suppressedTriggerKey.value = triggerKeyOf(activeTrigger.value)
      closeTriggerMenu()
      return
    }
  }
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault()
    openSendConfirm()
  }
}

async function cancelStreaming() {
  if (activeStreamHandle.value) {
    await activeStreamHandle.value.cancel()
  }
}

async function executeChat(payload: AiConfirmPayload) {
  const userText = pendingUserMessage.value.trim()
  const session = activeSession.value
  if (!userText || !session) return

  busy.value = true
  sendError.value = ''

  const assistantMsgId = crypto.randomUUID()
  const userMsg: GlobalAiMessage = {
    id: crypto.randomUUID(),
    role: 'user',
    content: userText,
    createdAt: Date.now(),
  }
  const assistantMsg: GlobalAiMessage = {
    id: assistantMsgId,
    role: 'assistant',
    content: '',
    createdAt: Date.now(),
    providerLabel: `${payload.provider.name} · ${payload.provider.model}`,
    secretBindings: pendingSecretBindings.value.length > 0 ? [...pendingSecretBindings.value] : undefined,
    streaming: true,
  }

  if (session.messages.length === 0) {
    session.title = userText.slice(0, 16) + (userText.length > 16 ? '…' : '')
  }
  session.messages.push(userMsg, assistantMsg)
  session.updatedAt = Date.now()
  draftPrompt.value = ''
  confirmOpen.value = false
  scrollMessagesToBottom()

  let rawAccumulated = ''
  const updateTarget = () => session.messages.find((m) => m.id === assistantMsgId)

  try {
    const requestPayload = {
      kind: payload.provider.kind,
      baseUrl: payload.provider.baseUrl,
      apiKey: payload.apiKey || undefined,
      model: payload.provider.model,
      system: GLOBAL_AI_SYSTEM_PROMPT,
      prompt: payload.redaction.redactedText,
      requiresKey: payload.provider.requiresApiKey,
      temperature: payload.provider.temperature ?? 0.3,
      maxTokens: payload.provider.maxTokens ?? 2200,
    }

    if (typeof aiService.completeStream === 'function') {
      const handle = aiService.completeStream(requestPayload, {
        onDelta: (delta) => {
          rawAccumulated += delta
          const target = updateTarget()
          if (target) {
            target.content = payload.redaction.applied
              ? restoreRedactedText(rawAccumulated, payload.redaction.tokens)
              : rawAccumulated
            scrollMessagesToBottom()
          }
        },
      })
      activeStreamHandle.value = handle
      const output = await handle.promise
      const finalText = payload.redaction.applied
        ? restoreRedactedText(output.content, payload.redaction.tokens)
        : output.content
      const target = updateTarget()
      if (target) {
        target.content = finalText.trim()
        target.streaming = false
      }
    } else {
      const output = await aiService.complete(requestPayload)
      const finalText = payload.redaction.applied
        ? restoreRedactedText(output.content, payload.redaction.tokens)
        : output.content
      const target = updateTarget()
      if (target) {
        target.content = finalText.trim()
        target.streaming = false
      }
    }
    scrollMessagesToBottom()
  } catch (err) {
    const errText = err instanceof Error ? err.message : String(err)
    const target = updateTarget()
    if (errText === 'STREAM_CANCELLED') {
      if (target) {
        target.streaming = false
        target.cancelled = true
      }
    } else {
      if (target) {
        target.streaming = false
        if (!target.content.trim()) {
          session.messages = session.messages.filter((m) => m.id !== assistantMsgId)
        }
      }
      sendError.value = errText
      if (!confirmOpen.value) {
        notificationService.error(sendError.value)
      }
    }
  } finally {
    activeStreamHandle.value = null
    busy.value = false
  }
}

function toggleMessageSecrets(id: string) {
  const next = new Set(revealedMessageIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  revealedMessageIds.value = next
}

function resolveDisplayContent(msg: GlobalAiMessage): string {
  if (!msg.secretBindings?.length || !revealedMessageIds.value.has(msg.id)) {
    return msg.content
  }
  return hydrateReplyWithSecretBindings(msg.content, msg.secretBindings)
}

function getMarkdownBlocksForMessage(msg: GlobalAiMessage) {
  return parseAssistantMarkdownBlocks(resolveDisplayContent(msg))
}

async function copyMessage(text: string) {
  await clipboardService.writeText(text)
  notificationService.success(t('common.copied'))
}

async function copyHydratedMessage(msg: GlobalAiMessage) {
  const full = msg.secretBindings?.length
    ? hydrateReplyWithSecretBindings(msg.content, msg.secretBindings)
    : msg.content
  await clipboardService.writeText(full)
  notificationService.success(t('devWorkspace.detailAi.copiedFullHandoffToast'))
}

async function copyCodeBlock(code: string, msg: GlobalAiMessage) {
  const value =
    msg.secretBindings?.length && revealedMessageIds.value.has(msg.id)
      ? hydrateReplyWithSecretBindings(code, msg.secretBindings)
      : code
  await clipboardService.writeText(value)
  notificationService.success(t('common.copied'))
}

async function saveReplyToProjectNotes(content: string) {
  const projectId = devWorkspace.currentProjectId
  if (!projectId) return
  // meta.projects 是精简元信息，不含 notes；完整项目（含说明）在 workspaceData 中
  const project = devWorkspace.workspaceData?.projects.find((p) => p.id === projectId)
  if (!project) return
  const existing = extractMarkdownFromNotes(project.notes || '')
  const nextNotes = existing ? `${existing}\n\n---\n\n${content}` : content
  await devWorkspace.updateProjectNotes(projectId, nextNotes)
  notificationService.success(t('aiAssistant.savedToProjectNotesToast'))
}

function sendReplyToPaste(text: string) {
  const fenceMatch = text.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/)
  const extracted = fenceMatch ? fenceMatch[1].trim() : text.trim()
  emit('update:modelValue', false)
  emit('sendToPaste', extracted)
}

function closeDrawer() {
  emit('update:modelValue', false)
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  if (docked.value && (!(event.target instanceof Node) || !panel.value?.contains(event.target))) return
  if (!props.modelValue || confirmOpen.value || triggerMenuOpen.value) return
  event.preventDefault()
  if (refPickerOpen.value) {
    refPickerOpen.value = false
    return
  }
  closeDrawer()
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})
</script>

<style scoped>
.ai-drawer-layer {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--app-overlay) 56%, transparent);
}

.ai-drawer-panel {
  width: min(740px, calc(100vw - 24px));
  min-width: 0;
  container: assistant / inline-size;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--app-surface);
  color: var(--app-text-primary);
  border-left: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-modal);
}

.ai-drawer-layer.is-docked {
  position: relative;
  inset: auto;
  flex: none;
  z-index: auto;
  background: none;
}

.is-docked .ai-drawer-panel {
  width: 100%;
  box-shadow: none;
}

.ai-divider {
  position: absolute;
  inset: 0 auto 0 -4px;
  width: 9px;
  z-index: 2;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}

.ai-divider::before {
  content: "";
  position: absolute;
  inset: calc(50% - 20px) 3px;
  background: var(--app-border-strong);
  border-radius: var(--app-radius-pill);
}

.ai-divider:is(:hover, :focus-visible, :active)::before {
  inset-block: 0;
  background: var(--workspace-accent-ink);
}

.ai-drawer-header {
  background: var(--workspace-sidebar);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--app-border-soft);
  flex-shrink: 0;
}

.ai-drawer-heading {
  min-width: 0;
  flex: 1;
}

.ai-drawer-title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--app-text-primary);
}

.ai-drawer-title svg { color: var(--workspace-accent-ink); }

.ai-drawer-desc {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--app-text-muted);
}

.ai-drawer-close {
  width: 30px;
  height: 30px;
  border-radius: var(--app-radius-md);
  border: 1px solid transparent;
  background: transparent;
  color: var(--app-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.ai-drawer-close:hover {
  background: var(--app-surface-hover);
  color: var(--app-text-primary);
}

.ai-drawer-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 14px 20px 18px;
  overflow: auto;
}

.global-ai-drawer {
  flex: 1 0 auto;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.global-ai-status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--app-border-soft);
}

.global-ai-status-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.global-ai-status-pill {
  max-width: 100%;
  overflow-wrap: anywhere;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: var(--app-radius-pill);
  background: var(--app-bg-muted);
  border: 1px solid var(--app-border-soft);
  font-size: var(--app-font-xs);
  font-weight: 600;
  color: var(--app-text-secondary);
}

.global-ai-status-pill.is-ready {
  color: var(--app-accent);
  border-color: color-mix(in srgb, var(--app-accent) 28%, var(--app-border));
  background: var(--app-accent-soft);
}

.global-ai-provider-select {
  min-width: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  outline: none;
  max-width: 280px;
}

.global-ai-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--app-text-muted);
  flex-shrink: 0;
}

.global-ai-status-pill.is-ready .global-ai-status-dot {
  background: var(--app-success);
}

.global-ai-status-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.global-ai-sessions-row {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.global-ai-session-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}

.global-ai-session-pill.active {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.global-ai-onboarding {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 14px;
  padding: 8px 4px;
}

.global-ai-onboarding__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--app-radius-lg);
  background: var(--app-accent-soft);
  color: var(--app-accent);
}

.global-ai-onboarding__title {
  margin: 0;
  font-size: var(--app-font-lg);
  color: var(--app-text-primary);
}

.global-ai-onboarding__desc {
  margin: 0;
  font-size: var(--app-font-sm);
  line-height: 1.6;
  color: var(--app-text-secondary);
}

.global-ai-capability-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.global-ai-cap-item {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
}

.global-ai-cap-item strong {
  font-size: var(--app-font-sm);
  color: var(--app-text-primary);
}

.global-ai-cap-item span {
  font-size: var(--app-font-xs);
  line-height: 1.5;
  color: var(--app-text-muted);
}

.global-ai-onboarding__cta {
  display: flex;
  justify-content: flex-start;
}

.global-ai-quick-row {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 6px;
}

.global-ai-quick-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: var(--app-font-xs);
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.global-ai-quick-chip:hover:not(:disabled) {
  border-color: var(--app-accent);
  color: var(--app-accent);
  background: var(--app-accent-soft);
}

.global-ai-messages {
  flex: 1 0 145px;
  min-height: 145px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border-soft);
  background: var(--workspace-bg);
}

.global-ai-empty {
  margin: auto;
  text-align: center;
  max-width: 420px;
  display: grid;
  gap: 6px;
  justify-items: center;
  color: var(--app-text-muted);
}

.global-ai-empty__icon {
  color: var(--app-accent);
}

.global-ai-empty__title {
  margin: 0;
  font-size: var(--app-font-sm);
  font-weight: 600;
  color: var(--app-text-primary);
}

.global-ai-empty__hint {
  margin: 0;
  font-size: var(--app-font-xs);
  line-height: 1.6;
}

.global-ai-msg {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;
  flex: none;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border-soft);
  background: var(--app-surface);
}

.global-ai-msg.is-user {
  border-color: color-mix(in srgb, var(--app-accent) 26%, var(--app-border-soft));
  background: color-mix(in srgb, var(--app-accent-soft) 35%, var(--app-surface));
}

.global-ai-msg__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.global-ai-msg__role {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
}

.global-ai-streaming-tag,
.global-ai-cancelled-tag {
  padding: 1px 6px;
  border-radius: var(--app-radius-pill);
  font-size: 10px;
}

.global-ai-streaming-tag {
  background: var(--app-accent-soft);
  color: var(--app-accent);
}

.global-ai-cancelled-tag {
  background: var(--app-bg-muted);
  color: var(--app-text-muted);
}

.global-ai-msg__actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.global-ai-inline-secret-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--app-text-secondary);
  cursor: pointer;
}

.global-ai-msg-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--app-accent);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: var(--app-radius-sm);
}

.global-ai-msg-action.is-pill {
  padding: 2px 7px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-soft);
}

.global-ai-msg-action:hover {
  background: var(--app-accent-soft);
}

.global-ai-msg__content {
  margin: 0;
  font-family: inherit;
  font-size: var(--app-font-sm);
  line-height: 1.65;
  color: var(--app-text-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.global-ai-markdown {
  display: grid;
  gap: 8px;
  font-size: var(--app-font-sm);
  line-height: 1.65;
  color: var(--app-text-primary);
}

.ai-md-heading {
  margin: 4px 0 0;
  font-size: var(--app-font-base);
  font-weight: 700;
  color: var(--app-text-primary);
}

.ai-md-para {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.ai-md-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 3px;
}

.ai-md-inline-code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--app-bg-muted);
  font-family: var(--app-font-mono, ui-monospace, monospace);
  font-size: 0.9em;
}

.ai-code-block {
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
  overflow: hidden;
}

.ai-code-block__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 10px;
  border-bottom: 1px solid var(--app-border-soft);
  background: color-mix(in srgb, var(--app-bg-muted) 70%, var(--app-surface));
}

.ai-code-block__lang {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
  text-transform: lowercase;
}

.ai-code-block__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ai-code-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--app-accent);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.ai-code-block__pre {
  background: var(--workspace-code-bg);
  margin: 0;
  padding: 10px;
  overflow-x: auto;
  font-family: var(--app-font-mono, ui-monospace, monospace);
  font-size: var(--app-font-xs);
  line-height: 1.55;
  color: var(--workspace-code-text);
}

.ai-md-typing {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.global-ai-composer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  flex: none;
  gap: 7px;
  padding-top: 4px;
}

.global-ai-ref-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.global-ai-ref-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: var(--app-radius-pill);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: var(--app-font-xs);
  font-weight: 500;
  cursor: pointer;
}

.global-ai-ref-btn.active,
.global-ai-ref-btn:hover:not(:disabled) {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
}

.global-ai-ref-count {
  padding: 0 5px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.global-ai-context-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--app-font-xs);
  color: var(--app-text-secondary);
  cursor: pointer;
}

.global-ai-ref-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.global-ai-ref-chip {
  max-width: 100%;
  overflow-wrap: anywhere;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-size: 11px;
  font-weight: 600;
}

.global-ai-ref-chip button {
  display: inline-flex;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0;
}

.global-ai-ref-picker {
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  max-height: 170px;
}

.global-ai-ref-picker__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.global-ai-ref-search {
  flex: 1;
  height: 28px;
  padding: 0 8px;
  border-radius: var(--app-radius-sm);
  border: 1px solid var(--app-border-soft);
  background: var(--app-bg-muted);
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-xs);
}

.global-ai-ref-close {
  border: none;
  background: transparent;
  color: var(--app-text-muted);
  font: inherit;
  font-size: var(--app-font-xs);
  cursor: pointer;
}

.global-ai-ref-empty {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
  padding: 4px 0;
}

.global-ai-ref-list {
  overflow-y: auto;
  display: grid;
  gap: 3px;
  max-height: 120px;
}

.global-ai-ref-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--app-font-xs);
  padding: 3px 4px;
  border-radius: var(--app-radius-sm);
  cursor: pointer;
}

.global-ai-ref-row:hover {
  background: var(--app-bg-muted);
}

.global-ai-ref-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-primary);
}

.global-ai-ref-type {
  font-size: 11px;
  color: var(--app-text-muted);
}

.global-ai-textarea {
  width: 100%;
  min-height: 74px;
  max-height: 180px;
  resize: vertical;
  padding: 10px 12px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-sm);
  line-height: 1.5;
  box-sizing: border-box;
}

.global-ai-textarea:focus {
  outline: none;
  border-color: var(--app-accent);
}

.global-ai-input-wrap {
  position: relative;
}

.global-ai-trigger-menu {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 6;
  display: grid;
  gap: 4px;
  padding: 6px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  box-shadow: 0 10px 28px rgb(0 0 0 / 0.14);
}

.global-ai-trigger-menu__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-secondary);
}

.global-ai-trigger-menu__kbd {
  font-weight: 400;
  font-size: 11px;
  color: var(--app-text-muted);
}

.global-ai-trigger-menu__list {
  display: grid;
  gap: 2px;
  max-height: 228px;
  overflow-y: auto;
}

.global-ai-trigger-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-primary);
  font: inherit;
  font-size: var(--app-font-xs);
  text-align: left;
  cursor: pointer;
}

.global-ai-trigger-row.active {
  background: var(--app-accent-soft);
}

.global-ai-trigger-row__icon {
  flex-shrink: 0;
  color: var(--app-accent);
}

.global-ai-trigger-row__main {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 1px;
}

.global-ai-trigger-row__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.global-ai-trigger-row__sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-text-muted);
  font-size: 11px;
}

.global-ai-trigger-row__cmd {
  flex-shrink: 0;
  font-family: var(--app-font-mono, ui-monospace, monospace);
  font-size: 11px;
  color: var(--app-text-muted);
}

.global-ai-trigger-row__tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: var(--app-radius-pill);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-size: 10px;
  font-weight: 600;
}

.global-ai-trigger-empty {
  padding: 8px 6px;
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.global-ai-composer__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.global-ai-composer__btns {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.global-ai-composer__hint {
  font-size: var(--app-font-xs);
  color: var(--app-text-muted);
}

.global-ai-spin {
  animation: global-ai-rotate 0.85s linear infinite;
}

@keyframes global-ai-rotate {
  to {
    transform: rotate(360deg);
  }
}

@container assistant (max-width: 560px) {
  .ai-drawer-header { gap: 4px; padding: 12px 12px 10px 16px; }
  .ai-drawer-desc { font-size: var(--app-font-xs); color: var(--workspace-muted); }
  .ai-drawer-body { padding: 10px 12px 12px; }
  .global-ai-status-bar { gap: 5px; }
  .global-ai-status-actions { flex-wrap: wrap; gap: 2px; }
  .global-ai-status-actions :deep(button) { padding-inline: 7px; }
  .global-ai-capability-grid { grid-template-columns: 1fr; }
  .global-ai-onboarding { gap: 10px; }
  .global-ai-quick-row {
    max-height: 68px;
    overflow-y: auto;
    scrollbar-width: thin;
  }
  .global-ai-sessions-row {
    flex: none;
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 4px;
    scrollbar-width: thin;
  }
  .global-ai-quick-chip { max-width: 100%; font-size: var(--app-font-xs); padding-inline: 8px; }
  .global-ai-messages { padding: 6px; }
  .global-ai-msg { padding: 8px; }
  .global-ai-ref-toolbar { gap: 6px 10px; }
  .global-ai-textarea { min-height: 68px; }
  .global-ai-composer__btns { flex: none; }
  .ai-code-block__head, .ai-code-block__actions { flex-wrap: wrap; gap: 5px; }
}
</style>
