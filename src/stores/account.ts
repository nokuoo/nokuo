import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { createLogger } from '@/services/logger-service'
import {
  accountService,
  type AccountPlan,
  type AccountPlanId,
  type AccountSession,
  type AccountSnapshot,
  type BoundIdentity,
  type CheckoutResult,
  type OAuthPollResult,
  type OAuthProviderName,
  type SessionPayload,
} from '@/services/account-service'
import { useTelemetryStore } from './telemetry'

const logger = createLogger('AccountStore')

const emptySession = (): AccountSession => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
})

const fallbackPlans: AccountPlan[] = [
  {
    id: 'free',
    name: 'Free',
    priceLabel: '¥0',
    priceDescription: '个人免费版，适合轻量整理与多内容使用，但工作台容量有限。',
    features: ['可添加多个内容', '本地加密 Vault', '有限工作台容量'],
  },
  {
    id: 'plus',
    name: 'Plus',
    priceLabel: '¥39.9 / 月',
    priceDescription: '适合个人重度使用者，解锁更大的工作台容量和持续同步能力。',
    features: ['更大工作台容量', '多设备云同步', '云端恢复与历史版本'],
  },
  {
    id: 'team',
    name: 'Team',
    priceLabel: '¥299 / 年',
    priceDescription: '团队统一付款，适合多人协作、成员权限和共享 Vault。',
    features: ['团队共享 Vault', '成员权限', '密钥信封与审计日志'],
  },
]

const refreshExpiryWarningMs = 10 * 60 * 1000

