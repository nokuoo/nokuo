<template>
  <div v-if="isOpen" class="ai-menu-wrapper" :style="menuStyle" ref="menuRef">
    <div class="ai-menu-card">
      
      <!-- Input Area -->
      <div v-if="!isLoading" class="ai-input-area">
        <div class="input-header">
          <Sparkles :size="16" class="ai-icon" />
          <span class="ai-title">{{ $t('editor.ai.title') }}</span>
        </div>
        <textarea
          v-model="prompt"
          class="ai-textarea"
          :placeholder="$t('editor.ai.placeholder')"
          @keydown.enter.prevent="submitPrompt"
          ref="textareaRef"
          rows="1"
        ></textarea>
        <div class="input-footer">
           <span class="hint">{{ $t('editor.ai.hint') }}</span>
        </div>
      </div>

      <!-- Progress Area -->
      <div v-else class="ai-progress-area">
        <div class="spinner">
           <div class="dot"></div><div class="dot"></div><div class="dot"></div>
        </div>
        <span class="loading-text">{{ $t('editor.ai.writing') }}</span>
        <button class="stop-btn" @click="stopGeneration">
          <Square :size="12" fill="currentColor" />
        </button>
      </div>

      <!-- Action List (when not loading) -->
      <div v-if="!isLoading && !hasResult" class="ai-actions-list">
        <div class="group-label">{{ $t('editor.ai.editReview') }}</div>
        
        <button class="menu-item" @click="runAction('fixSpelling')">
          <CheckCheck :size="14" />
          <span>{{ $t('editor.ai.fixSpelling') }}</span>
        </button>
        <button class="menu-item" @click="runAction('improve')">
          <Wand2 :size="14" />
          <span>{{ $t('editor.ai.improve') }}</span>
        </button>
        <button class="menu-item" @click="runAction('shorter')">
          <Minimize2 :size="14" />
          <span>{{ $t('editor.ai.makeShorter') }}</span>
        </button>
        <button class="menu-item" @click="runAction('longer')">
          <Maximize2 :size="14" />
          <span>{{ $t('editor.ai.makeLonger') }}</span>
        </button>

        <div class="divider"></div>
        
        <div class="group-label">{{ $t('editor.ai.generate') }}</div>
        <button class="menu-item" @click="runAction('summarize')">
          <FileText :size="14" />
          <span>{{ $t('editor.ai.summarize') }}</span>
        </button>
        <button class="menu-item" @click="runAction('continue')">
          <PenLine :size="14" />
          <span>{{ $t('editor.ai.continue') }}</span>
        </button>
      </div>

      <!-- Result Actions (Accept/Discard) -->
      <div v-if="hasResult && !isLoading" class="result-actions">
        <div class="divider"></div>
        <div class="actions-row">
           <button class="action-btn primary" @click="acceptResult">
             <Check :size="14" />
             <span>{{ $t('editor.ai.keep') }}</span>
           </button>
           <button class="action-btn" @click="insertBelow">
             <ArrowDown :size="14" />
             <span>{{ $t('editor.ai.insertBelow') }}</span>
           </button>
           <button class="action-btn" @click="discardResult">
             <X :size="14" />
             <span>{{ $t('editor.ai.discard') }}</span>
           </button>
           <button class="action-btn" @click="tryAgain">
             <RefreshCw :size="14" />
             <span>{{ $t('editor.ai.tryAgain') }}</span>
           </button>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { Editor } from '@tiptap/vue-3'
import { 
  Sparkles, CheckCheck, Wand2, Minimize2, Maximize2, 
  FileText, PenLine, Square, Check, X, RefreshCw, ArrowDown
} from 'lucide-vue-next'
import { aiService } from '@/services/ai-service'
import { useOnClickOutside } from '@/hooks/use-on-click-outside'

const props = defineProps<{
  editor: Editor
}>()

