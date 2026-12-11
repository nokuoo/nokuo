import { unref, watchEffect, type MaybeRef } from 'vue'

export type EventType = keyof WindowEventMap | keyof HTMLElementEventMap | keyof DocumentEventMap | string

/**
 * Custom hook that attaches event listeners to DOM elements, the window, or media query lists.
 * @param eventName - The name of the event to listen for.
 * @param handler - The event handler function.
 * @param element - The DOM element or media query list to attach the event listener to (optional).
 * @param options - An options object that specifies characteristics about the event listener (optional).
 */
export function useEventListener(
  eventName: EventType,
  handler: EventListenerOrEventListenerObject,
  element?: MaybeRef<EventTarget | null | undefined>,
  options?: boolean | AddEventListenerOptions
) {
  watchEffect((onCleanup) => {
    const unreffed = unref(element)
    // Default to window ONLY if element is undefined (not provided). 
    // If explicit null is provided, we don't listen.
    const target = unreffed === undefined ? window : unreffed
    
    if (!(target && target.addEventListener)) return
    
    target.addEventListener(eventName, handler, options)
    
    onCleanup(() => {
      target.removeEventListener(eventName, handler, options)
    })
  })
}
