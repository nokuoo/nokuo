import type { FileNode } from '@/stores/files'

interface RootCategoryDefinition {
  id: string
  name: string
}

interface FileSeedServiceOptions {
  files: FileNode[]
  generateId: () => string
  saveToStorage: () => Promise<void> | void
  getNodeById: (id: string) => FileNode | undefined
  createFolder: (name: string, parentId?: string, customId?: string) => FileNode
  createFile: (name: string, parentId?: string) => Promise<FileNode>
  updateFileContent: (id: string, content: string) => Promise<void>
  setCurrentFile: (file: FileNode | null) => Promise<void> | void
}

export const fixDuplicateFileIds = ({
  files,
  generateId,
  saveToStorage,
}: Pick<FileSeedServiceOptions, 'files' | 'generateId' | 'saveToStorage'>) => {
  const ids = new Set<string>()
  let hasChanges = false

  files.forEach(node => {
    if (ids.has(node.id)) {
      const oldId = node.id
      node.id = generateId()
      hasChanges = true
      files.forEach(child => {
        if (child.parentId === oldId) {
          child.parentId = node.id
        }
      })
    }
    ids.add(node.id)
  })

  if (hasChanges) {
    void saveToStorage()
  }
}

export const initSampleFiles = async ({
  files,
  getNodeById,
  createFolder,
  createFile,
  updateFileContent,
  setCurrentFile,
  rootCategories,
  sampleText,
}: Omit<FileSeedServiceOptions, 'generateId' | 'saveToStorage'> & {
  rootCategories: RootCategoryDefinition[]
  sampleText: Record<string, string>
}) => {
  rootCategories.forEach(category => {
    if (!getNodeById(category.id)) {
      createFolder(category.name, undefined, category.id)
    }
  })

  if (files.length > rootCategories.length) {
    return
  }

  const [notesCategory, snippetsCategory, diariesCategory] = rootCategories
  const welcomeFile = await createFile(sampleText.welcomeTitle, notesCategory?.id)
  welcomeFile.content = sampleText.welcomeContent

  const workFolder = createFolder(sampleText.workFolder, notesCategory?.id)
  await createFile(sampleText.meetingNotesTitle, workFolder.id)

  await createFile(sampleText.reactTipsTitle, snippetsCategory?.id)
  await createFile(sampleText.diaryTitle, diariesCategory?.id)

  await updateFileContent(welcomeFile.id, welcomeFile.content!)
  await setCurrentFile(welcomeFile)
}
