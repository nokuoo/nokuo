import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppTitlebar from '../AppTitlebar.vue'
import { useUiStore } from '@/stores/ui'
import { useVaultStore } from '@/stores/vault'
import i18n from '@/i18n'

const hoisted = vi.hoisted(() => ({
  host: {
    runtime: {
      hasNativeHost: true,
      platform: 'windows',
    },
    window: {
      close: vi.fn(async () => {}),
      minimize: vi.fn(async () => {}),
      toggleMaximize: vi.fn(async () => {}),
      setFullscreen: vi.fn(async () => {}),
      isFullscreen: vi.fn(async () => false),
      startDragging: vi.fn(async () => {}),
      openUrl: vi.fn(async () => {}),
    },
    commands: {
      run: vi.fn(async () => {}),
    },
    update: {
      nativeUpdateReady: { value: true },
      hasAvailableUpdate: { value: false },
      state: {
        availableUpdate: null as null | { version: string; downloadAndInstall: (onEvent?: (event: any) => void) => Promise<void> },
        isChecking: false,
        isDownloading: false,
      },
      checkForUpdate: vi.fn(async () => null),
      downloadAndRestartUpdate: vi.fn(async () => true),
    },
  },
}))

vi.mock('@/platform/host', () => ({
  host: hoisted.host,
}))

vi.mock('@/services/update-service', () => ({
  updateService: hoisted.host.update,
}))

