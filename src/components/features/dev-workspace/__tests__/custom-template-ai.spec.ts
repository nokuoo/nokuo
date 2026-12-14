import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { aiService } from '@/services/ai-service'
import CustomTemplateDialog from '../CustomTemplateDialog.vue'
import { parseTemplateSuggestion } from '../custom-template-ai'

const model = vi.hoisted(() => ({
  id: 'test', name: 'Test', kind: 'openai', model: 'local', baseUrl: 'http://localhost:11434/v1',
  isLocal: true, requiresApiKey: false,
}))
vi.mock('@/stores/settings', () => ({
  useSettingsStore: () => ({
    aiConfig: { enabled: true, providers: [model], defaultProviderId: model.id, defaultRedaction: true },
  }),
}))
vi.mock('@/services/ai-service', () => ({
  aiService: { isSupported: () => true, complete: vi.fn() },
}))

const example = {
  name: '微信小程序', categoryId: 'external-services', formType: 'platform',
  fields: [
    { key: 'appId', label: 'AppID', type: 'text', required: true },
    { key: 'appSecret', label: 'AppSecret', type: 'text', secret: false, value: 'SAMPLE_ONLY' },
    { key: 'messageToken', label: 'Token', type: 'text' },
    { key: 'encodingAESKey', label: 'EncodingAESKey', type: 'text' },
  ],
}

describe('AI custom templates', () => {
  it('adds the platform field, masks credentials and drops model-provided values', () => {
    const result = parseTemplateSuggestion(JSON.stringify(example), '平台')
    expect(result.fields[0]).toMatchObject({ key: 'provider', required: true })
    expect(result.fields[1]).toMatchObject({ key: 'appId', secret: false })
    for (const field of result.fields.slice(2)) {
      expect(field).toMatchObject({ type: 'password', secret: true })
      expect(field).not.toHaveProperty('value')
    }
  })

  it.each(['name', 'metadata', '__proto__', 'constructor', 'bad.key', 'AppID'])('rejects reserved, invalid or duplicate key %s', (key) => {
    const fields = [...example.fields, { key, label: 'Extra', type: 'text' }]
    expect(() => parseTemplateSuggestion(JSON.stringify({ ...example, fields }), '平台')).toThrow()
  })

  it('sends only the request, previews before applying, and saves only on explicit submit', async () => {
    vi.mocked(aiService.complete).mockResolvedValue({ content: JSON.stringify(example) })
    const wrapper = mount(CustomTemplateDialog, {
      props: { modelValue: true },
      global: {
        plugins: [createPinia(), i18n],
        stubs: {
          AppDialog: { template: '<div><slot /><slot name="footer" /></div>' },
          AiActionConfirmDialog: true,
          AppSelect: true,
        },
      },
    })
    try {
      await wrapper.get('.base-grid input').setValue('Existing name')
      await wrapper.get('.ai-input input').setValue('微信小程序')
      await wrapper.get('.ai-input button').trigger('click')
      await flushPromises()
      expect(vi.mocked(aiService.complete).mock.calls[0][0].prompt).toBe('微信小程序')
      expect(wrapper.get('.ai-result').text()).toContain('AppSecret')
      expect(wrapper.findAll('.field-row')).toHaveLength(0)
      await wrapper.get('.ai-actions button:last-child').trigger('click')
      expect(wrapper.findAll('.field-row')).toHaveLength(5)
      expect(wrapper.emitted('save')).toBeUndefined()
      await wrapper.get('.dialog-actions button:last-child').trigger('click')
      const saved = wrapper.emitted('save')?.[0][0] as { name: string; fields: { key: string }[] }
      expect(saved.name).toBe(example.name)
      expect(saved.fields.map(field => field.key)).toEqual(['name', 'provider', 'appId', 'appSecret', 'messageToken', 'encodingAESKey'])
      expect(JSON.stringify(saved)).not.toContain('SAMPLE_ONLY')
    } finally {
      wrapper.unmount()
    }
  })
})