const isOpen = ref(false)
const prompt = ref('')
const isLoading = ref(false)
const hasResult = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const menuPosition = ref({ top: 0, left: 0 })
const lastSelection = ref<any>(null)
const generatedContent = ref('')
const originalText = ref('')
const abortController = ref<AbortController | null>(null)

const toggleMenu = () => {
  if (isOpen.value) {
    closeMenu()
  } else {
    openMenu()
  }
}

const openMenu = () => {
  const { from, to, empty } = props.editor.state.selection
  if (empty) return // Only open on selection for now

  // Calculate position
  const start = props.editor.view.coordsAtPos(from)
  const end = props.editor.view.coordsAtPos(to)
  const left = Math.max((start.left + end.left) / 2, 0)
  const top = end.bottom + 10

  menuPosition.value = { top, left }
  isOpen.value = true
  lastSelection.value = { from, to }
  
  nextTick(() => {
    textareaRef.value?.focus()
  })
}

useOnClickOutside(menuRef, () => {
  if (isOpen.value) {
    closeMenu()
  }
})

const closeMenu = () => {
  isOpen.value = false
  prompt.value = ''
  isLoading.value = false
  hasResult.value = false
  generatedContent.value = ''
  originalText.value = ''
}

const menuStyle = computed(() => ({
  top: `${menuPosition.value.top}px`,
  left: `${menuPosition.value.left}px`,
  transform: 'translateX(-50%)'
}))

const submitPrompt = () => {
  if (!prompt.value.trim()) return
  runAction('custom', prompt.value)
}

const runAction = async (action: string, customPrompt?: string) => {
  isLoading.value = true
  const { from, to } = lastSelection.value
  
  // Save original text
  originalText.value = props.editor.state.doc.textBetween(from, to, ' ')
  
  // Clear generated content
  generatedContent.value = ''
  
  // Abort any previous stream
  abortController.value?.abort()
  abortController.value = new AbortController()
  const signal = abortController.value.signal
  
  // Select and delete original content to prepare for streaming
  props.editor.chain()
    .focus()
    .setTextSelection({ from, to })
    .deleteSelection()
    .run()
  
  try {
    await aiService.stream(customPrompt || action, (chunk) => {
      if (signal.aborted) return
      generatedContent.value += chunk
      props.editor.chain().insertContent(chunk).run()
    })
      
    if (!signal.aborted) {
      hasResult.value = true
    }
  } catch (e) {
    if (!signal.aborted) {
      console.error(e)
      discardResult()
    }
  } finally {
    isLoading.value = false
    abortController.value = null
  }
}

const stopGeneration = () => {
  abortController.value?.abort()
  isLoading.value = false
  if (generatedContent.value) {
    hasResult.value = true
  }
}

const acceptResult = () => {
  closeMenu()
}

const discardResult = () => {
  if (!generatedContent.value) {
    closeMenu()
    return
  }
  
  const { from } = lastSelection.value
  const length = generatedContent.value.length // This is an approximation if markdown is involved, but for plain text stream it's close.
  // Actually, better to select from start to current cursor?
  // Or just delete the range we think we inserted.
  // Since we just streamed, the cursor should be at the end.
  // So we can select from 'from' to cursor.
  
  const currentPos = props.editor.state.selection.to
  
  props.editor.chain()
    .focus()
    .setTextSelection({ from, to: currentPos })
    .deleteSelection()
    .insertContent(originalText.value)
    .run()
    
  closeMenu()
}

const insertBelow = () => {
  const { from } = lastSelection.value
  const currentPos = props.editor.state.selection.to
  
  // 1. Delete generated content (restore state roughly)
  props.editor.chain()
    .focus()
    .setTextSelection({ from, to: currentPos })
    .deleteSelection()
    // 2. Insert original text
    .insertContent(originalText.value)
    // 3. Insert newline and generated content
    .insertContent('\n\n')
    .insertContent(generatedContent.value)
    .run()
    
  closeMenu()
}

