import { beforeEach, describe, expect, it, vi } from 'vitest'

const hostMock = vi.hoisted(() => ({
  runtime: {
    hasNativeHost: true,
  },
  debug: {
    log: vi.fn(async () => {}),
  },
}))

vi.mock('@/platform/host', () => ({
  host: hostMock,
}))

describe('logger service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('forwards formatted logs to the native debug bridge on desktop', async () => {
    const { createLogger } = await import('../logger-service')
    const logger = createLogger('UpdateService')

    logger.info('download started', { version: '1.0.4' })

    expect(hostMock.debug.log).toHaveBeenCalledTimes(1)
    expect(hostMock.debug.log).toHaveBeenCalledWith('[UpdateService] download started {"version":"1.0.4"}')
  })
})
