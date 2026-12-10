import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import AccountSetting from '../AccountSetting.vue'

const hoisted = vi.hoisted(() => {
  const accountStore: Record<string, any> = {
    isAuthenticated: false,
    user: null,
    activePlan: { name: 'Free' },
    subscriptionStatus: 'inactive',
    loading: false,
    refreshing: false,
    stripeConfigured: false,
    boundIdentities: [],
    hasPassword: false,
    init: vi.fn(async () => undefined),
    refreshAccount: vi.fn(async () => undefined),
    logout: vi.fn(async () => undefined),
    openBillingPortal: vi.fn(async () => ({})),
    loadIdentities: vi.fn(async () => undefined),
    linkOAuth: vi.fn(async () => undefined),
    unlinkIdentity: vi.fn(async () => undefined),
    setPassword: vi.fn(async () => undefined),
  }
  const messages: Record<string, string> = {
    'account.notLoggedIn': '未登录',
    'account.loginToContinue': '登录后可继续',
    'account.goToLogin': '去登录',
    'account.summaryEyebrow': '账户概览',
    'account.currentEmail': '邮箱',
    'account.currentPlan': '套餐',
    'account.subscriptionStatus': '订阅状态',
    'account.freePlan': 'Free',
    'account.subscriptionInactive': '未订阅',
    'account.subscriptionActive': '已激活',
    'account.subscribed': '已订阅',
    'account.notSubscribed': '未订阅',
    'account.statusSignedOut': '未登录',
    'account.menuGuestTitle': '访客',
    'account.upgradeHint': '升级提示',
    'account.subscriptionActiveHint': '订阅生效中',
    'account.refresh': '刷新',
    'account.manageBilling': '管理订阅',
    'account.logout': '退出登录',
    'account.signInMethodsEyebrow': '登录方式',
    'account.signInMethodsTitle': '登录方式管理',
    'account.passwordMethod': '密码',
    'account.passwordSet': '已设置密码',
    'account.passwordNotSet': '未设置密码',
    'account.methodEnabled': '已启用',
    'account.methodDisabled': '未启用',
    'account.identityNoEmail': '未提供邮箱',
    'account.identityNotLinked': '未绑定',
    'account.linkMethod': '绑定',
    'account.unlink': '解绑',
    'account.identitiesHint': '绑定提示',
    'account.setPassword': '设置密码',
    'account.changePassword': '修改密码',
  }
  const translate = (key: string) => messages[key] || key
  return { accountStore, messages, translate }
})

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ path: '/', query: {} }),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: hoisted.translate,
      locale: ref('zh-CN'),
    }),
  }
})

vi.mock('@/stores/account', () => ({
  useAccountStore: () => hoisted.accountStore,
}))

vi.mock('@/stores/account-ui', () => ({
  useAccountUiStore: () => ({
    openAuthDialog: vi.fn(),
  }),
}))

vi.mock('@/services/account-service', () => ({
  accountService: {
    providers: vi.fn(async () => ({ success: true, providers: { google: true, github: true } })),
  },
}))

vi.mock('@/services/notification-service', () => ({
  notificationService: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

vi.mock('@/services/confirm-dialog-service', () => ({
  confirmDialogService: { confirm: vi.fn(async () => true) },
}))

vi.mock('@/platform/host', () => ({
  host: {
    runtime: { hasNativeHost: false, isDesktop: false, kind: 'browser' },
    window: { openUrl: vi.fn(async () => undefined) },
    storage: { getValue: vi.fn(async () => null), setValue: vi.fn(async () => undefined) },
  },
}))

const mountSetting = () => mount(AccountSetting, {
  global: {
    mocks: { $t: hoisted.translate },
    stubs: { FormField: false },
  },
})

describe('AccountSetting', () => {
  beforeEach(() => {
    hoisted.accountStore.isAuthenticated = false
    hoisted.accountStore.user = null
    hoisted.accountStore.boundIdentities = []
    hoisted.accountStore.hasPassword = false
    vi.clearAllMocks()
  })

  it('renders the signed-out empty state with a login entry', () => {
    const wrapper = mountSetting()
    expect(wrapper.text()).toContain('未登录')
    expect(wrapper.text()).toContain('去登录')
    wrapper.unmount()
  })

  it('renders username first and identity rows when signed in', () => {
    hoisted.accountStore.isAuthenticated = true
    hoisted.accountStore.user = { displayName: '王杰', email: 'nokuowj@gmail.com' }
    hoisted.accountStore.boundIdentities = [
      { provider: 'google', email: 'nokuowj@gmail.com', createdAt: '2026-12-10T00:00:00.000Z' },
    ]
    hoisted.accountStore.hasPassword = false

    const wrapper = mountSetting()
    expect(wrapper.text()).toContain('王杰')
    expect(wrapper.text()).toContain('登录方式管理')
    expect(wrapper.text()).toContain('Google')
    expect(wrapper.text()).toContain('设置密码')
    expect(wrapper.text()).toContain('绑定')
    wrapper.unmount()
  })
})
