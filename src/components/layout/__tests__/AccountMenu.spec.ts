import { mount } from '@vue/test-utils'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import AccountMenu from '../AccountMenu.vue'

const hoisted = vi.hoisted(() => {
  const routerPush = vi.fn()
  const openAuthDialog = vi.fn()
  const accountStore = {
    isAuthenticated: false,
    user: null,
    activePlan: { name: 'Free' },
    subscriptionStatus: 'inactive',
    logout: vi.fn(),
  }
  const messages: Record<string, string> = {
    'sidebar.settings': '设置',
    'sidebar.lockVault': '锁定 Vault',
    'account.upgradePlus': '升级 Plus',
    'account.menuGuestTitle': '未登录账户',
    'account.menuGuestHint': '登录后可查看订阅、团队和 Plus / Team 功能',
    'account.notSignedIn': '未登录',
    'account.freePlan': 'Free',
    'account.subscriptionInactive': '未订阅',
    'account.menuPersonalProfile': '个人资料',
    'account.menuRemainingUsage': '剩余用量',
    'account.login': '登录',
    'account.logout': '退出登录',
  }
  const translate = (key: string) => messages[key] || key

  return {
    routerPush,
    openAuthDialog,
    accountStore,
    translate,
  }
})

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: hoisted.routerPush,
  }),
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: hoisted.translate,
  }),
}))

vi.mock('@/stores/account', () => ({
  useAccountStore: () => hoisted.accountStore,
}))

vi.mock('@/stores/account-ui', () => ({
  useAccountUiStore: () => ({
    openAuthDialog: hoisted.openAuthDialog,
  }),
}))

vi.mock('@floating-ui/vue', () => ({
  useFloating: () => ({
    floatingStyles: ref({}),
    update: vi.fn(),
  }),
  autoUpdate: vi.fn(),
  offset: vi.fn(() => ({ name: 'offset' })),
  flip: vi.fn(() => ({ name: 'flip' })),
  shift: vi.fn(() => ({ name: 'shift' })),
}))

describe('AccountMenu', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.clearAllMocks()
  })

  it('shows a login trigger when signed out and reveals login plus menu actions after opening', async () => {
    const wrapper = mount(AccountMenu, {
      props: {
        collapsed: false,
      },
      global: {
        mocks: {
          $t: hoisted.translate,
        },
      },
      attachTo: document.body,
    })

    const trigger = wrapper.find('button[aria-label="登录"]')

    expect(trigger.exists()).toBe(true)
    expect(trigger.text()).toContain('登录')
    expect(wrapper.text()).not.toContain('未登录账户')
    expect(wrapper.text()).not.toContain('登录后可查看订阅')
    expect(wrapper.text()).not.toContain('升级 Plus')

    await trigger.trigger('click')
    await nextTick()

    expect(document.body.textContent).toContain('登录')
    expect(document.body.textContent).toContain('设置')
    expect(document.body.textContent).toContain('锁定 Vault')

    // Dropdown content portals to document.body, outside the wrapper subtree.
    const loginButtons = Array.from(document.body.querySelectorAll('button'))
      .filter((button) => button.textContent.trim() === '登录')
    expect(loginButtons.length).toBe(1)
    loginButtons[0].click()
    await nextTick()
    expect(hoisted.openAuthDialog).toHaveBeenCalledWith('login')

    wrapper.unmount()
  })

  it('hides the account label when the sidebar is collapsed', () => {
    const wrapper = mount(AccountMenu, {
      props: {
        collapsed: true,
      },
      global: {
        mocks: {
          $t: hoisted.translate,
        },
      },
    })

    const trigger = wrapper.find('button[aria-label="登录"]')

    expect(trigger.exists()).toBe(true)
    expect(trigger.text()).toBe('')
  })
})
