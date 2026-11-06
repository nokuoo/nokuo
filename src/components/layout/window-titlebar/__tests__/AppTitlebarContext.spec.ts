import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setAppLocale } from '@/i18n'
import AppTitlebarContext from '../AppTitlebarContext.vue'

describe('AppTitlebarContext', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  it('updates search label when locale switches', async () => {
    const wrapper = mount(AppTitlebarContext, {
      global: {
        plugins: [i18n],
      },
    })

    expect(wrapper.text()).not.toContain('项目空间')
    expect(wrapper.text()).not.toContain('个人空间')
    expect(wrapper.get('button.search-trigger').attributes('title')).toBe('搜索')

    setAppLocale('en-US')
    await nextTick()

    expect(wrapper.get('button.search-trigger').attributes('title')).toBe('Search')
  })
})
