import {
  ref,
  computed,
  watchEffect,
  onBeforeUnmount,
  provide,
  inject,
  shallowRef,
  triggerRef
} from 'vue'
import { getSelectedDOMElement } from '@/lib/tiptap-advanced-utils'
import {
  findPrioritizedAIElement,
  cleanupFallbackAnchors,
} from './ai-menu-utils'

export const AiMenuStateSymbol = Symbol('AiMenuState')

export interface AiMenuState {
  isOpen: boolean
  tone?: string
  language: string
  shouldShowInput: boolean
  inputIsFocused: boolean
  fallbackAnchor: { element: HTMLElement | null; rect: DOMRect | null }
}

export const initialState: AiMenuState = {
  isOpen: false,
  tone: undefined,
  language: 'en',
  shouldShowInput: true,
  inputIsFocused: false,
  fallbackAnchor: { element: null, rect: null },
}

export function useAiMenuState() {
  const context = inject<{ state: any, updateState: any, reset: any, setFallbackAnchor: any }>(AiMenuStateSymbol)

  if (!context) {
    throw new Error('useAiMenuState must be used within an AiMenuStateProvider')
  }

  return context
}

export function useAiMenuStateProvider() {
  const state = ref<AiMenuState>({ ...initialState })

  const updateState = (updates: Partial<AiMenuState>) => {
    state.value = { ...state.value, ...updates }
  }

  const setFallbackAnchor = (element: HTMLElement | null, rect?: DOMRect | null) => {
    const anchorRect = rect || element?.getBoundingClientRect() || null
    updateState({
      fallbackAnchor: { element, rect: anchorRect },
    })
  }

  const reset = () => {
    state.value = { ...initialState }
    cleanupFallbackAnchors()
  }

  provide(AiMenuStateSymbol, {
    state,
    updateState,
    setFallbackAnchor,
    reset,
  })

  return { state, updateState, setFallbackAnchor, reset }
}

export function useAiContentTracker({
  editor,
  aiGenerationActive,
  setAnchorElement,
  fallbackAnchor
}: { editor: any, aiGenerationActive: any, setAnchorElement: any, fallbackAnchor: any }) {
  const fallbackAnchorRef = shallowRef<HTMLElement | null>(null)

  const handleTransaction = () => {
      if (!editor.value) return 
      
      const aiStorage = editor.value.storage.ai || editor.value.storage.aiAdvanced

      if (aiStorage?.state === 'loading') {
        const aiMarkedElement = findPrioritizedAIElement(editor.value)

        if (aiMarkedElement && aiMarkedElement !== editor.value.view.dom) {
          if (fallbackAnchorRef.value) {
            fallbackAnchorRef.value.remove()
            fallbackAnchorRef.value = null
          }
          setAnchorElement(aiMarkedElement)
        }
      }
  }

  watchEffect((onCleanup) => {
     const ed = editor.value
     const active = aiGenerationActive.value

     if (!ed || !active) return

     ed.on('transaction', handleTransaction)
     
     onCleanup(() => {
         ed.off('transaction', handleTransaction)
     })
  })

  onBeforeUnmount(() => {
    if (fallbackAnchorRef.value) {
        fallbackAnchorRef.value.remove()
        fallbackAnchorRef.value = null
    }
  })
}

export function useTextSelectionTracker({
  editor,
  aiGenerationActive,
  showMenuAtElement,
  setMenuVisible,
  onSelectionChange,
  prevent
}: { editor: any, aiGenerationActive: any, showMenuAtElement: any, setMenuVisible: any, onSelectionChange?: any, prevent?: any }) {
  
  const handleTransaction = ({ transaction }: any) => {
      if (transaction.selection?.empty) return

      const selectedElement = getSelectedDOMElement(editor.value)
      // Check if we should show: must have element and AI active?
      // Wait, original hook: shouldShow = Boolean(selectedElement && aiGenerationActive)
      // Actually usually menu shows on selection, AI active means "enabled" or plugin available?
      // Assuming 'aiGenerationActive' means feature is enabled or we are not currently generating.
      
      const shouldShow = Boolean(selectedElement && aiGenerationActive.value)

      setMenuVisible(shouldShow)

      if (shouldShow && selectedElement) {
        const rect = selectedElement.getBoundingClientRect()
        onSelectionChange?.(selectedElement, rect)
        showMenuAtElement(selectedElement)
      }
  }

  watchEffect((onCleanup) => {
     const ed = editor.value
     const active = aiGenerationActive.value
     const isPrevented = prevent?.value

     if (!ed || !active || isPrevented) return

     ed.on('transaction', handleTransaction)
     
     onCleanup(() => {
         ed.off('transaction', handleTransaction)
     })
  })
}
