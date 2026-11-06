import { computed } from 'vue'

/**
 * Hook that provides access to a Tiptap editor instance.
 *
 * Accepts an optional editor instance directly, or falls back to retrieving
 * the editor from the Tiptap context if available.
 *
 * @param providedEditor - Optional editor instance to use instead of the context editor
 * @returns The provided editor or the editor from context, whichever is available
 */
export function useTiptapEditor(providedEditor) {
  // const { editor: contextEditor } = useCurrentEditor()
  
  const editor = computed(() => {
    return providedEditor // || contextEditor.value
  })

  return {
    editor
  }
}

export default useTiptapEditor
