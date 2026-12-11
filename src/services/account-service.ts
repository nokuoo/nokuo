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

  const raw = browserStorage.getJsonWithFallback<AccountSession>(ACCOUNT_SESSION_KEY, LEGACY_ACCOUNT_SESSION_KEY)
  return raw || {
    user: null,
    accessToken: null,
    refreshToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  }
}

// refresh token（180 天）只进系统钥匙串；localStorage 只留会话其余字段。
const REFRESH_TOKEN_CREDENTIAL_KEY = 'account-refresh-token'

const keychainAvailable = () => host.runtime.kind === 'tauri' && typeof host.credentials?.get === 'function'

const saveStoredSession = (session: AccountSession) => {
  if (!isStorageAvailable()) return
  if (!keychainAvailable()) {
    browserStorage.setJson(ACCOUNT_SESSION_KEY, session)
    return
  }

  const { refreshToken, ...withoutRefresh } = session
  browserStorage.setJson(ACCOUNT_SESSION_KEY, withoutRefresh)
  if (refreshToken) {
    void host.credentials.set(REFRESH_TOKEN_CREDENTIAL_KEY, refreshToken).catch(() => {
      // 钥匙串不可用时降级回 localStorage，保证登录不被卡死。
      browserStorage.setJson(ACCOUNT_SESSION_KEY, session)
    })
  } else {
    void host.credentials.delete(REFRESH_TOKEN_CREDENTIAL_KEY).catch(() => undefined)
  }
}

const loadStoredSessionWithSecrets = async (): Promise<AccountSession> => {
  const session = loadStoredSession()
  if (!keychainAvailable()) return session

  try {
    const stored = await host.credentials.get(REFRESH_TOKEN_CREDENTIAL_KEY)
    if (stored) return { ...session, refreshToken: stored }
    if (session.refreshToken) {
      // 旧版明文：迁移进钥匙串并从 localStorage 抹掉（迁移失败则保持原样）。
      await host.credentials.set(REFRESH_TOKEN_CREDENTIAL_KEY, session.refreshToken)
      const { refreshToken: _migrated, ...withoutRefresh } = session
      if (isStorageAvailable()) browserStorage.setJson(ACCOUNT_SESSION_KEY, withoutRefresh)
    }
  } catch {
    // 钥匙串读不到就用 localStorage 里的那份（旧版或降级时写入的）。
  }
  return session
}

const clearStoredSession = () => {
  if (isStorageAvailable()) browserStorage.remove(ACCOUNT_SESSION_KEY)
  if (keychainAvailable()) {
    void host.credentials.delete(REFRESH_TOKEN_CREDENTIAL_KEY).catch(() => undefined)
  }
}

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

  loadSession: loadStoredSession,
  loadSessionWithSecrets: loadStoredSessionWithSecrets,

  saveSession(session: AccountSession) {
    saveStoredSession(session)
  },

  clearSession() {
    clearStoredSession()
  },

  async logout(accessToken?: string | null) {
    if (!accessToken) {
      clearStoredSession()
      return { success: true as const }
    }

    try {
      await httpRequest<{ success: boolean }>('/api/auth/logout', { method: 'POST' }, accessToken)
    } catch {
      // Logout is best-effort. Local state still needs to be cleared even if the request fails.
    } finally {
      clearStoredSession()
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
    saveStoredSession(session)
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
