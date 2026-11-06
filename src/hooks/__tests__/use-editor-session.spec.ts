import { computed, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditorSession } from '../use-editor-session'
import type { FileNode } from '@/stores/files'

const createFileNode = (overrides: Partial<FileNode> = {}): FileNode => ({
  id: overrides.id || 'file-1',
  name: overrides.name || 'Original.md',
  type: 'file',
  parentId: 'root_notes',
  path: overrides.path || overrides.name || 'Original.md',
  content: overrides.content || '',
  createdAt: overrides.createdAt || new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: overrides.updatedAt || new Date('2026-06-12T00:00:00.000Z'),
})

const flushTicks = async () => {
  await nextTick()
  await nextTick()
}

describe('useEditorSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not rewrite the editable title element while typing', async () => {
    const currentFile = ref<FileNode | null>(createFileNode())
    const filesStore = {
      setCurrentFile: vi.fn(async () => {}),
      renameNode: vi.fn(),
      loadFromStorage: vi.fn(async () => {}),
      initSampleData: vi.fn(async () => {}),
    }
    const vaultStore = {
      state: {
        isUnlocked: false,
      },
      setCurrentDocId: vi.fn(),
    }
    const session = useEditorSession({
      currentFile: computed(() => currentFile.value),
      filesStore: filesStore as any,
      vaultStore: vaultStore as any,
      vaultLocked: computed(() => false),
    })
    const titleElement = document.createElement('h1')
    session.titleRef.value = titleElement
    await flushTicks()

    const descriptor = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')
    if (!descriptor?.set || !descriptor.get) {
      throw new Error('Node.textContent descriptor is unavailable')
    }
    const textWrites: string[] = []
    Object.defineProperty(titleElement, 'textContent', {
      configurable: true,
      get() {
        return descriptor.get!.call(this)
      },
      set(value) {
        textWrites.push(value ?? '')
        descriptor.set!.call(this, value)
      },
    })

    titleElement.textContent = 'Original新'
    textWrites.length = 0
    session.handleTitleInput({ target: titleElement } as unknown as Event)
    await flushTicks()

    expect(textWrites).toEqual([])
    expect(filesStore.renameNode).not.toHaveBeenCalled()
  })

  it('syncs the editable title to the file tree on blur', async () => {
    const currentFile = ref<FileNode | null>(createFileNode())
    const filesStore = {
      setCurrentFile: vi.fn(async () => {}),
      renameNode: vi.fn(),
      loadFromStorage: vi.fn(async () => {}),
      initSampleData: vi.fn(async () => {}),
    }
    const vaultStore = {
      state: {
        isUnlocked: false,
      },
      setCurrentDocId: vi.fn(),
    }
    const session = useEditorSession({
      currentFile: computed(() => currentFile.value),
      filesStore: filesStore as any,
      vaultStore: vaultStore as any,
      vaultLocked: computed(() => false),
    })
    const titleElement = document.createElement('h1')
    session.titleRef.value = titleElement
    await flushTicks()

    titleElement.textContent = 'Renamed'
    session.handleTitleInput({ target: titleElement } as unknown as Event)
    session.handleTitleBlur()

    expect(filesStore.renameNode).toHaveBeenCalledWith('file-1', 'Renamed.md')
  })
})
