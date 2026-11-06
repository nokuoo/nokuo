import { nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import HelpDialog from '../HelpDialog.vue'

const locale = ref<'en' | 'zh'>('en')

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const messages: Record<string, Record<'en' | 'zh', string>> = {
        'common.gotIt': { en: 'Got it', zh: '知道了' },
      }
      return messages[key]?.[locale.value] || key
    },
    locale,
  }),
}))

describe('HelpDialog', () => {
  it('uses a locale-aware default confirm label', async () => {
    const wrapper = mount(HelpDialog, {
      props: {
        modelValue: true,
        title: 'Help',
        items: ['One'],
      },
      global: {
        stubs: {
          AppDialog: {
            template: '<div><slot /><slot name="footer" /></div>',
            props: ['modelValue', 'title', 'description', 'width', 'closeOnOutside'],
          },
          AppButton: {
            template: '<button><slot /></button>',
          },
        },
      },
    })

    expect(wrapper.text()).toContain('Got it')

    locale.value = 'zh'
    await nextTick()

    expect(wrapper.text()).toContain('知道了')
  })
})
