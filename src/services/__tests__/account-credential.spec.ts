import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountService, type AccountSession } from '../account-service'

const credentialStore = vi.hoisted(() => new Map<string, string>())

vi.mock('@/platform/host', () => ({
  host: {
    runtime: { kind: 'tauri', isDesktop: true, hasNativeHost: true, platform: 'test', versions: {} },
    credentials: {
      get: vi.fn(async (key: string) => credentialStore.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => { credentialStore.set(key, value) }),
      delete: vi.fn(async (key: string) => { credentialStore.delete(key) }),
    },
    window: { openUrl: vi.fn(async () => {}) },
  },
}))

const SESSION_KEY = 'nokuo_account_session'
const sessionWithRefresh = (refreshToken: string): AccountSession => ({
  user: null,
  accessToken: 'access-1',
  refreshToken,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
})

describe('account session credential storage', () => {
  beforeEach(() => {
    localStorage.clear()
    credentialStore.clear()
    vi.clearAllMocks()
  })

  it('keeps the refresh token out of localStorage and reloads it from the keychain', async () => {
    accountService.saveSession(sessionWithRefresh('refresh-secret'))

    expect(localStorage.getItem(SESSION_KEY)).not.toContain('refresh-secret')
    expect(credentialStore.get('account-refresh-token')).toBe('refresh-secret')

    const loaded = await accountService.loadSessionWithSecrets()
    expect(loaded.accessToken).toBe('access-1')
    expect(loaded.refreshToken).toBe('refresh-secret')
  })

  it('migrates a legacy plaintext refresh token into the keychain', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionWithRefresh('legacy-refresh')))

    const loaded = await accountService.loadSessionWithSecrets()

    expect(loaded.refreshToken).toBe('legacy-refresh')
    expect(credentialStore.get('account-refresh-token')).toBe('legacy-refresh')
    expect(localStorage.getItem(SESSION_KEY)).not.toContain('legacy-refresh')
  })

  it('deletes the keychain entry on clear', async () => {
    accountService.saveSession(sessionWithRefresh('refresh-secret'))
    accountService.clearSession()

    expect(credentialStore.has('account-refresh-token')).toBe(false)
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })
})
