import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useEventListener } from '@/hooks/use-event-listener'

type BreakpointMode = 'min' | 'max'

export function useIsBreakpoint(
  mode: BreakpointMode = 'max',
  breakpoint = 768
) {
  const matches = ref<boolean>(false)

  const query = computed(() => 
    mode === 'min'
      ? `(min-width: ${breakpoint}px)`
      : `(max-width: ${breakpoint - 1}px)`
  )

  const mql = computed(() => {
    if (typeof window === 'undefined') return null
    return window.matchMedia(query.value)
  })
  
  // Initialize
  if (mql.value) {
    matches.value = mql.value.matches
  }

  const onChange = (e: MediaQueryListEvent) => {
    matches.value = e.matches
  }

  useEventListener('change', onChange, mql)

  return matches
}
