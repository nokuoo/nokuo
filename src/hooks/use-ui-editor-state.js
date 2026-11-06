import { computed } from 'vue'
import { defaultUiState } from '@/components/tiptap-extension/ui-state-extension'

/**
 * Hook to access UI state from the editor storage
 */
export function useUiEditorState(editor) {
  return computed(() => {
    if (!editor || !editor.value) return defaultUiState

    const state = editor.value.storage.uiState
    if (!state) {
      console.warn(
        'Editor storage uiState is not initialized. Ensure you have the uiState extension added to your editor.'
      )
      return defaultUiState
    }

    return { ...defaultUiState, ...state }
  })
}

export default useUiEditorState
