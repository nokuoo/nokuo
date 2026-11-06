import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import EditorConflictBanner from '../EditorConflictBanner.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const messages: Record<string, string> = {
        'sync.conflict.title': `Conflict Detected: ${params?.path || ''}`,
        'sync.conflict.desc': 'The file has been modified externally. Please choose how to resolve this conflict.',
        'sync.conflict.saveConflictCopy': 'Save Conflict Copy',
        'sync.conflict.saveConflictCopyHint': 'Keep local version unchanged, save the remote version as a new conflict copy file.',
        'sync.conflict.keepRemote': 'Keep Remote',
        'sync.conflict.keepLocal': 'Keep Local',
      }
      return messages[key] || key
    },
  }),
}))

describe('EditorConflictBanner', () => {
  it('renders translated conflict actions', () => {
    const wrapper = mount(EditorConflictBanner, {
      props: {
        conflict: {
          fileId: 'file-1',
          filePath: '/notes/demo.md',
          localContent: '',
          remoteContent: '',
          timestamp: Date.parse('2026-06-21T12:00:00Z'),
        },
      },
    })

    expect(wrapper.text()).toContain('Conflict Detected: /notes/demo.md')
    expect(wrapper.text()).toContain('Save Conflict Copy')
    expect(wrapper.text()).toContain('Keep Remote')
    expect(wrapper.text()).toContain('Keep Local')
  })
})
