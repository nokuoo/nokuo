<template>
  <div v-if="isVisible" ref="menuRef" class="tiptap-ai-menu" :style="menuStyle">
     <div class="tiptap-ai-menu-header">
       <Sparkles class="size-4 ai-menu-title-icon mr-2" />
       <span class="font-medium text-sm">{{ $t('editor.ai.title') }}</span>
     </div>
     <div class="tiptap-ai-menu-content">
        <AiMenuInput
          v-model="promptValue"
          :placeholder="$t('editor.ai.placeholder')"
          :auto-focus="true"
          @submit="handleSubmit"
          @close="handleClose"
          @empty-blur="handleClose"
        />
        <AiMenuActions
          @action="handleAction"
        />
        <AiMenuItems
          :language="language"
          :tone="tone"
          @change-language="handleLanguageChange"
          @change-tone="handleToneChange"
        />
     </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { Editor } from '@tiptap/vue-3'
import { Sparkles } from 'lucide-vue-next'
import { useFloatingElement } from '@/hooks/use-floating-element'
import { useAiMenuStateProvider, useAiContentTracker } from './ai-menu-hooks'
import AiMenuInput from './ai-menu-input/AiMenuInput.vue'
import AiMenuActions from './ai-menu-actions/AiMenuActions.vue'
import AiMenuItems from './ai-menu-items/AiMenuItems.vue'
import { aiService } from '@/services/ai-service'
import { getSelectedDOMElement } from '@/lib/tiptap-advanced-utils'

import './ai-menu.scss'

const props = defineProps<{
  editor: Editor
}>()

const emit = defineEmits<{
  (e: 'update:visible', visible: boolean): void
}>()

const menuRef = ref<HTMLElement | null>(null)
const isVisible = ref(false)
const anchorElement = ref<HTMLElement | null>(null)
const promptValue = ref('')
const language = ref('en')
const tone = ref('casual')

// Initialize state
const { state, updateState } = useAiMenuStateProvider()

const editorRef = computed(() => props.editor)
const aiGenerationActive = computed(() => true)
// const preventTracker = computed(() => false)

// Setup floating
const { style: menuStyle } = useFloatingElement(isVisible, anchorElement, {
    placement: 'bottom-start',
    offset: 10
})

const showMenuAtElement = (el: HTMLElement) => {
    anchorElement.value = el
    isVisible.value = true
    emit('update:visible', true)
}

const setMenuVisible = (visible: boolean) => {
    isVisible.value = visible
    emit('update:visible', visible)
}

const handleSubmit = async () => {
  if (!promptValue.value || !props.editor) return
  
  const currentPrompt = promptValue.value
  promptValue.value = ''
  isVisible.value = false
  emit('update:visible', false)
  
  // If selection is not empty, we might want to replace it
  // For now, let's always delete selection if it exists to simulate "Rewrite/Replace"
  if (!props.editor.state.selection.empty) {
    props.editor.chain().focus().deleteSelection().run()
  }
  
  await aiService.stream(currentPrompt, (chunk) => {
    // Insert chunk at current cursor position
    props.editor.commands.insertContent(chunk)
  })
}

const handleClose = () => {
  isVisible.value = false
  promptValue.value = ''
  emit('update:visible', false)
}

const handleAction = (action: string) => {
  console.log('AI Action:', action)
  // Execute the specific AI action
}

const handleLanguageChange = (newLanguage: string) => {
  language.value = newLanguage
  updateState({ language: newLanguage })
}

const handleToneChange = (newTone: string) => {
  tone.value = newTone
  updateState({ tone: newTone })
}

const toggleMenu = () => {
  if (isVisible.value) {
    handleClose()
    return
  }

  // Try to find the selected element
  const domElement = getSelectedDOMElement(props.editor)
  if (domElement) {
    showMenuAtElement(domElement as HTMLElement)
  } else {
    // Fallback for cursor position
    const { from } = props.editor.state.selection
    const dom = props.editor.view.domAtPos(from).node as HTMLElement
    const el = dom.nodeType === 3 ? dom.parentElement : dom
    if (el) {
      showMenuAtElement(el as HTMLElement)
    }
  }
}

defineExpose({
  toggleMenu
})

// Trackers
// Disable automatic text selection tracker to avoid conflict with Bubble Menu
/*
useTextSelectionTracker({
    editor: editorRef,
    aiGenerationActive,
    showMenuAtElement,
    setMenuVisible,
    prevent: preventTracker
})
*/

useAiContentTracker({
    editor: editorRef,
    aiGenerationActive,
    setAnchorElement: (el: HTMLElement) => { anchorElement.value = el },
    fallbackAnchor: computed(() => state.value.fallbackAnchor)
})

</script>

<style scoped>
.tiptap-ai-menu {
  background: var(--app-surface-elevated);
  border: 1px solid var(--app-border);
  border-radius: 8px;
  box-shadow: var(--app-shadow-popover);
  width: 400px;
  z-index: 1000;
  overflow: hidden;
}

.tiptap-ai-menu-header {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background: var(--app-surface-muted);
  border-bottom: 1px solid var(--app-border-soft);
  color: var(--app-text-primary);
}

.ai-menu-title-icon {
  color: var(--app-text-secondary);
}

.tiptap-ai-menu-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
