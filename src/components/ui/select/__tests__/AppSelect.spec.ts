import { nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import AppSelect from '../AppSelect.vue'

const locale = ref<'en' | 'zh'>('en')

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const messages: Record<string, Record<'en' | 'zh', string>> = {
        'common.selectOption': { en: 'Select an option', zh: '请选择' },
      }
      return messages[key]?.[locale.value] || key
    },
    locale,
  }),
}))

describe('AppSelect', () => {
  it('uses a locale-aware default placeholder and aria label', async () => {
    const wrapper = mount(AppSelect, {
      props: {
        options: [],
      },
    })

    expect(wrapper.html()).toContain('Select an option')
    expect(wrapper.html()).toContain('aria-label="Select an option"')

    locale.value = 'zh'
    await nextTick()

    expect(wrapper.html()).toContain('请选择')
    expect(wrapper.html()).toContain('aria-label="请选择"')
  })
})
