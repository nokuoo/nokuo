import { reactive, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'

const state = reactive({ isUnlocked: true, currentDocId: 'active-document' })
const getBlockKey = vi.fn(async () => new Uint8Array(32))
vi.mock('@/stores/vault', () => ({
  useVaultStore: () => ({
    state, getBlockKey,
    isSessionActive: () => true,
    verifyPassword: async () => true,
    unlockVault: async () => true,
    refreshVaultConfig: async () => {},
  }),
}))
vi.mock('@/utils/crypto', () => ({
  cryptoService: { encrypt: vi.fn(), decrypt: vi.fn() },
}))

import { createEditorVaultAdapter } from '../editor-vault-adapter'

describe('editor Vault adapter', () => {
  it('uses the preview document when deriving a block key', async () => {
    const documentId = ref<string | null>('preview-document')
    const adapter = createEditorVaultAdapter(() => documentId.value)
    await adapter.getBlockKey('block-1')
    expect(getBlockKey).toHaveBeenCalledWith('block-1', 'preview-document')
    await adapter.getBlockKey('block-2', 'stored-document')
    expect(getBlockKey).toHaveBeenCalledWith('block-2', 'stored-document')
    expect(adapter.state.currentDocId).toBe('preview-document')
    documentId.value = null
    expect(adapter.state.currentDocId).toBe('active-document')
    state.isUnlocked = false
    expect(adapter.state.isUnlocked).toBe(false)
  })
})
