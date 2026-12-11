import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const hostMock = vi.hoisted(() => ({
  runtime: { hasNativeHost: false, kind: 'browser' },
  window: {
    openUrl: vi.fn(async () => undefined),
  },
}))

vi.mock('@/platform/host', () => ({ host: hostMock }))

const fakeUser = {
  id: 'u1',
  email: 'gina@example.com',
  displayName: 'Gina',
  planId: 'free',
  subscriptionStatus: 'inactive',
  currentPeriodEnd: null,
  isPro: false,
}

const fetchCalls: Array<{ url: string; method: string; body?: any; authorization?: string }> = []
let pollMode: 'complete-on-second' | 'expired' | 'failed' = 'complete-on-second'
let pollCount = 0
let startPurpose: string | undefined
let identitiesState = {
  hasPassword: true,
  list: [{ provider: 'google', email: 'gina@example.com', createdAt: '2026-12-10T00:00:00.000Z' }] as Array<{ provider: string; email: string | null; createdAt: string }>,
}

const seedSession = () => {
  localStorage.setItem('nokuo_account_session', JSON.stringify({
    user: fakeUser,
    accessToken: 'token-good',
    refreshToken: 'refresh-1',
    accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
    refreshTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
  }))
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const installFetchMock = () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
    const url = String(input?.url || input || '')
    const method = init?.method || 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : {}
    fetchCalls.push({ url, method, body, authorization: init?.headers?.Authorization })

    if (url.includes('/api/auth/identities') && method === 'GET') {
      return jsonResponse({ success: true, hasPassword: identitiesState.hasPassword, identities: identitiesState.list })
    }
    if (url.includes('/api/auth/identities/') && method === 'DELETE') {
      identitiesState.list = identitiesState.list.filter((item) => !url.endsWith(`/${item.provider}`))
      return jsonResponse({ success: true })
    }
    if (url.includes('/api/auth/oauth/start')) {
      startPurpose = body.purpose
      return jsonResponse({
        success: true,
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=nonce-123',
        nonce: 'nonce-123',
        expiresInSeconds: 600,
      })
    }
    if (url.includes('/api/auth/oauth/poll')) {
      pollCount += 1
      if (pollMode === 'expired') return jsonResponse({ success: true, status: 'expired' })
      if (pollMode === 'failed') {
        return jsonResponse({
          success: true,
          status: 'failed',
          code: 'IDENTITY_ALREADY_LINKED',
          message: 'This account is already linked to another Nokuo account',
        })
      }
      if (pollCount === 1) return jsonResponse({ success: true, status: 'pending' })
      if (startPurpose === 'link') return jsonResponse({ success: true, status: 'completed', linkedProvider: 'google' })
      return jsonResponse({
        success: true,
        status: 'completed',
        user: fakeUser,
        accessToken: 'at-1',
        refreshToken: 'rt-1',
        accessTokenExpiresIn: 1800,
        refreshTokenExpiresIn: 15552000,
      })
    }
    if (url.includes('/api/auth/email-code')) return jsonResponse({ success: true })
    if (url.includes('/api/auth/forgot-password')) return jsonResponse({ success: true })
    if (url.includes('/api/auth/email-login')) {
      if (body.code !== '123456') return jsonResponse({ success: false, message: 'Invalid or expired code' }, 401)
      return jsonResponse({
        success: true,
        user: fakeUser,
        accessToken: 'at-2',
        refreshToken: 'rt-2',
        accessTokenExpiresIn: 1800,
        refreshTokenExpiresIn: 15552000,
      })
    }
    if (url.includes('/api/auth/reset-password/code')) return jsonResponse({ success: true })
    if (url.includes('/api/auth/avatar') && method === 'POST') return jsonResponse({ success: true, user: { ...fakeUser, displayName: 'Gina New', avatarUrl: 'https://sync.nokuo.xyz/api/auth/avatar/u1?v=123' } })
    if (url.includes('/api/auth/avatar') && method === 'DELETE') return jsonResponse({ success: true, user: { ...fakeUser, displayName: 'Gina New', avatarUrl: null } })
    if (url.includes('/api/auth/me') && method === 'PATCH') return jsonResponse({ success: true, user: { ...fakeUser, displayName: body.displayName, avatarUrl: null } })
    if (url.includes('/api/auth/set-password')) return jsonResponse({ success: true })
    if (url.includes('/api/plans')) return jsonResponse({ success: true, plans: [] })
    return jsonResponse({ success: false, message: 'not found' }, 404)
  })
}

