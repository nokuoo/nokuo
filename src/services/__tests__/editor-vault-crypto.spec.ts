import { describe, expect, it, vi } from 'vitest'

vi.mock('@/stores/vault', () => ({
  useVaultStore: () => ({
    state: { isUnlocked: true, currentDocId: 'doc-1' },
    isSessionActive: () => true,
    getBlockKey: async () => new Uint8Array(32).fill(7),
    verifyPassword: async () => true,
    unlockVault: async () => true,
    refreshVaultConfig: async () => {},
  }),
}))

import { createEditorVaultAdapter } from '../editor-vault-adapter'

describe('editor Vault encryption', () => {
  it('encrypts and decrypts content through the real Vault crypto service', async () => {
    const adapter = createEditorVaultAdapter(() => 'doc-1')
    const key = await adapter.getBlockKey('block-1')
    const encrypted = await adapter.encrypt('local secret', key)
    expect(encrypted.ciphertext).not.toContain('local secret')
    expect(encrypted.nonce).toBeTruthy()
    await expect(adapter.decrypt(encrypted, key)).resolves.toBe('local secret')
  })
})
