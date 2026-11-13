import { nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DynamicConfigForm from '../forms/DynamicConfigForm.vue'
import { createDefaultConfig } from '../devWorkspaceSchema'
import FormField from '@/components/ui/form/FormField.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'

const locale = ref<'en' | 'zh'>('en')

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const english: Record<string, string> = {
        'devWorkspace.dynamicForm.templateLabel': 'Template',
        'devWorkspace.dynamicForm.selectFieldPlaceholder': `Select ${params?.label || ''}`,
        'devWorkspace.dynamicForm.providerPreset': 'Provider presets',
        'devWorkspace.dynamicForm.provider': 'Provider',
        'devWorkspace.dynamicForm.selectProvider': 'Select provider',
        'devWorkspace.dynamicForm.providerName': 'Provider name',
        'devWorkspace.dynamicForm.providerNamePlaceholder': 'Enter a custom provider name',
        'devWorkspace.dynamicForm.managementInfo': 'Management info',
        'devWorkspace.dynamicForm.advancedManagement': 'Advanced info',
        'devWorkspace.dynamicForm.environment': 'Environment',
        'devWorkspace.dynamicForm.status': 'Status',
        'devWorkspace.dynamicForm.expiry': 'Expiration',
        'devWorkspace.dynamicForm.rotationInterval': 'Rotation interval',
        'devWorkspace.dynamicForm.rotationIntervalPlaceholder': 'Enter days',
        'devWorkspace.dynamicForm.lastRotated': 'Last rotated',
        'devWorkspace.dynamicForm.tags': 'Tags',
        'devWorkspace.dynamicForm.tagPlaceholder': 'Enter tags',
        'devWorkspace.dynamicForm.environmentOptions.production': 'Production',
        'devWorkspace.dynamicForm.environmentOptions.staging': 'Staging',
        'devWorkspace.dynamicForm.environmentOptions.testing': 'Testing',
        'devWorkspace.dynamicForm.environmentOptions.development': 'Development',
        'devWorkspace.dynamicForm.environmentOptions.other': 'Other',
        'devWorkspace.dynamicForm.statusOptions.active': 'Active',
        'devWorkspace.dynamicForm.statusOptions.expiring': 'Expiring soon',
        'devWorkspace.dynamicForm.statusOptions.expired': 'Expired',
        'devWorkspace.dynamicForm.statusOptions.rotation-due': 'Rotation due',
        'devWorkspace.dynamicForm.statusOptions.disabled': 'Disabled',
        'devWorkspace.dynamicForm.otherProvider': 'Other',
      }
      const chinese: Record<string, string> = {
        'devWorkspace.dynamicForm.environmentOptions.production': '生产环境',
        'devWorkspace.dynamicForm.environmentOptions.staging': '预发布环境',
        'devWorkspace.dynamicForm.environmentOptions.testing': '测试环境',
        'devWorkspace.dynamicForm.environmentOptions.development': '开发环境',
        'devWorkspace.dynamicForm.environmentOptions.other': '其他',
        'devWorkspace.dynamicForm.statusOptions.active': '正常',
        'devWorkspace.dynamicForm.statusOptions.expiring': '即将过期',
        'devWorkspace.dynamicForm.statusOptions.expired': '已过期',
        'devWorkspace.dynamicForm.statusOptions.rotation-due': '需要轮换',
        'devWorkspace.dynamicForm.statusOptions.disabled': '已停用',
      }
      if (locale.value === 'zh') {
        return chinese[key] || english[key] || key
      }
      return english[key] || key
    },
    locale,
  }),
  createI18n: () => ({
    global: { t: (key: string) => key },
  }),
}))

vi.mock('@/i18n', () => ({
  getAppLocale: () => (locale.value === 'zh' ? 'zh-CN' : 'en-US'),
  t: (key: string) => key,
}))

