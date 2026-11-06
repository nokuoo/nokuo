import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RetryError, withRetry } from '../retry'
import { isTransientS3Error } from '../storage'

const s3Error = (name: string, status?: number) => {
  const err = new Error(`${name} (${status ?? 'no-status'})`)
  err.name = name
  if (status !== undefined) {
    Object.assign(err, { $metadata: { httpStatusCode: status } })
  }
  return err
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('isTransientS3Error', () => {
  it('returns false for 401/403/404 auth and config errors', () => {
    expect(isTransientS3Error(s3Error('AccessDenied', 403))).toBe(false)
    expect(isTransientS3Error(s3Error('NotFound', 404))).toBe(false)
    expect(isTransientS3Error(s3Error('Unauthorized', 401))).toBe(false)
  })

  it('returns true for transient network and 5xx errors', () => {
    expect(isTransientS3Error(s3Error('TimeoutError'))).toBe(true)
    expect(isTransientS3Error(s3Error('NetworkingError'))).toBe(true)
    expect(isTransientS3Error(s3Error('ConnectionError'))).toBe(true)
    expect(isTransientS3Error(s3Error('ServiceUnavailable', 500))).toBe(true)
    expect(isTransientS3Error(s3Error('SlowDown', 503))).toBe(true)
  })

  it('returns true by default for unknown errors', () => {
    expect(isTransientS3Error(new Error('something weird'))).toBe(true)
    expect(isTransientS3Error(null)).toBe(true)
    expect(isTransientS3Error(undefined)).toBe(true)
  })

  it('respects explicit non-retryable SDK signals', () => {
    const err = new Error('slow read')
    err.name = 'SlowReadError'
    expect(isTransientS3Error(err)).toBe(false)

    const explicit = new Error('not retryable')
    Object.assign(explicit, { $retryable: false })
    expect(isTransientS3Error(explicit)).toBe(false)
  })
})

describe('withRetry', () => {
  it('returns the result on the first successful attempt without retrying', async () => {
    const fn = vi.fn().mockResolvedValue('ok')

    const result = await withRetry(fn)

    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('retries with exponential backoff until success', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('transient-1'))
      .mockRejectedValueOnce(new Error('transient-2'))
      .mockResolvedValueOnce('recovered')

    const promise = withRetry(fn, { maxAttempts: 3, baseDelayMs: 1000 })

    await vi.advanceTimersByTimeAsync(800)
    expect(fn).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(1600)
    await expect(promise).resolves.toBe('recovered')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('throws RetryError after exhausting all attempts', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('always fails'))

    const promise = withRetry(fn, { maxAttempts: 3, baseDelayMs: 1000 })
    const assertion = expect(promise).rejects.toBeInstanceOf(RetryError)
    await vi.runAllTimersAsync()

    await assertion
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('includes attempt count and last error on the RetryError', async () => {
    const lastError = new Error('boom')
    const fn = vi.fn().mockRejectedValue(lastError)

    const promise = withRetry(fn, { maxAttempts: 2, baseDelayMs: 1000 })
    const assertion = expect(promise).rejects.toMatchObject({
      name: 'RetryError',
      attempts: 2,
      lastError,
    })
    await vi.runAllTimersAsync()

    await assertion
  })

  it('surfaces the original error unchanged when shouldRetry returns false', async () => {
    const authError = s3Error('AccessDenied', 403)
    const fn = vi.fn().mockRejectedValue(authError)

    await expect(
      withRetry(fn, { maxAttempts: 5, shouldRetry: () => false }),
    ).rejects.toBe(authError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('passes the error and attempt number to shouldRetry', async () => {
    const seen: Array<{ attempt: number; errorName: string }> = []
    const fn = vi.fn()
      .mockRejectedValueOnce(s3Error('TimeoutError'))
      .mockRejectedValueOnce(s3Error('AccessDenied', 403))

    const shouldRetry = (_e: unknown, attempt: number) => {
      seen.push({ attempt, errorName: (_e as Error).name })
      return isTransientS3Error(_e)
    }

    const promise = withRetry(fn, { maxAttempts: 5, baseDelayMs: 1000, shouldRetry })
    const assertion = expect(promise).rejects.toMatchObject({ name: 'AccessDenied' })
    await vi.advanceTimersByTimeAsync(800)
    await assertion

    expect(seen).toEqual([
      { attempt: 1, errorName: 'TimeoutError' },
      { attempt: 2, errorName: 'AccessDenied' },
    ])
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('rejects immediately if the signal is already aborted', async () => {
    const fn = vi.fn().mockResolvedValue('should not happen')
    const controller = new AbortController()
    controller.abort()

    await expect(
      withRetry(fn, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })

    expect(fn).not.toHaveBeenCalled()
  })

  it('aborts during a backoff delay when the signal fires', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('once'))
    const controller = new AbortController()

    const promise = withRetry(fn, {
      maxAttempts: 5,
      baseDelayMs: 10_000,
      signal: controller.signal,
    })

    await Promise.resolve()
    controller.abort()

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('respects delayMs override returned from shouldRetry', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('once'))
      .mockResolvedValueOnce('ok')

    const promise = withRetry(fn, {
      maxAttempts: 3,
      shouldRetry: () => ({ shouldRetry: true, delayMs: 1234 }),
    })

    const assertion = expect(promise).resolves.toBe('ok')
    await vi.advanceTimersByTimeAsync(1234)
    await assertion
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('caps delays at maxDelayMs after jitter', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(1)

    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('1'))
      .mockResolvedValueOnce('ok')

    const promise = withRetry(fn, {
      maxAttempts: 3,
      baseDelayMs: 10_000,
      maxDelayMs: 1000,
    })

    const assertion = expect(promise).resolves.toBe('ok')
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
    expect(fn).toHaveBeenCalledTimes(2)
  })
})
