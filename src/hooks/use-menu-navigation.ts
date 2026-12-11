import { ref, watch, watchEffect, type Ref, computed, unref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { useEventListener } from './use-event-listener'

type Orientation = 'horizontal' | 'vertical' | 'both'

interface MenuNavigationOptions<T> {
  /**
   * The Tiptap editor instance, if using with a Tiptap editor.
   */
  editor?: Editor | null
  /**
   * Reference to the container element for handling keyboard events.
   */
  containerRef?: Ref<HTMLElement | null>
  /**
   * Search query that affects the selected item.
   */
  query?: string | Ref<string | undefined>
  /**
   * Array of items to navigate through.
   */
  items: T[] | Ref<T[]>
  /**
   * Callback fired when an item is selected.
   */
  onSelect?: (item: T) => void
  /**
   * Callback fired when the menu should close.
   */
  onClose?: () => void
  /**
   * The navigation orientation of the menu.
   * @default "vertical"
   */
  orientation?: Orientation
  /**
   * Whether to automatically select the first item when the menu opens.
   * @default true
   */
  autoSelectFirstItem?: boolean
}

export function useMenuNavigation<T>(options: MenuNavigationOptions<T>) {
  const {
    editor,
    containerRef,
    query,
    items: itemsProp,
    onSelect,
    onClose,
    orientation = 'vertical',
    autoSelectFirstItem = true,
  } = options

  const selectedIndex = ref<number>(autoSelectFirstItem ? 0 : -1)

  const getItems = () => {
    return Array.isArray(itemsProp) ? itemsProp : itemsProp.value
  }

  const target = computed(() => {
    if (editor) {
      return editor.view.dom
    }
    return unref(containerRef)
  })

  const handleKeyboardNavigation = (event: KeyboardEvent) => {
    const items = getItems()
    if (!items.length) return false

    const moveNext = () => {
      if (selectedIndex.value === -1) {
        selectedIndex.value = 0
      } else {
        selectedIndex.value = (selectedIndex.value + 1) % items.length
      }
    }

    const movePrev = () => {
      if (selectedIndex.value === -1) {
        selectedIndex.value = items.length - 1
      } else {
        selectedIndex.value = (selectedIndex.value - 1 + items.length) % items.length
      }
    }

    switch (event.key) {
      case 'ArrowUp': {
        if (orientation === 'horizontal') return false
        event.preventDefault()
        movePrev()
        return true
      }

      case 'ArrowDown': {
        if (orientation === 'horizontal') return false
        event.preventDefault()
        moveNext()
        return true
      }

      case 'ArrowLeft': {
        if (orientation === 'vertical') return false
        event.preventDefault()
        movePrev()
        return true
      }

      case 'ArrowRight': {
        if (orientation === 'vertical') return false
        event.preventDefault()
        moveNext()
        return true
      }

      case 'Tab': {
        event.preventDefault()
        if (event.shiftKey) {
          movePrev()
        } else {
          moveNext()
        }
        return true
      }

      case 'Home': {
        event.preventDefault()
        selectedIndex.value = 0
        return true
      }

      case 'End': {
        event.preventDefault()
        selectedIndex.value = items.length - 1
        return true
      }

      case 'Enter': {
        if (event.isComposing) return false
        event.preventDefault()
        if (selectedIndex.value !== -1 && items[selectedIndex.value]) {
          onSelect?.(items[selectedIndex.value])
        }
        return true
      }

      case 'Escape': {
        event.preventDefault()
        onClose?.()
        return true
      }

      default:
        return false
    }
  }

  useEventListener('keydown', handleKeyboardNavigation, target, true)

  const queryRef = typeof query === 'string' ? ref(query) : query
  if (queryRef) {
    watch(queryRef, () => {
      selectedIndex.value = autoSelectFirstItem ? 0 : -1
    })
  }

  return {
    selectedIndex,
  }
}
