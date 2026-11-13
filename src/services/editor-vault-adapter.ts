import type { VaultAdapter } from '@nokuo/editor'
import { useVaultStore } from '@/stores/vault'
import { cryptoService } from '@/utils/crypto'

export function createEditorVaultAdapter(
  getDocumentId: () => string | null,
  options: { ensureDocument?: boolean } = {},
): VaultAdapter {
  const vault = useVaultStore()

  return {
    state: {
      get isUnlocked() { return vault.state.isUnlocked },
      get currentDocId() { return getDocumentId() || vault.state.currentDocId },
    },
    isSessionActive: minutes => vault.isSessionActive(minutes),
    getBlockKey: async (blockId, docId) => {
      const targetDocId = docId || getDocumentId() || undefined
      // 配置条目/项目的说明没有独立文档，首次插入 Vault Block 时补建 manifest 条目
      if (targetDocId && options.ensureDocument) {
        await vault.ensureDocumentEntry(targetDocId, false)
      }
      return vault.getBlockKey(blockId, targetDocId)
    },
    verifyPassword: password => vault.verifyPassword(password),
    unlockVault: password => vault.unlockVault(password),
    refreshVaultConfig: () => vault.refreshVaultConfig(),
    encrypt: (content, key) => cryptoService.encrypt(content, key),
    decrypt: (data, key) => cryptoService.decrypt(data, key),
  }
}
