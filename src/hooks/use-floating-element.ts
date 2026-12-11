import { ref, computed, unref, type Ref, type CSSProperties } from 'vue'
import {
  useFloating,
  autoUpdate,
  offset as offsetMiddleware,
  flip as flipMiddleware,
  shift as shiftMiddleware,
  type Placement,
  type UseFloatingOptions,
  type VirtualElement
} from '@floating-ui/vue'

export interface UseFloatingElementOptions extends Partial<UseFloatingOptions> {
  zIndex?: number
  offset?: number | { mainAxis?: number; crossAxis?: number; alignmentAxis?: number | null }
}

export function useFloatingElement(
  show: Ref<boolean> | boolean,
  reference: Ref<HTMLElement | VirtualElement | null | (() => DOMRect | null)>,
  options: UseFloatingElementOptions = {}
) {
  const isOpen = typeof show === 'boolean' ? ref(show) : show
  const { zIndex = 50, placement = 'top', middleware = [] } = options

  const floating = ref<HTMLElement | null>(null)

  const referenceEl = computed(() => {
    const val = reference.value
    if (typeof val === 'function') {
      return {
        getBoundingClientRect: () => {
          const rect = val()
          return rect || {
            width: 0,
            height: 0,
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            toJSON: () => {}
          }
        }
      } as VirtualElement
    }
    return val as HTMLElement | VirtualElement | null
  })

  const mergedMiddleware = computed(() => {
    const m = unref(middleware)
    const userMiddleware = typeof m === 'function' ? m() : m
    return [
      offsetMiddleware(options.offset ?? 4),
      flipMiddleware(),
      shiftMiddleware(),
      ...(userMiddleware || [])
    ]
  })

  const { floatingStyles, isPositioned, update } = useFloating(referenceEl, floating, {
    placement,
    open: isOpen,
    whileElementsMounted: autoUpdate,
    middleware: mergedMiddleware
  })

  // Vue doesn't have a direct useTransitionStyles equivalent in @floating-ui/vue like React does
  // We can use Vue's native <Transition> or just return the styles
  
  const style = computed<CSSProperties>(() => ({
    ...floatingStyles.value,
    zIndex,
  }))

  return {
    ref: floating,
    style,
    isMounted: isOpen,
    update
  }
}
