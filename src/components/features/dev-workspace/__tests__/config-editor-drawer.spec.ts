import { defineComponent, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ConfigEditorDrawer from '../ConfigEditorDrawer.vue'

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  }
})

vi.mock('@/stores/devWorkspace', () => ({
  useDevWorkspaceStore: () => ({
    currentWorkspaceScope: 'personal',
    currentProjectId: null,
    meta: { projects: [] },
  }),
}))

vi.mock('@/components/features/settings/useAiProviders', () => ({
  useAiProviders: () => ({
    canUseAi: ref(false),
  }),
}))

const AppDialogStub = defineComponent({
  name: 'AppDialog',
  props: { modelValue: Boolean },
  template: '<div v-if="modelValue"><slot /><slot name="footer" /></div>',
})

const DynamicConfigFormStub = defineComponent({
  name: 'DynamicConfigForm',
  props: { modelValue: { type: Object, required: true } },
  template: '<div data-testid="dynamic-form" />',
})

describe('ConfigEditorDrawer', () => {
  it('preserves initialFormData when modelValue and initialType change in the same tick', async () => {
    const wrapper = mount(ConfigEditorDrawer, {
      props: {
        modelValue: false,
        initialType: null,
        initialFormData: null,
      },
      global: {
        stubs: {
          AppDialog: AppDialogStub,
          DynamicConfigForm: DynamicConfigFormStub,
          PasteRecognitionDrawer: true,
          EditorAiAssistantPanel: true,
          AppButton: true,
          AppEmptyState: true,
          AppSelect: true,
          FormField: true,
        },
      },
    })

    await wrapper.setProps({
      modelValue: true,
      initialType: 'platform',
      initialFormData: {
        type: 'platform',
        templateId: 'social-platform',
        platformType: 'social',
        name: 'Google OAuth Client - quixotic-market-518002-a0',
        provider: 'Google',
        consoleUrl: 'http://localhost',
        credential: 'secret-value',
        note: 'installed client',
      },
    })
    await nextTick()

    const dynamicForm = wrapper.findComponent(DynamicConfigFormStub)
    expect(dynamicForm.exists()).toBe(true)
    expect(dynamicForm.props('modelValue')).toMatchObject({
      type: 'platform',
      templateId: 'social-platform',
      platformType: 'social',
      name: 'Google OAuth Client - quixotic-market-518002-a0',
      provider: 'Google',
      consoleUrl: 'http://localhost',
      credential: 'secret-value',
      note: 'installed client',
    })
  })
})
