import { describe, expect, it } from 'vitest'
import { sortFileTreeNodes } from '../file-tree-sort'
import type { FileNode } from '@/stores/files'

const createNode = (overrides: Partial<FileNode>): FileNode => ({
  id: overrides.id || 'node',
  name: overrides.name || 'Node.md',
  type: overrides.type || 'file',
  parentId: overrides.parentId,
  path: overrides.path || overrides.name || 'Node.md',
  children: overrides.children,
  createdAt: overrides.createdAt || new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: overrides.updatedAt || new Date('2026-06-12T00:00:00.000Z'),
})

describe('file tree sorting', () => {
  it('keeps manual order for roots and children', () => {
    const nodes = [
      createNode({
        id: 'b-folder',
        name: 'B',
        type: 'folder',
        children: [
          createNode({ id: 'z', name: 'z.md' }),
          createNode({ id: 'a', name: 'a.md' }),
        ],
      }),
      createNode({ id: 'a-folder', name: 'A', type: 'folder' }),
      createNode({ id: 'm-file', name: 'm.md' }),
    ]

    const sorted = sortFileTreeNodes(nodes, { sortMode: 'manual', foldersFirst: true })

    expect(sorted.map(node => node.id)).toEqual(['b-folder', 'a-folder', 'm-file'])
    expect(sorted[0].children?.map(node => node.id)).toEqual(['z', 'a'])
  })

  it('sorts by name when name mode is selected', () => {
    const nodes = [
      createNode({ id: 'z', name: 'z.md' }),
      createNode({ id: 'a', name: 'a.md' }),
    ]

    const sorted = sortFileTreeNodes(nodes, { sortMode: 'name', foldersFirst: true })

    expect(sorted.map(node => node.id)).toEqual(['a', 'z'])
  })

  it('does not sort collapsed descendants when expanded folders are provided', () => {
    const nodes = [
      createNode({
        id: 'folder',
        name: 'Folder',
        type: 'folder',
        children: [
          createNode({ id: 'z', name: 'z.md' }),
          createNode({ id: 'a', name: 'a.md' }),
        ],
      }),
    ]

    const sorted = sortFileTreeNodes(nodes, { sortMode: 'name', foldersFirst: true }, {
      expandedFolders: new Set(),
    })

    expect(sorted[0].children?.map(node => node.id)).toEqual(['z', 'a'])
  })
})
