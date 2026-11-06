import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { useFloatingEditorMenus } from '../use-floating-editor-menus'

describe('useFloatingEditorMenus', () => {
  it('returns cleanup for the AI menu DOM listener', () => {
    const { aiMenuRef, bindAiMenuListener } = useFloatingEditorMenus({ editor: ref() })
    const toggleMenu = vi.fn()
    const dom = document.createElement('div')

    aiMenuRef.value = { toggleMenu }
    const cleanup = bindAiMenuListener(dom)

    dom.dispatchEvent(new Event('open-ai-menu'))
    cleanup()
    dom.dispatchEvent(new Event('open-ai-menu'))

    expect(toggleMenu).toHaveBeenCalledTimes(1)
  })

  it('tracks drag handle drag lifecycle in editor UI state', () => {
    const setLockDragHandle = vi.fn()
    const editor = ref({
      commands: {
        setLockDragHandle,
        setIsDragging: vi.fn(),
      },
    } as any)
    const { handleDragStart, handleDragEnd } = useFloatingEditorMenus({ editor })

    handleDragStart()
    handleDragEnd()

    expect(editor.value.commands.setIsDragging).toHaveBeenNthCalledWith(1, true)
    expect(editor.value.commands.setIsDragging).toHaveBeenNthCalledWith(2, false)
    expect(setLockDragHandle).toHaveBeenNthCalledWith(1, true)
    expect(setLockDragHandle).toHaveBeenNthCalledWith(2, false)
  })
})
