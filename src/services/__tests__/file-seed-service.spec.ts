import { describe, expect, it, vi } from 'vitest'
import { fixDuplicateFileIds, initSampleFiles } from '@/services/file-seed-service'
import type { FileNode } from '@/stores/files'

const createNode = (overrides: Partial<FileNode> = {}): FileNode => ({
  id: overrides.id || 'node-1',
  name: overrides.name || 'node.md',
  type: overrides.type || 'file',
  parentId: overrides.parentId,
  path: overrides.path || overrides.name || 'node.md',
  content: overrides.content,
  children: overrides.children,
  createdAt: overrides.createdAt || new Date('2026-04-15T00:00:00.000Z'),
  updatedAt: overrides.updatedAt || new Date('2026-04-15T00:00:00.000Z'),
  deletedAt: overrides.deletedAt,
  originalParentId: overrides.originalParentId,
})

describe('file-seed-service', () => {
  it('repairs duplicate ids and updates child parent references', () => {
    const saveToStorage = vi.fn()
    const files: FileNode[] = [
      createNode({ id: 'dup', name: 'A', type: 'folder', path: 'A' }),
      createNode({ id: 'dup', name: 'B', type: 'folder', path: 'B' }),
      createNode({ id: 'child', parentId: 'dup', name: 'child.md', path: 'B/child.md' }),
    ]

    fixDuplicateFileIds({
      files,
      generateId: () => 'fixed-id',
      saveToStorage,
    })

    expect(files[1].id).toBe('fixed-id')
    expect(files[2].parentId).toBe('fixed-id')
    expect(saveToStorage).toHaveBeenCalledTimes(1)
  })

  it('creates sample structure and selects the welcome file for an empty workspace', async () => {
    const files: FileNode[] = []
    const createdFolders: FileNode[] = []
    const createdFiles: FileNode[] = []
    const currentFileSpy = vi.fn()
    const updateContentSpy = vi.fn()

    const createFolder = (name: string, parentId?: string, customId?: string) => {
      const folder = createNode({
        id: customId || `${name}-id`,
        name,
        type: 'folder',
        parentId,
        path: parentId ? `${parentId}/${name}` : name,
      })
      files.push(folder)
      createdFolders.push(folder)
      return folder
    }

    const createFile = async (name: string, parentId?: string) => {
      const file = createNode({
        id: `${name}-id`,
        name,
        type: 'file',
        parentId,
        path: parentId ? `${parentId}/${name}` : name,
      })
      files.push(file)
      createdFiles.push(file)
      return file
    }

    await initSampleFiles({
      files,
      getNodeById: (id) => files.find(node => node.id === id),
      createFolder,
      createFile,
      updateFileContent: updateContentSpy,
      setCurrentFile: currentFileSpy,
      rootCategories: [
        { id: 'root_notes', name: 'Notes' },
        { id: 'root_snippets', name: 'Snippets' },
        { id: 'root_diaries', name: 'Diaries' },
        { id: 'root_trash', name: 'Trash' },
      ],
      sampleText: {
        welcomeTitle: 'Welcome',
        welcomeContent: 'hello world',
        workFolder: 'Work',
        meetingNotesTitle: 'Meeting',
        reactTipsTitle: 'React',
        diaryTitle: 'Diary',
      },
    })

    expect(createdFolders.map(node => node.id)).toEqual([
      'root_notes',
      'root_snippets',
      'root_diaries',
      'root_trash',
      'Work-id',
    ])
    expect(createdFiles.map(node => node.name)).toEqual([
      'Welcome',
      'Meeting',
      'React',
      'Diary',
    ])
    expect(updateContentSpy).toHaveBeenCalledWith('Welcome-id', 'hello world')
    expect(currentFileSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 'Welcome-id' }))
  })
})