describe('account oauth & email-code flows', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
    fetchCalls.length = 0
    pollCount = 0
    pollMode = 'complete-on-second'
    startPurpose = undefined
    identitiesState = {
      hasPassword: true,
      list: [{ provider: 'google', email: 'gina@example.com', createdAt: '2026-12-10T00:00:00.000Z' }],
    }
    installFetchMock()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('completes Google login by polling after opening the provider page', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    vi.useFakeTimers()
    const promise = store.loginWithOAuth('google')
    await vi.advanceTimersByTimeAsync(5000)
    const session = await promise

    expect(hostMock.window.openUrl).toHaveBeenCalledWith(expect.stringContaining('accounts.google.com'))
    expect(session.accessToken).toBe('at-1')
    expect(store.session.accessToken).toBe('at-1')
    expect(store.isAuthenticated).toBe(true)
  })

  it('rejects OAuth login when the login session expires', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()
    pollMode = 'expired'

    vi.useFakeTimers()
    const promise = store.loginWithOAuth('github')
    const rejection = expect(promise).rejects.toThrow(/timed out/)
    await vi.advanceTimersByTimeAsync(3000)
    await rejection
  })

  it('logs in with an email code and rejects a wrong code', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    await store.sendEmailCode('gina@example.com')
    expect(fetchCalls.some((call) => call.url.includes('/api/auth/email-code'))).toBe(true)

    const session = await store.loginWithEmailCode('gina@example.com', '123456')
    expect(session.accessToken).toBe('at-2')
    expect(store.isAuthenticated).toBe(true)

    await expect(store.loginWithEmailCode('gina@example.com', '000000')).rejects.toThrow('Invalid or expired code')
  })

  it('links a provider without replacing the current session', async () => {
    seedSession()
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    vi.useFakeTimers()
    const promise = store.linkOAuth('google')
    await vi.advanceTimersByTimeAsync(5000)
    const result = await promise

    expect(result.linkedProvider).toBe('google')
    expect(store.session.accessToken).toBe('token-good')
    const startCall = fetchCalls.find((call) => call.url.includes('/api/auth/oauth/start'))
    expect(startCall?.body).toMatchObject({ provider: 'google', purpose: 'link' })
    expect(startCall?.authorization).toBe('Bearer token-good')
  })

  it('loads identities and unlinks then reloads', async () => {
    seedSession()
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    await store.loadIdentities()
    expect(store.hasPassword).toBe(true)
    expect(store.boundIdentities).toHaveLength(1)

    await store.unlinkIdentity('google')
    expect(store.boundIdentities).toHaveLength(0)
  })

  it('resets the password with an email code', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    await store.resetPasswordWithCode(' gina@example.com ', ' 123456 ', 'new-password-1')
    const call = fetchCalls.find((item) => item.url.includes('/api/auth/reset-password/code'))
    expect(call?.body).toEqual({ email: 'gina@example.com', code: '123456', newPassword: 'new-password-1' })
  })

  it('rejects with the server error code when OAuth fails', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()
    pollMode = 'failed'

    vi.useFakeTimers()
    const promise = store.loginWithOAuth('google')
    const rejection = expect(promise).rejects.toMatchObject({ code: 'IDENTITY_ALREADY_LINKED' })
    await vi.advanceTimersByTimeAsync(3000)
    await rejection
  })

  it('aborts OAuth login when the signal is cancelled before the browser opens', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()
    const controller = new AbortController()

    const promise = store.loginWithOAuth('google', 'login', { signal: controller.signal })
    controller.abort()

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
    expect(hostMock.window.openUrl).not.toHaveBeenCalled()
  })

  it('sets and changes the account password', async () => {
    seedSession()
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    await store.setPassword('new-password-1')
    let call = fetchCalls.find((item) => item.url.includes('/api/auth/set-password'))
    expect(call?.body).toEqual({ newPassword: 'new-password-1' })

    await store.setPassword('new-password-2', 'new-password-1')
    call = fetchCalls.filter((item) => item.url.includes('/api/auth/set-password')).pop()
    expect(call?.body).toEqual({ newPassword: 'new-password-2', currentPassword: 'new-password-1' })
  })

  it('updates display name and avatar through profile endpoints', async () => {
    seedSession()
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    await store.updateDisplayName(' Gina New ')
    expect(store.user?.displayName).toBe('Gina New')
    const patchCall = fetchCalls.find((item) => item.url.includes('/api/auth/me'))
    expect(patchCall?.body).toEqual({ displayName: 'Gina New' })

    await store.setAvatar('base64data')
    expect(store.user?.avatarUrl).toContain('/api/auth/avatar/u1?v=')

    await store.removeAvatar()
    expect(store.user?.avatarUrl).toBeNull()
  })

  it('requests a password reset email', async () => {
    const { useAccountStore } = await import('../account')
    const store = useAccountStore()

    await store.forgotPassword('gina@example.com')
    expect(fetchCalls.some((call) => call.url.includes('/api/auth/forgot-password'))).toBe(true)
  })
})
