import { host } from '@/platform/host'
import { notificationService } from '@/services/notification-service'
import { importManager, type ImportStats } from '@/utils/importManager'
import type { FileNode } from '@/stores/files'

interface ImportedFile {
  relativePath?: string
  relative_path?: string
  content: string
  name?: string
}

interface FileImportServiceOptions {
  targetParentId: string
  validateFolderImport: (targetParentId: string, relativeFolderDepth: number) => { ok: boolean; message?: string }
  createFileNode: (name: string, parentId?: string, content?: string) => FileNode
  createFolderNode: (name: string, parentId?: string, customId?: string) => FileNode
  pushNode: (node: FileNode) => void
  saveContent: (id: string, content: string) => Promise<void>
  saveToStorage: () => Promise<void>
}

const createImportStats = (): ImportStats => ({
  processed: 0,
  unsupported: new Set(),
  images: 0,
  toggles: 0,
  databases: 0,
  errors: 0,
})

const buildImportReport = (stats: ImportStats) => {
  const unsupportedList = Array.from(stats.unsupported).join('\n')
  let message = `已成功导入 ${stats.processed} 个文件\n`

  if (stats.images > 0 || stats.toggles > 0 || stats.databases > 0 || stats.unsupported.size > 0) {
    message += `\n检测到以下特殊内容已处理：\n`
    if (stats.images > 0) message += `- 图片: ${stats.images} (需手动处理本地资源)\n`
    if (stats.toggles > 0) message += `- Toggle Block: ${stats.toggles} (已转为标题+列表)\n`
    if (stats.databases > 0) message += `- Database: ${stats.databases} (已保留链接或文本)\n`
    if (stats.unsupported.size > 0) {
      message += `\n以下类型未完全支持 (已转为代码块):\n${unsupportedList}`
    }
  }

  return message
}

const importFiles = async (importedFiles: ImportedFile[], options: FileImportServiceOptions) => {
  const stats = createImportStats()
  const folderMap = new Map<string, string>()

  for (const file of importedFiles) {
    const relativePath = file.relativePath || file.relative_path || file.name
    if (!relativePath) {
      continue
    }

    const parts = relativePath.split(/[/\\]/).filter(Boolean)
    if (parts.length === 0) {
      continue
    }

    parts.pop()
    const depthValidation = options.validateFolderImport(options.targetParentId, parts.length)
    if (!depthValidation.ok) {
      throw new Error(depthValidation.message || 'Folder depth limit exceeded')
    }
  }

  for (const file of importedFiles) {
    const cleanContent = importManager.normalize(file.content, stats)
    stats.processed++

    const relativePath = file.relativePath || file.relative_path || file.name
    if (!relativePath) {
      stats.errors++
      console.warn('[file-import-service] Skip imported file without relative path', file)
      continue
    }

    const parts = relativePath.split(/[/\\]/).filter(Boolean)
    if (parts.length === 0) {
      stats.errors++
      console.warn('[file-import-service] Skip imported file with invalid relative path', file)
      continue
    }

    const fileName = parts.pop()!
    const dirPath = parts.join('/')

    let currentParentId = options.targetParentId

    if (dirPath) {
      if (folderMap.has(dirPath)) {
        currentParentId = folderMap.get(dirPath)!
      } else {
        let currentPath = ''
        let parentId = options.targetParentId

        for (const part of parts) {
          currentPath = currentPath ? `${currentPath}/${part}` : part

          if (folderMap.has(currentPath)) {
            parentId = folderMap.get(currentPath)!
          } else {
            const newFolder = options.createFolderNode(part, parentId)
            options.pushNode(newFolder)
            folderMap.set(currentPath, newFolder.id)
            parentId = newFolder.id
          }
        }

        currentParentId = parentId
      }
    }

    const newFile = options.createFileNode(fileName, currentParentId, cleanContent)
    options.pushNode(newFile)
    await options.saveContent(newFile.id, cleanContent)
  }

  await options.saveToStorage()
  return stats
}

export const importFolderFromPath = async (folderPath: string, options: FileImportServiceOptions) => {
  if (!host.runtime.hasNativeHost) return

  try {
    const importedFiles = await host.dialog.importMarkdownFiles(folderPath)
    if (!importedFiles.length) {
      notificationService.info('未检测到可导入的 Markdown 文件。')
      return
    }

    const stats = await importFiles(importedFiles, options)
    notificationService.info(buildImportReport(stats))
  } catch (error) {
    console.error('Import folder failed:', error)
    notificationService.error(error instanceof Error ? error.message : '导入失败，请检查路径或查看控制台日志。')
  }
}

export const importFolderWithDialog = async (options: FileImportServiceOptions) => {
  if (!host.runtime.hasNativeHost) return

  try {
    const result = await host.dialog.showOpenFolderDialog()
    if (result.canceled || !result.filePaths.length) return

    await importFolderFromPath(result.filePaths[0], options)
  } catch (error) {
    console.error('Import folder failed:', error)
    notificationService.error(error instanceof Error ? error.message : '导入失败，请检查控制台日志。')
  }
}
