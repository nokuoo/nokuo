import { onUnmounted } from "vue"
import throttle from "lodash.throttle"

const defaultOptions = {
  leading: false,
  trailing: true,
}

/**
 * A hook that returns a throttled callback function.
 *
 * @param fn The function to throttle
 * @param wait The time in ms to wait before calling the function
 * @param options The throttle options
 */
export function useThrottledCallback(fn, wait = 250, options = defaultOptions) {
  // In Vue setup, this is called once. We can just create the throttled function.
  // If fn is reactive, we might want to wrap it.
  // Assuming fn is a stable function reference or we want to throttle the execution of whatever fn is passed.
  
  const throttled = throttle(fn, wait, options)

  onUnmounted(() => {
    throttled.cancel()
  })

  return throttled
}

export default useThrottledCallback
