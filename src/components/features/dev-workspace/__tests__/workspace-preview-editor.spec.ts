import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import WorkspacePreviewDrawer from '../WorkspacePreviewDrawer.vue'

vi.mock('@/services/editor-vault-adapter', () => ({
  createEditorVaultAdapter: () => ({
    state: { isUnlocked: false, currentDocId: 'doc-1' },
    isSessionActive: () => false,
    getBlockKey: async () => new Uint8Array(32),
    verifyPassword: async () => false,
    unlockVault: async () => false,
    encrypt: async () => ({ ciphertext: '', nonce: '' }),
    decrypt: async () => '',
  }),
}))

describe('workspace document preview', () => {
  it('renders a document with the independent editor in read-only mode', async () => {
    const i18n = createI18n({ legacy: false, locale: 'en', missingWarn: false, fallbackWarn: false, messages: { en: {} } })
    const wrapper = mount(WorkspacePreviewDrawer, {
      props: {
        modelValue: true,
        mode: 'document',
        documentFile: { id: 'doc-1', name: 'Doc.md', type: 'file', path: 'notes/Doc.md', createdAt: new Date(), updatedAt: new Date() },
        documentContent: JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Preview content' }] }] }),
      },
      global: { plugins: [i18n], stubs: { ConfigCard: true, AppButton: true } },
    })
    await flushPromises()
    const editor = document.body.querySelector('.drawer-document-preview .ProseMirror')
    expect(editor?.textContent).toContain('Preview content')
    expect(editor?.getAttribute('contenteditable')).toBe('false')
    expect(document.body.querySelector('.drawer-document-preview .editor-toolbar')).toBeNull()
    wrapper.unmount()
  })
})
