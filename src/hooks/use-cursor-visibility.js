import { useWindowSize } from "@/hooks/use-window-size"
import { useBodyRect } from "@/hooks/use-element-rect"
import { watch, unref } from "vue"

/**
 * Custom hook that ensures the cursor remains visible when typing in a Tiptap editor.
 * Automatically scrolls the window when the cursor would be hidden by the toolbar.
 *
 * @param options.editor The Tiptap editor instance
 * @param options.overlayHeight Toolbar height to account for
 * @returns The bounding rect of the body
 */
export function useCursorVisibility({
  editor,
  overlayHeight = 0
}) {
  const windowSize = useWindowSize()
  const rect = useBodyRect({
    enabled: true,
    throttleMs: 100,
    useResizeObserver: true,
  })

  const ensureCursorVisibility = () => {
    const editorInstance = unref(editor)
    if (!editorInstance) return

    const { state, view } = editorInstance
    if (!view.hasFocus()) return

    // Get current cursor position coordinates
    const { from } = state.selection
    const cursorCoords = view.coordsAtPos(from)
    const windowHeight = windowSize.value.height

    if (windowHeight < rect.value.height && cursorCoords) {
      const availableSpace = windowHeight - cursorCoords.top

      // If the cursor is hidden behind the overlay or offscreen, scroll it into view
      if (availableSpace < overlayHeight) {
        const targetCursorY = Math.max(windowHeight / 2, overlayHeight)
        const currentScrollY = window.scrollY
        const cursorAbsoluteY = cursorCoords.top + currentScrollY
        const newScrollY = cursorAbsoluteY - targetCursorY

        window.scrollTo({
          top: Math.max(0, newScrollY),
          behavior: "smooth",
        })
      }
    }
  }

  // Watch for changes that might affect visibility
  watch(
    [() => unref(editor)?.state.selection, windowSize, rect],
    () => {
      ensureCursorVisibility()
    },
    { deep: true } // windowSize and rect are refs to objects
  )

  return rect
}
