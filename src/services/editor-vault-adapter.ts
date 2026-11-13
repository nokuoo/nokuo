import type { VaultAdapter } from '@nokuo/editor'
import { useVaultStore } from '@/stores/vault'
import { cryptoService } from '@/utils/crypto'

export function createEditorVaultAdapter(getDocumentId: () => string | null): VaultAdapter {
  const vault = useVaultStore()

  return {
    state: {
      get isUnlocked() { return vault.state.isUnlocked },
      get currentDocId() { return getDocumentId() || vault.state.currentDocId },
    },
    isSessionActive: minutes => vault.isSessionActive(minutes),
    getBlockKey: (blockId, docId) => vault.getBlockKey(blockId, docId || getDocumentId() || undefined),
    verifyPassword: password => vault.verifyPassword(password),
    unlockVault: password => vault.unlockVault(password),
    refreshVaultConfig: () => vault.refreshVaultConfig(),
    encrypt: (content, key) => cryptoService.encrypt(content, key),
    decrypt: (data, key) => cryptoService.decrypt(data, key),
  }
}