describe('DynamicConfigForm', () => {
  it('renders credential fields and shared lifecycle controls from the template', async () => {
    const modelValue = {
      ...createDefaultConfig('apikey'),
      templateId: 'access-credential',
      categoryId: 'credentials',
    }
    const wrapper = mount(DynamicConfigForm, { props: { modelValue } })

    expect(wrapper.text()).toContain('Access credential')
    expect(wrapper.text()).toContain('Credential mode')
    expect(wrapper.text()).toContain('API Key')
    expect(wrapper.text()).toContain('Advanced info')
    expect(wrapper.text()).toContain('Environment')

    await wrapper.find('button.management-toggle').trigger('click')

    expect(wrapper.text()).toContain('Environment')
    expect(wrapper.text()).toContain('Expiration')
  })

  it('renders provider presets for platform templates', () => {
    const modelValue = {
      ...createDefaultConfig('platform'),
      templateId: 'payment',
      categoryId: 'external-services',
      platformType: 'payment',
    }
    const wrapper = mount(DynamicConfigForm, { props: { modelValue } })

    expect(wrapper.text()).toContain('Payment platform')
    expect(wrapper.text()).toContain('Provider presets')
    expect(wrapper.text()).toContain('Provider')
  })

  it('updates shared select options when locale changes', async () => {
    locale.value = 'en'
    const wrapper = mount(DynamicConfigForm, {
      props: {
        modelValue: {
          ...createDefaultConfig('apikey'),
          templateId: 'access-credential',
          categoryId: 'credentials',
        },
      },
    })

    await wrapper.find('button.management-toggle').trigger('click')

    const selects = wrapper.findAllComponents(AppSelect)
    const environmentSelect = selects.find((select) => select.props('options')?.some((option: { label: string }) => option.label === 'Production'))
    const statusSelect = selects.find((select) => select.props('options')?.some((option: { label: string }) => option.label === 'Active'))
    expect(environmentSelect?.props('options')).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Production', value: 'production' }),
    ]))
    expect(statusSelect?.props('options')).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Active', value: 'active' }),
    ]))

    locale.value = 'zh'
    await nextTick()

    expect(environmentSelect?.props('options')).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: '生产环境', value: 'production' }),
    ]))
    expect(statusSelect?.props('options')).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: '正常', value: 'active' }),
    ]))
  })

  it('renders fields only when their visibleWhen condition matches', () => {
    locale.value = 'en'
    const hiddenWrapper = mount(DynamicConfigForm, {
      props: {
        modelValue: {
          ...createDefaultConfig('apikey'),
          templateId: 'access-credential',
          categoryId: 'credentials',
          credentialMode: 'api-key',
        },
      },
    })
    expect(hiddenWrapper.findAllComponents(FormField).map((field) => field.props('label'))).not.toContain('Secret / Key')

    const visibleWrapper = mount(DynamicConfigForm, {
      props: {
        modelValue: {
          ...createDefaultConfig('apikey'),
          templateId: 'access-credential',
          categoryId: 'credentials',
          credentialMode: 'access-key',
        },
      },
    })
    expect(visibleWrapper.findAllComponents(FormField).map((field) => field.props('label'))).toContain('Secret / Key')
  })

  it('masks multiline payment keys and preserves drafts while switching providers', async () => {
    locale.value = 'en'
    const pem = '-----BEGIN PRIVATE KEY-----\nAUDIT_ONLY\n-----END PRIVATE KEY-----'
    const wrapper = mount(DynamicConfigForm, {
      props: { modelValue: {
        ...createDefaultConfig('platform'), templateId: 'payment', platformType: 'payment',
        provider: 'wechat-pay', metadata: { mchId: 'merchant-id', privateKey: pem },
      } },
    })
    await nextTick()
    const hiddenKey = wrapper.find('input[type="password"][aria-label="Merchant API private key"]')
    expect(hiddenKey.exists()).toBe(true)
    expect(hiddenKey.attributes('readonly')).toBeDefined()
    expect(wrapper.find('textarea[aria-label="Merchant API private key"]').exists()).toBe(false)
    await hiddenKey.trigger('click')
    const privateKey = wrapper.find('textarea[aria-label="Merchant API private key"]')
    expect((privateKey.element as HTMLTextAreaElement).value).toBe(pem)

    const providerSelect = wrapper.findAllComponents(AppSelect).find((select) =>
      select.props('options')?.some((option: { value: string | number }) => option.value === 'wechat-pay'))!
    providerSelect.vm.$emit('update:modelValue', 'alipay')
    await nextTick()
    expect(wrapper.text()).toContain('Alipay public key')
    providerSelect.vm.$emit('update:modelValue', 'wechat-pay')
    await nextTick()
    const hiddenAgain = wrapper.find('input[type="password"][aria-label="Merchant API private key"]')
    expect(hiddenAgain.exists()).toBe(true)
    await hiddenAgain.trigger('click')
    expect((wrapper.find('textarea[aria-label="Merchant API private key"]').element as HTMLTextAreaElement).value).toBe(pem)
  })
})
