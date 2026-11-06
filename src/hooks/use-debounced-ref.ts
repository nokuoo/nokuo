import { getCurrentScope, onScopeDispose, ref, watch, type Ref } from 'vue'

export function useDebouncedRef<T>(source: Ref<T>, delay = 200): Ref<T> {
  const debounced = ref(source.value) as Ref<T>
  let timer: ReturnType<typeof setTimeout> | null = null

  const stop = watch(
    source,
    (value) => {
      if (timer) {
        clearTimeout(timer)
      }

      timer = setTimeout(() => {
        debounced.value = value
        timer = null
      }, delay)
    },
    { flush: 'sync' },
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      stop()
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    })
  }

  return debounced
}
