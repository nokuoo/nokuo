import { ref, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import type { EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

interface UseFloatingEditorMenusOptions {
  editor: Ref<Editor | undefined>
}

export const useFloatingEditorMenus = (options: UseFloatingEditorMenusOptions) => {
  const { editor } = options

  const aiMenuRef = ref()
  const isAiMenuOpen = ref(false)
  const dragHandlePos = ref<number | null>(null)
  const isDragHandleMenuOpen = ref(false)

  const shouldShowBubbleMenu = (props: {
    editor: Editor
    view: EditorView
    state: EditorState
    from: number
    to: number
  }): boolean => {
    const { editor: ed, view, state } = props
    const { selection } = state
    const { empty } = selection

    if (empty || !view.hasFocus()) {
      return false
    }

    // Don't show if SecretBlock or ServiceBlock is selected (NodeSelection)
    const selNode = (selection as any).node
    if (selNode && ['secretBlock', 'serviceBlock'].includes(selNode.type.name)) {
      return false
    }

    // Don't show if cursor is inside SecretBlock or ServiceBlock
    if (ed.isActive('secretBlock') || ed.isActive('serviceBlock')) {
      return false
    }

    return true
  }

  const onDragHandleNodeChange = ({ pos, node }: { pos: number | null; node: any }) => {
    const normalizedPos = typeof pos === 'number' && pos >= 0 ? pos : null
    dragHandlePos.value = normalizedPos
    if (normalizedPos === null) {
      isDragHandleMenuOpen.value = false
      editor.value?.commands.setLockDragHandle(false)
    }
  }

  const handleDragMenuState = (isOpen: boolean) => {
    isDragHandleMenuOpen.value = isOpen
    editor.value?.commands.setLockDragHandle(isOpen)
  }

  const handleDragStart = () => {
    editor.value?.commands.setIsDragging?.(true)
    editor.value?.commands.setLockDragHandle(true)
  }

  const handleDragEnd = () => {
    editor.value?.commands.setIsDragging?.(false)
    editor.value?.commands.setLockDragHandle(false)
  }

  /** 在 editor onCreate 中调用，绑定 AI Menu 自定义 DOM 事件 */
  const bindAiMenuListener = (dom: HTMLElement) => {
    const handleOpenAiMenu = () => {
      aiMenuRef.value?.toggleMenu()
    }

    dom.addEventListener('open-ai-menu', handleOpenAiMenu)
    return () => {
      dom.removeEventListener('open-ai-menu', handleOpenAiMenu)
    }
  }

  return {
    aiMenuRef,
    isAiMenuOpen,
    dragHandlePos,
    isDragHandleMenuOpen,
    shouldShowBubbleMenu,
    onDragHandleNodeChange,
    handleDragMenuState,
    handleDragStart,
    handleDragEnd,
    bindAiMenuListener,
  }
}
