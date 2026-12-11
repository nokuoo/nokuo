import { browserStorage } from '@/services/browser-storage'
import { host } from '@/platform/host'

export type AccountPlanId = 'free' | 'plus' | 'team'
export type AccountSubscriptionStatus = 'inactive' | 'trialing' | 'active' | 'past_due' | 'canceled'

export interface AccountPlan {
  id: AccountPlanId
  name: string
  priceLabel: string
  priceDescription: string
  features: string[]
  active?: boolean
}

export interface AccountSnapshot {
  id: string
  email: string
  displayName: string
  avatarUrl: string | null
  planId: AccountPlanId
  subscriptionStatus: AccountSubscriptionStatus
  currentPeriodEnd: string | null
  isPro: boolean
}

export type OAuthProviderName = 'google' | 'github'

export interface OAuthPollResult {
  success: boolean
  status: 'pending' | 'completed' | 'expired' | 'failed'
  user?: AccountSnapshot
  accessToken?: string
  refreshToken?: string
  accessTokenExpiresIn?: number
  refreshTokenExpiresIn?: number
  linkedProvider?: OAuthProviderName
  code?: string
  message?: string
}

export interface BoundIdentity {
  provider: OAuthProviderName
  email: string | null
  createdAt: string
}

export interface SessionPayload {
  success: boolean
  user: AccountSnapshot
  accessToken?: string
  refreshToken?: string
  accessTokenExpiresIn?: number
  refreshTokenExpiresIn?: number
  message?: string
}

export interface CheckoutResult {
  success: boolean
  provider?: string
  checkoutId?: string
  checkoutUrl?: string
  message?: string
}

export interface PortalResult {
  success: boolean
  portalUrl?: string
  message?: string
}

export interface BillingPortalResult {
  success: boolean
  portalUrl?: string
  message?: string
}

export interface ApiErrorShape {
  success?: boolean
  message?: string
}

export interface AccountSession {
  user: AccountSnapshot | null
  accessToken: string | null
  refreshToken: string | null
  accessTokenExpiresAt: string | null
  refreshTokenExpiresAt: string | null
}

const ACCOUNT_SESSION_KEY = 'nokuo_account_session'
const LEGACY_ACCOUNT_SESSION_KEY = 'melon_account_session'

const resolveBaseUrl = () => {
  const envBase = import.meta.env.VITE_ACCOUNT_API_BASE_URL?.trim()
  return (envBase || 'http://127.0.0.1:8787').replace(/\/$/, '')
}

const toIso = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString()

const isStorageAvailable = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined'

const resolveLocaleHeader = () => {
  try {
    return localStorage.getItem('nokuo-language') || 'zh-CN'
  } catch {
    return 'zh-CN'
  }
}