const tryAgain = () => {
  discardResult()
  // Wait for restore then reopen?
  // Or just undo and keep menu open?
  // Current discardResult closes menu.
  // Let's modify discardResult to optional close.
  // For now, simpler:
  
  // Manually undo the generation
  const { from } = lastSelection.value
  const currentPos = props.editor.state.selection.to
  props.editor.chain()
    .focus()
    .setTextSelection({ from, to: currentPos })
    .deleteSelection()
    .insertContent(originalText.value)
    .run()
    
  hasResult.value = false
  generatedContent.value = ''
  // Menu stays open
}

// Expose open method to parent
defineExpose({ toggleMenu })

// 选区丢失保护：避免空选区继续操作
watch(() => props.editor.state.selection, () => {
  if (isOpen.value && props.editor.state.selection.empty) {
    if (isLoading.value && !hasResult.value) {
      abortController.value?.abort()
      isLoading.value = false
      closeMenu()
    }
  }
})

// Auto-resize textarea
watch(prompt, () => {
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
    textareaRef.value.style.height = textareaRef.value.scrollHeight + 'px'
  }
})

// Close on click outside
useOnClickOutside(menuRef, (e) => {
  if (isOpen.value) {
    // Check if clicked trigger button (handled by parent usually, but good to be safe)
    closeMenu()
  }
}, 'mousedown')
</script>

<style scoped>
.ai-menu-wrapper {
  position: fixed; /* Fixed to viewport */
  z-index: 9999;
  width: 320px;
}

.ai-menu-card {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 10px;
  box-shadow: var(--app-shadow-popover);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.ai-input-area {
  padding: 12px;
  background: transparent;
}

.input-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  color: var(--app-text-primary);
  font-weight: 600;
  font-size: 13px;
}

.ai-textarea {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 8px;
  font-size: 13px;
  resize: none;
  outline: none;
  font-family: inherit;
  min-height: 36px;
  max-height: 120px;
  background: var(--app-surface);
  color: var(--app-text-primary);
}

.ai-textarea:focus {
  border-color: var(--app-accent);
  box-shadow: 0 0 0 2px var(--app-focus-ring);
}

.input-footer {
  margin-top: 4px;
  text-align: right;
}

.hint {
  font-size: 10px;
  color: var(--app-text-muted);
}

.ai-actions-list {
  padding: 4px;
  max-height: 300px;
  overflow-y: auto;
}

.group-label {
  font-size: 11px;
  color: var(--app-text-muted);
  font-weight: 600;
  padding: 4px 8px;
  text-transform: uppercase;
  margin-top: 4px;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
  border-radius: 6px;
  font-size: 13px;
  color: var(--app-text-primary);
  transition: background 0.1s;
}

.menu-item:hover {
  background: var(--app-surface-hover);
}

.divider {
  height: 1px;
  background: var(--app-border-soft);
  margin: 4px 8px;
}

.ai-progress-area {
  padding: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: center;
  color: var(--app-text-primary);
}

.spinner {
  display: flex;
  gap: 4px;
}

.dot {
  width: 6px;
  height: 6px;
  background: currentColor;
  border-radius: 50%;
  animation: bounce 1.4s infinite ease-in-out both;
}

.dot:nth-child(1) { animation-delay: -0.32s; }
.dot:nth-child(2) { animation-delay: -0.16s; }

@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}

.loading-text {
  font-size: 13px;
  font-weight: 500;
}

.stop-btn {
  margin-left: auto;
  border: none;
  background: none;
  cursor: pointer;
  color: var(--app-text-muted);
  padding: 4px;
}

.stop-btn:hover {
  color: var(--app-danger);
}

.result-actions {
  padding: 8px;
}

.actions-row {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  border-radius: 8px;
  font-size: 12px;
  cursor: pointer;
}

.action-btn:hover {
  background: var(--app-surface-hover);
}

.action-btn.primary {
  background: var(--app-accent);
  color: var(--app-text-inverse);
  border-color: var(--app-accent);
}

.action-btn.primary:hover {
  background: var(--app-accent-strong);
}
</style>