describe('AppTitlebar', () => {
  const mountTitlebar = () =>
    mount(AppTitlebar, {
      global: {
        plugins: [i18n],
      },
    })

  beforeEach(() => {
    setActivePinia(createPinia())
    useVaultStore().state.isUnlocked = true
  })

  afterEach(() => {
    vi.clearAllMocks()
    hoisted.host.runtime.platform = 'windows'
    hoisted.host.update.nativeUpdateReady.value = true
    hoisted.host.update.hasAvailableUpdate.value = false
    hoisted.host.update.state.availableUpdate = null
    hoisted.host.window.openUrl.mockClear()
    hoisted.host.window.isFullscreen.mockResolvedValue(false)
  })

  const dispatchDragRegionMouseDown = async (wrapper: ReturnType<typeof mount>, detail: number) => {
    wrapper.find('[data-testid="titlebar-drag-region"]').element.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        button: 0,
        buttons: 1,
        detail,
      }),
    )

    await nextTick()
  }

  it('renders Windows menus with native-looking window controls', () => {
    const wrapper = mountTitlebar()

    expect(wrapper.find('[data-testid="titlebar-menu-file"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-menu-edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-menu-view"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="titlebar-menu-help"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="titlebar-menu-window"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="window-controls"]').attributes('data-platform')).toBe('windows')
  })

  it('uses macOS layout without duplicating the system menu bar', () => {
    hoisted.host.runtime.platform = 'macos'

    const wrapper = mountTitlebar()

    expect(wrapper.find('[data-testid="titlebar-menu-file"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="window-controls"]').attributes('data-platform')).toBe('macos')
  })

  it('hides titlebar content while keeping drag region and window controls when the vault is locked', () => {
    useVaultStore().state.isUnlocked = false

    const wrapper = mountTitlebar()

    expect(wrapper.find('[data-testid="titlebar-menu-file"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-menu-edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-menu-view"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-menu-help"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="折叠工作台"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label^="更新"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-lock-vault"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="titlebar-drag-region"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="window-controls"]').exists()).toBe(true)
  })

  it('dispatches lock-vault and sync-settings events from right-side titlebar actions', async () => {
    const lockHandler = vi.fn()
    const syncHandler = vi.fn()
    window.addEventListener('nokuo-lock-vault', lockHandler)
    window.addEventListener('nokuo-open-sync-settings', syncHandler)

    try {
      const wrapper = mountTitlebar()

      await wrapper.get('[data-testid="titlebar-lock-vault"]').trigger('click')
      await wrapper.get('.titlebar-sync-button').trigger('click')

      expect(lockHandler).toHaveBeenCalledTimes(1)
      expect(syncHandler).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('nokuo-lock-vault', lockHandler)
      window.removeEventListener('nokuo-open-sync-settings', syncHandler)
    }
  })

  it('closes an open menu when clicking outside the titlebar menu area', async () => {
    const wrapper = mountTitlebar()

    await wrapper.find('[data-testid="titlebar-menu-view"]').trigger('click')
    expect(wrapper.find('[role="menu"]').exists()).toBe(true)

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()

    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  })

  it('opens help links through the host window API', async () => {
    const wrapper = mountTitlebar()

    await wrapper.find('[data-testid="titlebar-menu-help"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-command-open-about"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-menu-help"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-command-open-docs"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-menu-help"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-command-open-feedback"]').trigger('click')

    expect(hoisted.host.window.openUrl).toHaveBeenCalledTimes(3)
    expect(hoisted.host.window.openUrl).toHaveBeenNthCalledWith(1, expect.stringContaining('/docs/'))
    expect(hoisted.host.window.openUrl).toHaveBeenNthCalledWith(2, expect.stringContaining('/docs'))
    expect(hoisted.host.window.openUrl).toHaveBeenNthCalledWith(3, expect.stringContaining('/issues'))
  })

  it('keeps dragging and local window controls available in locked mode', async () => {
    useVaultStore().state.isUnlocked = false

    const wrapper = mountTitlebar()

    await dispatchDragRegionMouseDown(wrapper, 1)
    await wrapper.find('[data-testid="titlebar-window-minimize"]').trigger('click')
    await nextTick()

    expect(hoisted.host.window.startDragging).toHaveBeenCalledTimes(1)
    expect(hoisted.host.window.minimize).toHaveBeenCalledTimes(1)
  })

  it('shows the update action only when an update is available', async () => {
    hoisted.host.update.hasAvailableUpdate.value = true
    hoisted.host.update.state.availableUpdate = {
      version: '1.2.3',
      downloadAndInstall: vi.fn(async () => {}),
    }

    const wrapper = mountTitlebar()

    const updateButton = wrapper.find('[aria-label="更新到 1.2.3"]')
    expect(updateButton.exists()).toBe(true)

    await updateButton.trigger('click')

    expect(hoisted.host.update.downloadAndRestartUpdate).toHaveBeenCalledTimes(1)
  })

  it('starts native window dragging on the first press in the drag region', async () => {
    const wrapper = mountTitlebar()

    await dispatchDragRegionMouseDown(wrapper, 1)

    expect(hoisted.host.window.startDragging).toHaveBeenCalledTimes(1)
    expect(hoisted.host.window.toggleMaximize).not.toHaveBeenCalled()
  })

  it('toggles the window when the drag region receives a second press', async () => {
    const wrapper = mountTitlebar()

    await dispatchDragRegionMouseDown(wrapper, 2)

    expect(hoisted.host.window.isFullscreen).toHaveBeenCalledTimes(1)
    expect(hoisted.host.window.toggleMaximize).toHaveBeenCalledTimes(1)
    expect(hoisted.host.window.startDragging).not.toHaveBeenCalled()
  })

  it('exits fullscreen instead of toggling maximize when the window is fullscreen', async () => {
    hoisted.host.window.isFullscreen.mockResolvedValueOnce(true)

    const wrapper = mountTitlebar()

    await dispatchDragRegionMouseDown(wrapper, 2)

    expect(hoisted.host.window.setFullscreen).toHaveBeenCalledWith(false)
    expect(hoisted.host.window.toggleMaximize).not.toHaveBeenCalled()
  })

  it('routes local window controls through the host window API', async () => {
    const wrapper = mountTitlebar()

    await wrapper.find('[data-testid="titlebar-window-minimize"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-window-maximize"]').trigger('click')
    await wrapper.find('[data-testid="titlebar-window-close"]').trigger('click')
    await nextTick()

    expect(hoisted.host.window.minimize).toHaveBeenCalledTimes(1)
    expect(hoisted.host.window.isFullscreen).toHaveBeenCalled()
    expect(hoisted.host.window.toggleMaximize).toHaveBeenCalledTimes(1)
    expect(hoisted.host.window.close).toHaveBeenCalledTimes(1)
  })

  it('toggles workspace sidebar from the titlebar tool button', async () => {
    const uiStore = useUiStore()
    const wrapper = mountTitlebar()

    expect(uiStore.isNavCollapsed).toBe(false)

    await wrapper.find('[aria-label="折叠工作台"]').trigger('mousedown', { button: 0 })
    await wrapper.find('[aria-label="折叠工作台"]').trigger('click')

    expect(uiStore.isNavCollapsed).toBe(true)
    expect(hoisted.host.window.startDragging).not.toHaveBeenCalled()
  })
})
