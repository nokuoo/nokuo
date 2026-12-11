/**
 * Generic exponential-backoff retry utility.
 *
 * Used by network-bound operations (e.g. S3 uploads) to recover from transient
 * failures while failing fast on permanent errors (auth, not-found, bad config).
 */

export type RetryDecision = { shouldRetry: boolean; delayMs?: number }

export interface RetryOptions {
  /** Max number of attempts including the first. Default 3. */
  maxAttempts?: number
  /** Base delay before the first retry. Default 1000ms. */
  baseDelayMs?: number
  /** Upper bound for any single delay. Default 8000ms. */
  maxDelayMs?: number
  /** Exponential factor. Default 2. */
  factor?: number
  /**
   * Decide whether to retry after a given error on a given attempt.
   * Return `false` / `{ shouldRetry: false }` to fail immediately (e.g. 403/404).
   * Return `true` to retry with the computed backoff, or override via `delayMs`.
   * Defaults to "always retry up to maxAttempts".
   */
  shouldRetry?: (error: unknown, attempt: number) => RetryDecision | boolean
  /** Optional abort signal; when aborted the pending/retrying call rejects. */
  signal?: AbortSignal
}

export class RetryError extends Error {
  attempts: number
  lastError: unknown

  constructor(message: string, attempts: number, lastError: unknown) {
    super(message)
    this.name = 'RetryError'
    this.attempts = attempts
    this.lastError = lastError
  }
}

const createAbortError = (message: string) => {
  if (typeof DOMException !== 'undefined') {
    return new DOMException(message, 'AbortError')
  }

  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

const computeDelay = (attempt: number, baseDelayMs: number, factor: number, maxDelayMs: number) => {
  const exp = baseDelayMs * Math.pow(factor, attempt - 1)
  const capped = Math.min(exp, maxDelayMs)
  // ±20% jitter to avoid synchronized retry storms.
  const jitter = capped * 0.2 * (Math.random() * 2 - 1)
  return Math.max(0, Math.min(maxDelayMs, capped + jitter))
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError('Aborted before retry'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(createAbortError('Aborted during retry backoff'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })

export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelayMs = 1000,
    maxDelayMs = 8000,
    factor = 2,
    shouldRetry,
    signal,
  } = options

  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw createAbortError('Aborted before attempt')
    }

    try {
      return await fn(attempt)
    } catch (error) {
      lastError = error

      const decision = shouldRetry ? shouldRetry(error, attempt) : true
      const shouldRetryFlag = typeof decision === 'boolean' ? decision : decision.shouldRetry

      if (!shouldRetryFlag || attempt >= maxAttempts) {
        const exhausted = attempt >= maxAttempts
        if (exhausted) {
          throw new RetryError(`Failed after ${attempt} attempt(s)`, attempt, lastError)
        }
        // shouldRetry === false: surface the original error unchanged.
        throw lastError
      }

      const override = typeof decision === 'object' && typeof decision.delayMs === 'number'
        ? decision.delayMs
        : computeDelay(attempt, baseDelayMs, factor, maxDelayMs)

      await sleep(override, signal)
    }
  }

  // Unreachable, but keeps the type checker happy.
  throw new RetryError('Failed after retries', maxAttempts, lastError)
}
