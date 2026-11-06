import { host } from '@/platform/host'
import { browserStorage } from '@/services/browser-storage'
import type { FileNode } from '@/stores/files'
import type { useVaultStore } from '@/stores/vault'

interface FileContentRepositoryOptions {
  vaultStore: ReturnType<typeof useVaultStore>
  isVaultUnlocked: () => boolean
  getNodeById: (id: string) => FileNode | undefined
}

export const createFileContentRepository = ({
  vaultStore,
  isVaultUnlocked,
  getNodeById,
}: FileContentRepositoryOptions) => {
  const saveContent = async (id: string, content: string) => {
    if (isVaultUnlocked()) {
      const node = getNodeById(id)
      const title = node?.name || ''
      await vaultStore.writeDocumentContent(id, title, content)
      return
    }

    if (host.runtime.hasNativeHost) {
      await host.content.saveFileContent(id, content)
    } else {
      browserStorage.setString(`content_${id}`, content)
    }
  }

  const loadContent = async (id: string): Promise<string | undefined> => {
    if (isVaultUnlocked()) {
      return await vaultStore.readDocumentContent(id)
    }

    if (host.runtime.hasNativeHost) {
      return await host.content.getFileContent(id)
    }

    return browserStorage.getString(`content_${id}`) || undefined
  }

  const deleteContent = async (id: string) => {
    if (isVaultUnlocked()) {
      await vaultStore.deleteDocument(id)
      return
    }

    if (host.runtime.hasNativeHost) {
      await host.content.deleteFileContent(id)
    } else {
      browserStorage.remove(`content_${id}`)
    }
  }

  const copyContent = async (sourceId: string, targetId: string) => {
    if (isVaultUnlocked()) {
      await vaultStore.copyDocument(sourceId, targetId)
      return
    }

    if (host.runtime.hasNativeHost) {
      await host.content.copyFileContent(sourceId, targetId)
    } else {
      const value = browserStorage.getString(`content_${sourceId}`) || ''
      browserStorage.setString(`content_${targetId}`, value)
    }
  }

  return {
    saveContent,
    loadContent,
    deleteContent,
    copyContent,
  }
}
