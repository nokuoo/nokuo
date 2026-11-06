import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import DragHandle from '../DragHandle.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

const createEditor = () => ({
  state: {
    doc: {
      nodeAt: vi.fn(),
    },
  },
  chain: vi.fn(),
  view: {
    dispatch: vi.fn(),
  },
})

const mountDragHandle = () => mount(DragHandle, {
  props: {
    editor: createEditor() as any,
    nodePos: 1,
  },
  global: {
    mocks: {
      $t: (key: string) => key,
    },
  },
})

describe('DragHandle', () => {
  it.each(['pointerdown', 'mousedown'])(
    'lets %s reach the drag handle plugin without preventing default',
    (eventName) => {
      const wrapper = mountDragHandle()
      const handle = wrapper.get('.drag-handle').element
      const parentListener = vi.fn()
      wrapper.element.addEventListener(eventName, parentListener)

      const event = new Event(eventName, { bubbles: true, cancelable: true })
      handle.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(false)
      expect(parentListener).toHaveBeenCalledTimes(1)
    },
  )

  it('prevents dragstart on the grip to disable content dragging', () => {
    const wrapper = mountDragHandle()
    const handle = wrapper.get('.drag-handle').element

    const event = new Event('dragstart', { bubbles: true, cancelable: true })
    handle.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
  })
})
