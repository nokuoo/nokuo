import { unref, type Ref, type MaybeRef } from 'vue'
import { useEventListener, type EventType } from './use-event-listener'

/**
 * Custom hook that handles clicks outside a specified element.
 * @param ref - The Vue ref object(s) representing the element(s) to watch for outside clicks.
 * @param handler - The callback function to be executed when a click outside the element occurs.
 * @param eventType - The mouse event type to listen for (optional, default is 'mousedown').
 * @param eventListenerOptions - The options object to be passed to the `addEventListener` method (optional).
 * @returns {void}
 */
export function useOnClickOutside(
  ref: MaybeRef<HTMLElement | null | undefined> | MaybeRef<HTMLElement | null | undefined>[],
  handler: (event: Event) => void,
  eventType: EventType = "mousedown",
  eventListenerOptions: boolean | AddEventListenerOptions = {}
) {
  useEventListener(eventType, (event) => {
    const target = event.target as Node

    // Do nothing if the target is not connected element with document
    if (!target || !target.isConnected) {
      return
    }

    const isOutside = Array.isArray(ref)
      ? ref
          .filter((r) => Boolean(unref(r)))
          .every((r) => {
            const el = unref(r)
            return el && !el.contains(target)
          })
      : unref(ref) && !unref(ref)?.contains(target)

    if (isOutside) {
      handler(event)
    }
  }, undefined, eventListenerOptions)
}