export const useAccountStore = defineStore('account', () => {
  const session = ref<AccountSession>(accountService.loadSession() || emptySession())
  const boundIdentities = ref<BoundIdentity[]>([])
  const hasPassword = ref(false)
  const plans = ref<AccountPlan[]>(fallbackPlans)
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const loading = ref(false)
  const refreshing = ref(false)
  const error = ref('')
  const serviceOnline = ref(false)
  const stripeConfigured = ref(false)

  let initPromise: Promise<void> | null = null
  let freshTokenPromise: Promise<string | null> | null = null

  const user = computed(() => session.value.user)
  const isAuthenticated = computed(() => Boolean(session.value.accessToken && session.value.user))
  const isPro = computed(() => Boolean(session.value.user?.isPro))
  const activePlan = computed(() => plans.value.find((plan) => plan.id === session.value.user?.planId) || plans.value[0])
  const subscriptionStatus = computed(() => session.value.user?.subscriptionStatus || 'inactive')
  const accessTokenExpiresInMs = computed(() => {
    if (!session.value.accessTokenExpiresAt) return 0
    return new Date(session.value.accessTokenExpiresAt).getTime() - Date.now()
  })
  const accessTokenExpiringSoon = computed(() => Boolean(session.value.accessTokenExpiresAt) && accessTokenExpiresInMs.value < refreshExpiryWarningMs)
  const accessTokenExpired = computed(() => Boolean(session.value.accessTokenExpiresAt) && accessTokenExpiresInMs.value <= 0)

  const avatarObjectUrl = ref<string | null>(null)
  let loadedAvatarUrl = ''

  // Avatar images load through the API fetch path (not a bare <img> src) so
  // they work regardless of webview image policies for cross-origin URLs.
  const refreshAvatarObjectUrl = async () => {
    const url = session.value.user?.avatarUrl || ''
    if (url === loadedAvatarUrl) return
    loadedAvatarUrl = url
    if (avatarObjectUrl.value) {
      URL.revokeObjectURL(avatarObjectUrl.value)
      avatarObjectUrl.value = null
    }
    if (!url) return
    try {
      const response = await fetch(url)
      if (!response.ok) return
      const blob = await response.blob()
      avatarObjectUrl.value = URL.createObjectURL(blob)
    } catch {
      // Fall back to the initial-letter avatar.
    }
  }

  const setSession = (nextSession: AccountSession) => {
    session.value = {
      ...nextSession,
      user: nextSession.user ? { ...nextSession.user } : null,
    }
    void refreshAvatarObjectUrl()
  }

  const resetSession = () => {
    session.value = emptySession()
    boundIdentities.value = []
    hasPassword.value = false
    void refreshAvatarObjectUrl()
  }

  const applyPayload = async (payload: SessionPayload) => {
    const nextSession = await accountService.persistSession(payload)
    setSession(nextSession)
    return nextSession
  }

  const mergeUserSnapshot = (snapshot: AccountSnapshot) => {
    const accessToken = session.value.accessToken
    if (!accessToken) return
    setSession({
      ...session.value,
      user: snapshot,
    })
    void accountService.saveUserSnapshot(accessToken, snapshot)
  }

  const loadServiceMeta = async () => {
    try {
      const result = await accountService.health()
      serviceOnline.value = true
      stripeConfigured.value = Boolean(result.stripeConfigured)
      error.value = ''
    } catch (e: any) {
      serviceOnline.value = false
      stripeConfigured.value = false
      error.value = e?.message || 'Account service unavailable'
      useTelemetryStore().capture('account_service_unavailable', 'diagnostic', {
        phase: 'health_check',
        message: e?.message || 'Account service unavailable',
      })
      logger.warn('Failed to load account service health', e)
    }
  }

  const loadPlans = async () => {
    try {
      const result = await accountService.listPlans()
      plans.value = result.plans.length > 0 ? result.plans : fallbackPlans
    } catch (e: any) {
      plans.value = fallbackPlans
      logger.warn('Failed to load account plans, using fallback plans', e)
    }
  }

  const syncSession = async () => {
    const storedSession = await accountService.loadSessionWithSecrets() || emptySession()
    session.value = storedSession

    if (!storedSession.accessToken) {
      return
    }

    try {
      const me = await accountService.me(storedSession.accessToken)
      mergeUserSnapshot(me.user)
      return
    } catch (error) {
      if (!storedSession.refreshToken) {
        resetSession()
        await accountService.clearSession()
        throw error
      }
    }

    try {
      const refreshed = await accountService.refresh(storedSession.refreshToken as string)
      await applyPayload(refreshed)
    } catch (refreshError) {
      resetSession()
      await accountService.clearSession()
      logger.warn('Failed to refresh account session', refreshError)
      throw refreshError
    }
  }

  const init = async () => {
    if (initPromise) return initPromise

    loading.value = true
    status.value = 'loading'

    initPromise = (async () => {
      await Promise.all([loadServiceMeta(), loadPlans()])
      try {
        await syncSession()
      } catch (e) {
        logger.warn('Account session hydrate failed', e)
      }
      status.value = 'ready'
    })()
      .catch((e: any) => {
        status.value = 'error'
        error.value = e?.message || 'Failed to initialize account state'
        logger.error('Account store initialization failed', e)
      })
      .finally(() => {
        loading.value = false
        initPromise = null
      })

    return initPromise
  }

  const refreshAccount = async () => {
    if (!session.value.accessToken) return null

    refreshing.value = true
    try {
      await syncSession()
      return session.value.user
    } finally {
      refreshing.value = false
    }
  }

  // Single-flight: refresh rotates and revokes the old session server-side,
  // so concurrent refreshes would race and invalidate each other.
  const getFreshAccessToken = async (force = false): Promise<string | null> => {
    const current = session.value.accessToken
    if (!force && current && !accessTokenExpiringSoon.value) return current
    if (freshTokenPromise) return freshTokenPromise

    freshTokenPromise = (async () => {
      const refreshToken = session.value.refreshToken
      if (!refreshToken) return current
      try {
        const refreshed = await accountService.refresh(refreshToken)
        const next = await applyPayload(refreshed)
        return next.accessToken
      } catch (e) {
        logger.warn('Failed to refresh account access token', e)
        return session.value.accessToken
      } finally {
        freshTokenPromise = null
      }
    })()

    return freshTokenPromise
  }

  const register = async (payload: { email: string; password: string; displayName?: string }) => {
    const result = await accountService.register(payload)
    await applyPayload(result)
    await loadPlans()
    return result
  }

  const login = async (payload: { email: string; password: string }) => {
    const result = await accountService.login(payload)
    await applyPayload(result)
    await loadPlans()
    return result
  }

  const loginWithOAuth = async (
    provider: OAuthProviderName,
    purpose: 'login' | 'link' = 'login',
    options: { signal?: AbortSignal } = {},
  ) => {
    const throwIfAborted = () => {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    }
    throwIfAborted()
    const linkToken = purpose === 'link' ? await getFreshAccessToken() : undefined
    const start = await accountService.oauthStart(provider, { purpose, accessToken: linkToken || undefined })
    throwIfAborted()
    await accountService.openExternalUrl(start.authUrl)
    const deadline = Date.now() + Math.min(start.expiresInSeconds * 1000, 10 * 60 * 1000)
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      throwIfAborted()
      const poll = await accountService.oauthPoll(start.nonce)
      if (poll.status === 'failed') {
        const error = new Error(poll.message || 'OAuth sign-in failed') as Error & { code?: string }
        error.code = poll.code || 'OAUTH_FAILED'
        throw error
      }
      if (poll.status === 'completed') {
        if (purpose === 'link') {
          await loadIdentities()
          return poll
        }
        if (poll.accessToken) {
          const session = await applyPayload(poll as SessionPayload)
          await loadPlans()
          return session
        }
      }
      if (poll.status === 'expired') break
    }
    throw new Error('OAuth login timed out. Please try again.')
  }

  const linkOAuth = async (provider: OAuthProviderName): Promise<OAuthPollResult> => (
    loginWithOAuth(provider, 'link') as Promise<OAuthPollResult>
  )

  const loadIdentities = async () => {
    const token = session.value.accessToken
    if (!token) {
      boundIdentities.value = []
      hasPassword.value = false
      return
    }
    try {
      const result = await accountService.identities(token)
      boundIdentities.value = result.identities
      hasPassword.value = result.hasPassword
    } catch (e) {
      logger.warn('Failed to load account identities', e)
    }
  }

  const unlinkIdentity = async (provider: OAuthProviderName) => {
    const token = await getFreshAccessToken()
    if (!token) throw new Error('Please login first')
    await accountService.unlinkIdentity(provider, token)
    await loadIdentities()
  }

  const sendEmailCode = async (email: string) => accountService.sendEmailCode(email.trim())

  const loginWithEmailCode = async (email: string, code: string) => {
    const result = await accountService.loginWithEmailCode(email.trim(), code.trim())
    const session = await applyPayload(result)
    await loadPlans()
    return session
  }

  const forgotPassword = async (email: string) => accountService.forgotPassword(email.trim())

  const resetPasswordWithCode = async (email: string, code: string, newPassword: string) =>
    accountService.resetPasswordWithCode(email.trim(), code.trim(), newPassword)

  const updateDisplayName = async (displayName: string) => {
    const token = await getFreshAccessToken()
    if (!token) throw new Error('Please login first')
    const result = await accountService.updateDisplayName(token, displayName.trim())
    mergeUserSnapshot(result.user)
    return result.user
  }

  const setAvatar = async (imageBase64: string) => {
    const token = await getFreshAccessToken()
    if (!token) throw new Error('Please login first')
    const result = await accountService.setAvatar(token, imageBase64)
    mergeUserSnapshot(result.user)
    return result.user
  }

  const removeAvatar = async () => {
    const token = await getFreshAccessToken()
    if (!token) throw new Error('Please login first')
    const result = await accountService.removeAvatar(token)
    mergeUserSnapshot(result.user)
    return result.user
  }

  const setPassword = async (newPassword: string, currentPassword?: string) => {
    const token = await getFreshAccessToken()
    if (!token) throw new Error('Please login first')
    await accountService.setPassword(token, { newPassword, currentPassword: currentPassword || undefined })
    await loadIdentities()
  }

  const logout = async () => {
    await accountService.logout(session.value.accessToken)
    resetSession()
  }

  const checkout = async (planId: Extract<AccountPlanId, 'plus'>, options?: { successUrl?: string; cancelUrl?: string }) => {
    if (!session.value.accessToken) {
      throw new Error('Please login first')
    }

    const result: CheckoutResult = await accountService.checkout(session.value.accessToken, {
      planId,
      successUrl: options?.successUrl,
      cancelUrl: options?.cancelUrl,
    })

    if (result.checkoutUrl) {
      await accountService.openCheckoutUrl(result.checkoutUrl)
    }

    return result
  }

  const openBillingPortal = async (options?: { returnUrl?: string }) => {
    if (!session.value.accessToken) {
      throw new Error('Please login first')
    }

    const result = await accountService.openBillingPortal(session.value.accessToken, options)
    if (result.portalUrl) {
      await accountService.openCheckoutUrl(result.portalUrl)
    }

    return result
  }

  const cancelSubscription = async () => {
    if (!session.value.accessToken) {
      throw new Error('Please login first')
    }

    const result = await accountService.cancelSubscription(session.value.accessToken)
    mergeUserSnapshot(result.account)
    await loadPlans()
    return result.account
  }

  const activatePlus = async () => {
    if (!session.value.accessToken) {
      throw new Error('Please login first')
    }

    const result = await accountService.activatePlus(session.value.accessToken)
    mergeUserSnapshot(result.account)
    await loadPlans()
    return result.account
  }

  const markPastDue = async () => {
    if (!session.value.accessToken) {
      throw new Error('Please login first')
    }

    const result = await accountService.markPastDue(session.value.accessToken)
    mergeUserSnapshot(result.account)
    await loadPlans()
    return result.account
  }

  return {
    session,
    plans,
    status,
    loading,
    refreshing,
    error,
    serviceOnline,
    stripeConfigured,
    user,
    isAuthenticated,
    isPro,
    activePlan,
    subscriptionStatus,
    accessTokenExpiresInMs,
    accessTokenExpiringSoon,
    accessTokenExpired,
    init,
    refreshAccount,
    getFreshAccessToken,
    register,
    login,
    loginWithOAuth,
    linkOAuth,
    boundIdentities,
    hasPassword,
    avatarObjectUrl,
    loadIdentities,
    unlinkIdentity,
    sendEmailCode,
    loginWithEmailCode,
    forgotPassword,
    resetPasswordWithCode,
    setPassword,
    updateDisplayName,
    setAvatar,
    removeAvatar,
    logout,
    checkout,
    openBillingPortal,
    cancelSubscription,
    activatePlus,
    markPastDue,
  }
})