const httpRequest = async <T>(path: string, init: RequestInit = {}, accessToken?: string | null): Promise<T> => {
  const method = (init.method || 'GET').toUpperCase()
  const response = await fetch(`${resolveBaseUrl()}${path}`, {
    ...init,
    // Fastify rejects an empty body with a JSON content-type; bodyless writes send '{}'.
    body: init.body ?? (method === 'POST' || method === 'PUT' || method === 'PATCH' ? '{}' : undefined),
    headers: {
      'Content-Type': 'application/json',
      'X-Locale': resolveLocaleHeader(),
      ...(init.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok || (data && typeof data === 'object' && 'success' in data && data.success === false)) {
    const message = (data as ApiErrorShape)?.message || `Request failed with status ${response.status}`
    throw new Error(message)
  }

  return data as T
}

const loadStoredSession = (): AccountSession => {
  if (!isStorageAvailable()) {
    return {
      user: null,
      accessToken: null,
      refreshToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    }
  }

  const raw = browserStorage.getJson<AccountSession>(ACCOUNT_SESSION_KEY)
    || browserStorage.getJson<AccountSession>(LEGACY_ACCOUNT_SESSION_KEY)
  return raw || {
    user: null,
    accessToken: null,
    refreshToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  }
}

const REFRESH_TOKEN_CREDENTIAL_KEY = 'account-refresh-token'
type RefreshCredential = Pick<AccountSession, 'accessToken' | 'refreshToken'>
let credentialOperations = Promise.resolve()
let currentRefreshCredential: RefreshCredential | null = null

const runCredentialOperation = <T>(operation: () => Promise<T>) => {
  const result = credentialOperations.then(operation)
  credentialOperations = result.then(() => undefined, () => undefined)
  return result
}

const saveSessionMetadata = (session: AccountSession) => {
  browserStorage.setJson(ACCOUNT_SESSION_KEY, { ...session, refreshToken: null })
  browserStorage.remove(LEGACY_ACCOUNT_SESSION_KEY)
}

const writeRefreshCredential = async (credential: RefreshCredential) => {
  const value = JSON.stringify(credential)
  await host.credentials.set(REFRESH_TOKEN_CREDENTIAL_KEY, value)
  if (await host.credentials.get(REFRESH_TOKEN_CREDENTIAL_KEY) !== value) {
    throw new Error('Could not verify the stored refresh credential')
  }
}

const saveStoredSession = (session: AccountSession) => runCredentialOperation(async () => {
  if (!isStorageAvailable()) return
  if (host.runtime.kind !== 'tauri') {
    browserStorage.setJson(ACCOUNT_SESSION_KEY, session)
    browserStorage.remove(LEGACY_ACCOUNT_SESSION_KEY)
    return
  }

  const { accessToken, refreshToken } = session
  currentRefreshCredential = accessToken && refreshToken ? { accessToken, refreshToken } : null
  try {
    if (currentRefreshCredential) {
      await writeRefreshCredential(currentRefreshCredential)
    } else {
      await host.credentials.delete(REFRESH_TOKEN_CREDENTIAL_KEY)
    }
  } catch {
    // 系统凭据不可用时，新的刷新令牌只保留在当前进程中。
    const legacySession = loadStoredSession()
    if (legacySession.refreshToken && legacySession.accessToken === accessToken && legacySession.refreshToken === refreshToken) {
      return
    }
  }
  saveSessionMetadata(session)
})

const loadStoredSessionWithSecrets = () => runCredentialOperation(async (): Promise<AccountSession> => {
  const session = loadStoredSession()
  if (host.runtime.kind !== 'tauri' || !session.accessToken) return session

  if (session.refreshToken) {
    const credential = { accessToken: session.accessToken, refreshToken: session.refreshToken }
    try {
      await writeRefreshCredential(credential)
      saveSessionMetadata(session)
      currentRefreshCredential = credential
    } catch {
      // 仅在系统凭据写入成功后删除存量刷新令牌。
    }
    return session
  }

  if (currentRefreshCredential?.accessToken === session.accessToken) {
    return { ...session, refreshToken: currentRefreshCredential.refreshToken }
  }
  try {
    const stored = await host.credentials.get(REFRESH_TOKEN_CREDENTIAL_KEY)
    const credential = stored ? JSON.parse(stored) as RefreshCredential : null
    if (credential?.accessToken === session.accessToken && typeof credential.refreshToken === 'string') {
      currentRefreshCredential = credential
      return { ...session, refreshToken: credential.refreshToken }
    }
  } catch {
    // 无法读取系统凭据时保留短期会话。
  }
  return session
})

const clearStoredSession = () => runCredentialOperation(async () => {
  currentRefreshCredential = null
  if (isStorageAvailable()) {
    browserStorage.remove(ACCOUNT_SESSION_KEY)
    browserStorage.remove(LEGACY_ACCOUNT_SESSION_KEY)
  }
  if (host.runtime.kind === 'tauri') {
    await host.credentials?.delete(REFRESH_TOKEN_CREDENTIAL_KEY).catch(() => undefined)
  }
})

export const accountService = {
  async health() {
    return httpRequest<{ success: boolean; stripeConfigured?: boolean }>('/api/health')
  },

  async listPlans() {
    return httpRequest<{ success: boolean; plans: AccountPlan[] }>('/api/plans')
  },

  async register(payload: { email: string; password: string; displayName?: string }) {
    return httpRequest<SessionPayload>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async login(payload: { email: string; password: string }) {
    return httpRequest<SessionPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async providers() {
    return httpRequest<{ success: boolean; providers: Record<OAuthProviderName, boolean> }>('/api/auth/providers')
  },

  async oauthStart(provider: OAuthProviderName, options: { purpose?: 'login' | 'link'; accessToken?: string | null } = {}) {
    return httpRequest<{ success: boolean; authUrl: string; nonce: string; expiresInSeconds: number }>('/api/auth/oauth/start', {
      method: 'POST',
      body: JSON.stringify({ provider, purpose: options.purpose || 'login' }),
    }, options.accessToken || null)
  },

  async identities(accessToken: string) {
    return httpRequest<{ success: boolean; hasPassword: boolean; identities: BoundIdentity[] }>('/api/auth/identities', {}, accessToken)
  },

  async unlinkIdentity(provider: OAuthProviderName, accessToken: string) {
    return httpRequest<{ success: boolean }>(`/api/auth/identities/${encodeURIComponent(provider)}`, {
      method: 'DELETE',
    }, accessToken)
  },

  async oauthPoll(nonce: string) {
    return httpRequest<OAuthPollResult>('/api/auth/oauth/poll', {
      method: 'POST',
      body: JSON.stringify({ nonce }),
    })
  },

  async sendEmailCode(email: string) {
    return httpRequest<{ success: boolean }>('/api/auth/email-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  async loginWithEmailCode(email: string, code: string) {
    return httpRequest<SessionPayload>('/api/auth/email-login', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    })
  },

  async resetPasswordWithCode(email: string, code: string, newPassword: string) {
    return httpRequest<{ success: boolean }>('/api/auth/reset-password/code', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    })
  },

  async updateDisplayName(accessToken: string, displayName: string) {
    return httpRequest<{ success: boolean; user: AccountSnapshot }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    }, accessToken)
  },

  async setAvatar(accessToken: string, imageBase64: string) {
    return httpRequest<{ success: boolean; user: AccountSnapshot }>('/api/auth/avatar', {
      method: 'POST',
      body: JSON.stringify({ imageBase64 }),
    }, accessToken)
  },

  async removeAvatar(accessToken: string) {
    return httpRequest<{ success: boolean; user: AccountSnapshot }>('/api/auth/avatar', {
      method: 'DELETE',
    }, accessToken)
  },

  async setPassword(accessToken: string, payload: { newPassword: string; currentPassword?: string }) {
    return httpRequest<{ success: boolean }>('/api/auth/set-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },

  async forgotPassword(email: string) {
    return httpRequest<{ success: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  async openExternalUrl(url: string) {
    return host.window.openUrl(url)
  },

  async refresh(refreshToken: string) {
    return httpRequest<SessionPayload>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    })
  },

  async me(accessToken: string) {
    return httpRequest<{ success: boolean; user: AccountSnapshot }>('/api/auth/me', {}, accessToken)
  },

  async checkout(accessToken: string, payload: { planId: 'plus'; successUrl?: string; cancelUrl?: string }) {
    return httpRequest<CheckoutResult>('/api/billing/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, accessToken)
  },

  async cancelSubscription(accessToken: string) {
    return httpRequest<{ success: boolean; account: AccountSnapshot }>('/api/billing/subscription/cancel', {
      method: 'POST',
    }, accessToken)
  },

  async customerPortal(accessToken: string, payload?: { returnUrl?: string }) {
    return httpRequest<PortalResult>('/api/billing/customer-portal', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }, accessToken)
  },

  async openBillingPortal(accessToken: string, payload?: { returnUrl?: string }) {
    return httpRequest<BillingPortalResult>('/api/billing/customer-portal', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }, accessToken)
  },

  async billingPlans(accessToken?: string | null) {
    return httpRequest<{ success: boolean; plans: AccountPlan[]; account?: AccountSnapshot }>('/api/billing/plans', {}, accessToken)
  },

  async activatePlus(accessToken: string) {
    return httpRequest<{ success: boolean; account: AccountSnapshot }>('/api/billing/subscription/plus', {
      method: 'POST',
    }, accessToken)
  },

  async markPastDue(accessToken: string) {
    return httpRequest<{ success: boolean; account: AccountSnapshot }>('/api/billing/mark-past-due', {
      method: 'POST',
    }, accessToken)
  },

  loadSession: loadStoredSession,
  loadSessionWithSecrets: loadStoredSessionWithSecrets,

  saveSession: saveStoredSession,
  saveUserSnapshot(accessToken: string, user: AccountSnapshot) {
    return runCredentialOperation(async () => {
      const stored = loadStoredSession()
      if (stored.accessToken === accessToken && isStorageAvailable()) {
        browserStorage.setJson(ACCOUNT_SESSION_KEY, { ...stored, user })
        browserStorage.remove(LEGACY_ACCOUNT_SESSION_KEY)
      }
    })
  },
  clearSession: clearStoredSession,

  async logout(accessToken?: string | null) {
    if (!accessToken) {
      await clearStoredSession()
      return { success: true as const }
    }

    try {
      await httpRequest<{ success: boolean }>('/api/auth/logout', { method: 'POST' }, accessToken)
    } catch {
      // Logout is best-effort. Local state still needs to be cleared even if the request fails.
    } finally {
      await clearStoredSession()
    }

    return { success: true as const }
  },

  async persistSession(payload: SessionPayload) {
    const session: AccountSession = {
      user: payload.user,
      accessToken: payload.accessToken || null,
      refreshToken: payload.refreshToken || null,
      accessTokenExpiresAt: payload.accessTokenExpiresIn ? toIso(payload.accessTokenExpiresIn) : null,
      refreshTokenExpiresAt: payload.refreshTokenExpiresIn ? toIso(payload.refreshTokenExpiresIn) : null,
    }
    await saveStoredSession(session)
    return session
  },

  resolveBaseUrl,
  openCheckoutUrl(checkoutUrl: string) {
    return host.window.openUrl(checkoutUrl)
  },
  openPortalUrl(portalUrl: string) {
    return host.window.openUrl(portalUrl)
  },
}
