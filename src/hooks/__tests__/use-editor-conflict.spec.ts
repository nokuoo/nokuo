import { computed, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useEditorConflict } from '../use-editor-conflict'
import type { FileNode } from '@/stores/files'

const currentFile: FileNode = {
  id: 'doc-1',
  name: 'Doc.md',
  type: 'file',
  path: 'Doc.md',
  content: 'local',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
}

describe('useEditorConflict', () => {
  it('hides deferred remote pending state while the current editor is active', () => {
    const syncStore = {
      conflicts: new Map(),
      isSyncing: false,
      syncError: null,
      isCurrentEditorRemoteSyncDeferred: true,
    }
    const vaultStore = {
      remoteSyncConflicts: {},
      getDocRemoteSyncStatus: vi.fn(() => ({ state: 'pending' })),
    }

    const { remoteSyncState, syncStatusText } = useEditorConflict({
      currentFile: computed(() => currentFile),
      filesStore: {} as any,
      syncStore: syncStore as any,
      vaultStore: vaultStore as any,
      isSaving: ref(false),
      hasUnsavedChanges: ref(false),
      setEditorContent: vi.fn(),
      setHasUnsavedChanges: vi.fn(),
    })

    expect(remoteSyncState.value).toBe('idle')
    expect(syncStatusText.value).toBe('已保存')
  })
})
