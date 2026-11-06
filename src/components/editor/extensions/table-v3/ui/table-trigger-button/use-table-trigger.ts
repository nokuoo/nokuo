import { ref, computed, unref, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { isExtensionAvailable } from "@/lib/tiptap-utils"
import { t } from '@/i18n'
import { Table as TableIcon } from 'lucide-vue-next'
import { isSelectionInsideTable } from '../../lib/table-cell-guards'

const REQUIRED_EXTENSIONS = ["table"]

export function canInsertTable(editor: Editor) {
  if (!editor || !editor.isEditable) return false
  return isExtensionAvailable(editor, REQUIRED_EXTENSIONS) && !isSelectionInsideTable(editor)
}

export function insertTable(editor: Editor, rows: number, cols: number) {
  if (!editor || !canInsertTable(editor)) return false

  try {
    return editor
      .chain()
      .focus()
      .insertTable({
        rows,
        cols,
        withHeaderRow: false,
      })
      .run();
  } catch (error) {
    console.error("Error inserting table:", error)
    return false
  }
}

export function shouldShowButton(editor: Editor, hideWhenUnavailable: boolean) {
  if (!editor || !editor.isEditable) return false

  const hasExtension = isExtensionAvailable(editor, REQUIRED_EXTENSIONS)
  if (!hasExtension) return false

  return !hideWhenUnavailable || canInsertTable(editor);
}

interface UseTableTriggerButtonProps {
  editor: Editor | Ref<Editor | undefined> | undefined
  hideWhenUnavailable?: boolean
  onInserted?: (rows: number, cols: number) => void
}

export function useTableTriggerButton(props: UseTableTriggerButtonProps) {
  const editor = computed(() => unref(props.editor))
  const isOpen = ref(false)
  const hoveredCell = ref<{ row: number; col: number } | null>(null)

  const isVisible = computed(() => {
    if (!editor.value) return false
    return shouldShowButton(editor.value, props.hideWhenUnavailable || false)
  })

  const canInsert = computed(() => {
    if (!editor.value) return false
    return canInsertTable(editor.value)
  })

  const handleCellHover = (row: number, col: number) => {
    hoveredCell.value = { row, col }
  }

  const handleCellClick = (row: number, col: number) => {
    if (!editor.value) return
    const success = insertTable(editor.value, row + 1, col + 1)
    if (success) {
      isOpen.value = false
      props.onInserted?.(row + 1, col + 1)
    }
  }

  const resetHoveredCell = () => {
    hoveredCell.value = null
  }

  const setIsOpen = (val: boolean) => {
    if (!val) {
      isOpen.value = false
      return
    }

    isOpen.value = canInsert.value
  }

  return {
    isVisible,
    canInsert,
    isOpen,
    setIsOpen,
    hoveredCell,
    handleCellHover,
    handleCellClick,
    resetHoveredCell,
    label: computed(() => t('tableMenu.insertTable')),
    Icon: TableIcon,
  }
}
