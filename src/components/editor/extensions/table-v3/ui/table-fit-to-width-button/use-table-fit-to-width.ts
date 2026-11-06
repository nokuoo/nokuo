import { computed, unref, type Ref } from 'vue'
import { isExtensionAvailable } from "@/lib/tiptap-utils"
import {
  getTable,
  fitTableToAvailableWidth,
  RESIZE_MIN_WIDTH,
} from "../../lib/tiptap-table-utils"
import type { Editor } from '@tiptap/vue-3'
import { MoveHorizontal as MoveHorizontalIcon } from 'lucide-vue-next'

const REQUIRED_EXTENSIONS = ["table"]

function canFitTableToWidth(editor: Editor) {
  if (
    !editor ||
    !editor.isEditable ||
    !isExtensionAvailable(editor, REQUIRED_EXTENSIONS)
  ) {
    return false
  }

  try {
    return (editor.isActive("table") ||
    editor.isActive("tableCell") || editor.isActive("tableHeader"));
  } catch {
    return false
  }
}

function setTableAutoWidth(editor: Editor) {
  if (!canFitTableToWidth(editor) || !editor) return false

  try {
    const table = getTable(editor)
    if (!table) return false

    return fitTableToAvailableWidth(editor, table.pos, RESIZE_MIN_WIDTH)
  } catch (error) {
    console.error("Error setting table auto width:", error)
    return false
  }
}

function tableFitToWidth({ editor }: { editor: Editor }) {
  if (!canFitTableToWidth(editor) || !editor) {
    return false
  }

  try {
    return setTableAutoWidth(editor);
  } catch (error) {
    console.error("Error adjusting table width:", error)
    return false
  }
}

interface UseTableFitToWidthProps {
  editor: Editor | Ref<Editor | undefined> | undefined
  hideWhenUnavailable?: boolean
  onWidthAdjusted?: () => void
}

export function useTableFitToWidth(props: UseTableFitToWidthProps = { editor: undefined }) {
  const editor = computed(() => unref(props.editor))

  const isVisible = computed(() => {
    if (!editor.value || !editor.value.isEditable) return false
    if (!isExtensionAvailable(editor.value, REQUIRED_EXTENSIONS)) return false
    
    if (props.hideWhenUnavailable) {
      return canFitTableToWidth(editor.value)
    }
    return true
  })

  const canPerformAction = computed(() => {
    if (!editor.value) return false
    return canFitTableToWidth(editor.value)
  })

  const handleFitToWidth = () => {
    if (!editor.value) return false
    const success = tableFitToWidth({ editor: editor.value })
    if (success) props.onWidthAdjusted?.()
    return success
  }

  const label = "Fit to width"
  const Icon = MoveHorizontalIcon

  return {
    isVisible,
    canFitToWidth: canPerformAction,
    handleFitToWidth,
    label,
    Icon,
  }
}
