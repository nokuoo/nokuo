import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useDebouncedRef } from '../use-debounced-ref'

describe('useDebouncedRef', () => {
  it('updates only after the debounce delay', async () => {
    vi.useFakeTimers()
    try {
      const source = ref('')
      const debounced = useDebouncedRef(source, 200)

      source.value = 'a'
      source.value = 'ab'

      expect(debounced.value).toBe('')

      await vi.advanceTimersByTimeAsync(199)
      expect(debounced.value).toBe('')

      await vi.advanceTimersByTimeAsync(1)
      expect(debounced.value).toBe('ab')
    } finally {
      vi.useRealTimers()
    }
  })
})
