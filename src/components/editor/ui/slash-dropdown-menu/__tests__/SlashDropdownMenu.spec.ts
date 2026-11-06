import { nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import SlashDropdownMenu from '../SlashDropdownMenu.vue'

const locale = ref<'en' | 'zh'>('en')

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const messages: Record<string, Record<'en' | 'zh', string>> = {
        'editor.slash.noResults': { en: 'No results', zh: '没有结果' },
      }
      return messages[key]?.[locale.value] || key
    },
    locale,
  }),
}))

vi.mock('@/hooks/use-floating-element', () => ({
  useFloatingElement: () => ({
    style: {},
    ref: ref<HTMLElement | null>(null),
  }),
}))

describe('SlashDropdownMenu', () => {
  it('renders a locale-aware empty state', async () => {
    const wrapper = mount(SlashDropdownMenu, {
      props: {
        items: [],
        command: vi.fn(),
        editor: {},
        clientRect: null,
      },
    })

    expect(wrapper.text()).toContain('No results')

    locale.value = 'zh'
    await nextTick()

    expect(wrapper.text()).toContain('没有结果')
  })
})
