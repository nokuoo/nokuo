import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { createLogger } from '@/services/logger-service'
import {
  accountService,
  type AccountPlan,
  type AccountPlanId,
  type AccountSession,
  type AccountSnapshot,
  type CheckoutResult,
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
  const plans = ref<AccountPlan[]>(fallbackPlans)
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const loading = ref(false)
  const refreshing = ref(false)
  const error = ref('')
  const serviceOnline = ref(false)
  const stripeConfigured = ref(false)

  let initPromise: Promise<void> | null = null

  const user = computed(() => session.value.user)
  const isAuthenticated = computed(() => Boolean(session.value.accessToken && session.value.user))
  const isPro = computed(() => Boolean(session.value.user?.isPro))
  const activePlan = computed(() => plans.value.find((plan) => plan.id === session.value.user?.planId) || plans.value[0])
  const subscriptionStatus = computed(() => session.value.user?.subscriptionStatus || 'inactive')
  const accessTokenExpiresInMs = computed(() => {
    if (!session.value.accessTokenExpiresAt) return 0
    return new Date(session.value.accessTokenExpiresAt).getTime() - Date.now()
  })
  const accessTokenExpiringSoon = computed(() => accessTokenExpiresInMs.value > 0 && accessTokenExpiresInMs.value < refreshExpiryWarningMs)

  const persistSession = (nextSession: AccountSession) => {
    session.value = {
      ...nextSession,
      user: nextSession.user ? { ...nextSession.user } : null,
    }
    accountService.saveSession(session.value)
  }

  const clearSession = () => {
    session.value = emptySession()
    accountService.clearSession()
  }

  const applyPayload = async (payload: SessionPayload) => {
    const nextSession = await accountService.persistSession(payload)
    persistSession(nextSession)
    return nextSession
  }

  const mergeUserSnapshot = (snapshot: AccountSnapshot) => {
    if (!session.value.accessToken) return
    persistSession({
      ...session.value,
      user: snapshot,
    })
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
    const storedSession = accountService.loadSession() || emptySession()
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
        clearSession()
        throw error
      }
    }

    try {
      const refreshed = await accountService.refresh(storedSession.refreshToken as string)
      persistSession(await accountService.persistSession(refreshed))
    } catch (refreshError) {
      clearSession()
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

  const logout = async () => {
    await accountService.logout(session.value.accessToken)
    clearSession()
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
    init,
    refreshAccount,
    register,
    login,
    logout,
    checkout,
    openBillingPortal,
    cancelSubscription,
    activatePlus,
    markPastDue,
  }
})
