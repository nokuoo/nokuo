import { beforeEach, describe, expect, it, vi } from 'vitest'
import { host } from '@/platform/host'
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
const LEGACY_SESSION_KEY = 'melon_account_session'
const CREDENTIAL_KEY = 'account-refresh-token'
const sessionWithRefresh = (refreshToken: string): AccountSession => ({
  user: null,
  accessToken: 'access-1',
  refreshToken,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
})

describe('account session credential storage', () => {
  beforeEach(async () => {
    await accountService.clearSession()
    localStorage.clear()
    credentialStore.clear()
    vi.clearAllMocks()
  })

  it('keeps the refresh token out of localStorage and reloads it from the keychain', async () => {
    await accountService.saveSession(sessionWithRefresh('refresh-secret'))

    expect(localStorage.getItem(SESSION_KEY)).not.toContain('refresh-secret')
    vi.resetModules()
    const { accountService: restarted } = await import('../account-service')
    const loaded = await restarted.loadSessionWithSecrets()
    expect(loaded.accessToken).toBe('access-1')
    expect(loaded.refreshToken).toBe('refresh-secret')
  })

  it('migrates a legacy plaintext refresh token into the keychain', async () => {
    localStorage.setItem(LEGACY_SESSION_KEY, JSON.stringify(sessionWithRefresh('legacy-refresh')))

    const loaded = await accountService.loadSessionWithSecrets()

    expect(loaded.refreshToken).toBe('legacy-refresh')
    expect(credentialStore.get(CREDENTIAL_KEY)).toContain('legacy-refresh')
    expect(localStorage.getItem(SESSION_KEY)).not.toContain('legacy-refresh')
    expect(localStorage.getItem(LEGACY_SESSION_KEY)).toBeNull()
  })

  it('keeps the legacy token if a successful write cannot be read back', async () => {
    localStorage.setItem(LEGACY_SESSION_KEY, JSON.stringify(sessionWithRefresh('legacy-refresh')))
    vi.mocked(host.credentials.get).mockResolvedValueOnce(null)

    await expect(accountService.loadSessionWithSecrets()).resolves.toMatchObject({ refreshToken: 'legacy-refresh' })
    expect(localStorage.getItem(LEGACY_SESSION_KEY)).toContain('legacy-refresh')
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('keeps a new token in memory when the credential store is unavailable', async () => {
    vi.mocked(host.credentials.set).mockRejectedValueOnce(new Error('Credential store is locked'))
    await accountService.saveSession(sessionWithRefresh('memory-only-refresh'))

    expect(localStorage.getItem(SESSION_KEY)).not.toContain('memory-only-refresh')
    await expect(accountService.loadSessionWithSecrets()).resolves.toMatchObject({ refreshToken: 'memory-only-refresh' })
  })

  it('clears both session keys and the native credential after an in-flight write', async () => {
    let finishWrite!: () => void
    const writeGate = new Promise<void>((resolve) => { finishWrite = resolve })
    vi.mocked(host.credentials.set).mockImplementationOnce(async (key, value) => {
      await writeGate
      credentialStore.set(key, value)
    })
    localStorage.setItem(LEGACY_SESSION_KEY, JSON.stringify(sessionWithRefresh('legacy-refresh')))
    const save = accountService.saveSession(sessionWithRefresh('refresh-secret'))
    await vi.waitFor(() => expect(host.credentials.set).toHaveBeenCalled())
    const clear = accountService.clearSession()
    finishWrite()
    await Promise.all([save, clear])

    expect(credentialStore.has(CREDENTIAL_KEY)).toBe(false)
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(localStorage.getItem(LEGACY_SESSION_KEY)).toBeNull()
    await expect(accountService.loadSessionWithSecrets()).resolves.toMatchObject({ refreshToken: null })
  })
})
