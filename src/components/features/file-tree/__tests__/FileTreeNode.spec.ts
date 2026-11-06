import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FileTreeNode from '../FileTreeNode.vue'
import { FILE_TREE_DRAG_SORT_KEY } from '../use-file-tree-drag-sort'
import type { FileNode } from '@/stores/files'

vi.mock('vue-i18n', () => ({
  createI18n: () => ({
    global: {
      t: (key: string) => key,
      locale: ref('zh-CN'),
    },
  }),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

const node: FileNode = {
  id: 'doc-1',
  name: 'Document.md',
  type: 'file',
  path: 'Document.md',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
}

const dragSort = {
  isDragging: ref(false),
  dragNodeId: ref<string | null>(null),
  dropTargetNodeId: ref<string | null>(null),
  dropPosition: ref(null),
  handleDragStart: vi.fn(),
  consumeClickSuppression: vi.fn(() => false),
  handleDragOverNode: vi.fn(),
  handleDragLeaveNode: vi.fn(),
  executeDrop: vi.fn(),
  cancelDrag: vi.fn(),
}

const mountNode = () => {
  setActivePinia(createPinia())

  return mount(FileTreeNode, {
    props: {
      node,
      expandedFolders: new Set<string>(),
      depth: 0,
    },
    global: {
      plugins: [createPinia()],
      provide: {
        [FILE_TREE_DRAG_SORT_KEY as symbol]: dragSort,
        fileTreeDragStart: vi.fn(),
      },
      mocks: {
        $t: (key: string) => key,
      },
    },
  })
}

describe('FileTreeNode menu listener', () => {
  let addEventListenerSpy: ReturnType<typeof vi.spyOn>
  let removeEventListenerSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    addEventListenerSpy = vi.spyOn(window, 'addEventListener')
    removeEventListenerSpy = vi.spyOn(window, 'removeEventListener')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers the outside-click listener only while its menu is open', async () => {
    const wrapper = mountNode()

    expect(addEventListenerSpy).not.toHaveBeenCalledWith('click', expect.any(Function))

    await wrapper.find('.tree-action-btn').trigger('click')
    await nextTick()

    expect(addEventListenerSpy).toHaveBeenCalledWith('click', expect.any(Function))

    await wrapper.find('.tree-action-btn').trigger('click')
    await nextTick()

    expect(removeEventListenerSpy).toHaveBeenCalledWith('click', expect.any(Function))
  })
})
