import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import DevWorkspacePreview from '../DevWorkspacePreview.vue'

const initMemoryPreview = vi.fn(async () => {})

vi.mock('@/stores/devWorkspace', () => ({
  useDevWorkspaceStore: () => ({
    initMemoryPreview,
  }),
}))

vi.mock('../DevWorkspaceView.vue', () => ({
  default: {
    template: '<div data-testid="workspace-view" />',
  },
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const messages: Record<string, string> = {
        'devWorkspace.previewBanner.title': 'Dev environment memory check',
        'devWorkspace.previewBanner.description': 'All actions only modify the current page memory. Refreshing restores the initial data.',
        'devWorkspace.previewBanner.reset': 'Reset check data',
      }
      return messages[key] || key
    },
  }),
}))

describe('DevWorkspacePreview', () => {
  it('renders the translated preview banner', async () => {
    const wrapper = mount(DevWorkspacePreview)
    await flushPromises()

    expect(wrapper.text()).toContain('Dev environment memory check')
    expect(wrapper.text()).toContain('Reset check data')
    expect(initMemoryPreview).toHaveBeenCalled()
  })
})
