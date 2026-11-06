import { ref, computed, watchEffect, unref } from 'vue'
import { useTiptapEditor } from '@/hooks/use-tiptap-editor'
import { Link as LinkIcon } from 'lucide-vue-next'
import { isMarkInSchema, isNodeTypeSelected, sanitizeUrl } from '@/lib/tiptap-utils'
import type { Editor } from '@tiptap/vue-3'
import type { MaybeRef } from 'vue'

/**
 * Checks if a link can be set in the current editor state
 */
export function canSetLink(editor: Editor | null) {
  if (!editor || !editor.isEditable) return false

  // The third argument 'true' checks whether the current selection is inside an image caption
  if (isNodeTypeSelected(editor, ['image'])) return false
  return editor.can().setMark('link')
}

/**
 * Checks if a link is currently active in the editor
 */
export function isLinkActive(editor: Editor | null) {
  if (!editor || !editor.isEditable) return false
  return editor.isActive('link')
}

/**
 * Determines if the link button should be shown
 */
export function shouldShowLinkButton(props: { editor: Editor | null, hideWhenUnavailable?: boolean }) {
  const { editor, hideWhenUnavailable } = props

  const linkInSchema = editor ? isMarkInSchema(editor, 'link') : false

  if (!linkInSchema || !editor) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive('code')) {
    return canSetLink(editor)
  }

  return true
}

/**
 * Custom hook for handling link operations in a Tiptap editor
 */
export function useLinkHandler(props: { editor: MaybeRef<Editor | null> }) {
  const { editor } = props
  const url = ref<string>('')

  const updateLinkState = () => {
    const ed = unref(editor)
    if (!ed) return
    const { href } = ed.getAttributes('link')
    url.value = href || ''
  }

  watchEffect((onCleanup) => {
    const ed = unref(editor)
    if (!ed) return

    updateLinkState()
    ed.on('selectionUpdate', updateLinkState)

    onCleanup(() => {
      ed.off('selectionUpdate', updateLinkState)
    })
  })

  const setLink = () => {
    const ed = unref(editor)
    if (!url.value || !ed) return

    const { selection } = ed.state
    const isEmpty = selection.empty

    let chain = ed.chain().focus()

    chain = chain.extendMarkRange('link').setLink({ href: url.value })

    if (isEmpty) {
      chain = chain.insertContent({ type: 'text', text: url.value })
    }

    chain.run()

    url.value = ''
  }

  const removeLink = () => {
    const ed = unref(editor)
    if (!ed) return
    ed
      .chain()
      .focus()
      .extendMarkRange('link')
      .unsetLink()
      .setMeta('preventAutolink', true)
      .run()
    url.value = ''
  }

  const openLink = (target = '_blank', features = 'noopener,noreferrer') => {
    if (!url.value) return

    const safeUrl = sanitizeUrl(url.value)
    if (safeUrl !== '#') {
      window.open(safeUrl, target, features)
    }
  }

  return {
    url,
    setUrl: (newUrl: string) => { url.value = newUrl },
    setLink,
    removeLink,
    openLink,
  }
}

/**
 * Custom hook for link popover state management
 */
export function useLinkState(props: { editor: MaybeRef<Editor | null>, hideWhenUnavailable?: boolean }) {
  const { editor, hideWhenUnavailable = false } = props

  const canSet = computed(() => canSetLink(unref(editor)))
  const isActive = computed(() => isLinkActive(unref(editor)))
  const isVisible = ref(true)

  const updateVisibility = () => {
    const ed = unref(editor)
    if (!ed) return
    isVisible.value = shouldShowLinkButton({
      editor: ed,
      hideWhenUnavailable,
    })
  }

  watchEffect((onCleanup) => {
    const ed = unref(editor)
    if (!ed) return

    updateVisibility()
    ed.on('selectionUpdate', updateVisibility)

    onCleanup(() => {
      ed.off('selectionUpdate', updateVisibility)
    })
  })

  return {
    isVisible,
    canSet,
    isActive,
  }
}

/**
 * Main hook that provides link popover functionality for Tiptap editor
 */
export function useLinkPopover(config: {
  editor?: MaybeRef<Editor | null>
  hideWhenUnavailable?: boolean
} = {}) {
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
  } = config

  const { editor } = useTiptapEditor(providedEditor)

  const { isVisible, canSet, isActive } = useLinkState({
    editor: editor,
    hideWhenUnavailable,
  })

  const { url, setUrl, setLink, removeLink, openLink } = useLinkHandler({
    editor: editor,
  })

  return {
    isVisible,
    canSet,
    isActive,
    label: 'Link',
    Icon: LinkIcon,
    url,
    setUrl,
    setLink,
    removeLink,
    openLink,
  }
}
