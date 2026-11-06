import { computed } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import {
  applyEditorBackgroundColor,
  applyEditorTextColor,
  getEditorBackgroundColor,
  getEditorTextColor,
} from '../../commands/editor-format-commands'

interface UseColorTextProps {
  editor: Editor
  textColor: string
  label: string
  onApplied?: (params: { color: string, label: string }) => void
}

export function useColorText(props: UseColorTextProps) {
  const isActive = computed(() => {
    const { editor, textColor } = props
    if (!editor) return false

    const currentColor = getEditorTextColor(editor)
    if (textColor === 'inherit') {
        return !currentColor
    }
    return currentColor === textColor
  })

  const handleColorText = () => {
    const { editor, textColor, label, onApplied } = props
    if (!editor) return

    applyEditorTextColor(editor, textColor === 'inherit' ? null : textColor)

    onApplied?.({ color: textColor, label })
  }

  return {
    isActive,
    handleColorText,
    label: props.label
  }
}

interface UseColorHighlightProps {
  editor: Editor
  highlightColor: string
  label: string
  mode?: 'mark' | 'node' // Tiptap usually distinguishes highlight (mark) and node background
  onApplied?: (params: { color: string, label: string }) => void
}

export function useColorHighlight(props: UseColorHighlightProps) {
  const isActive = computed(() => {
    const { editor, highlightColor } = props
    if (!editor) return false

    const currentColor = getEditorBackgroundColor(editor)
    if (highlightColor === 'inherit' || highlightColor === 'transparent') {
        return !currentColor
    }
    return currentColor === highlightColor
  })

  const handleColorHighlight = () => {
    const { editor, highlightColor, label, onApplied } = props
    if (!editor) return

    applyEditorBackgroundColor(
      editor,
      highlightColor === 'inherit' || highlightColor === 'transparent'
        ? null
        : highlightColor,
    )
    
    onApplied?.({ color: highlightColor, label })
  }

  return {
    isActive,
    handleColorHighlight,
    label: props.label
  }
}
