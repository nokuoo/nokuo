import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppSidebar from '../AppSidebar.vue'

const hoisted = vi.hoisted(() => ({
  routerPush: vi.fn(),
  route: {
    path: '/editor',
  },
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: hoisted.routerPush,
  }),
  useRoute: () => hoisted.route,
}))

describe('AppSidebar', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('does not render the legacy sidebar collapse button', () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false,
        currentCategory: 'notes',
        isSettingsOpen: false,
      },
      global: {
        stubs: {
          AccountMenu: true,
        },
        mocks: {
          $t: (key: string) => key,
        },
      },
    })

    expect(wrapper.find('button[aria-label="折叠侧边栏"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="sidebar.search"]').exists()).toBe(false)
    expect(wrapper.find('.nav-primary-zone').exists()).toBe(true)
  })
})
