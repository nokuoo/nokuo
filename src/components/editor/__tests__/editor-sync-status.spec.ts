import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import EditorHeader from '../EditorHeader.vue'
import EditorStatusBar from '../EditorStatusBar.vue'
import type { FileNode } from '@/stores/files'

const currentFile: FileNode = {
  id: 'doc-1',
  name: '同步状态.md',
  type: 'file',
  path: 'notes/同步状态.md',
  createdAt: new Date(),
  updatedAt: new Date(),
}

const mountHeader = (props: Partial<InstanceType<typeof EditorHeader>['$props']> = {}) => {
  const pinia = createPinia()
  setActivePinia(pinia)

  return mount(EditorHeader, {
    props: {
      currentFile,
      hasUnsavedChanges: false,
      isDevicePreviewMode: false,
      isEditorFullWidth: false,
      syncStatus: 'synced',
      syncStatusText: '已同步',
      linkedProjectCount: 0,
      remoteSyncState: 'idle',
      remoteConflictCount: 0,
      ...props,
    },
    global: {
      plugins: [pinia],
    },
  })
}

describe('editor sync status UI', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('shows pending remote sync in the header sync control', () => {
    const wrapper = mountHeader({
      remoteSyncState: 'pending',
    })

    expect(wrapper.find('.sync-control__label').text()).toBe('等待同步')
    expect(wrapper.find('.sync-control.is-pending').exists()).toBe(true)
  })

  it('labels local editor saves separately from cloud sync', () => {
    const wrapper = mountHeader({
      syncStatus: 'syncing',
      syncStatusText: '保存中...',
      remoteSyncState: 'idle',
    })

    expect(wrapper.find('.sync-control__label').text()).toBe('保存中')
    expect(wrapper.find('.sync-control.is-dirty').exists()).toBe(true)
  })

  it('gives conflicts priority in the unified header sync control', () => {
    const wrapper = mountHeader({
      remoteSyncState: 'pending',
      remoteConflictCount: 2,
      remoteConflictTooltip: '远程版本不同',
    })

    expect(wrapper.find('.sync-control__label').text()).toBe('2 冲突')
    expect(wrapper.find('.sync-control.is-conflict').exists()).toBe(true)
    expect(wrapper.find('.sync-control').attributes('title')).toBe('远程版本不同')
  })

  it('does not duplicate sync status in the bottom status bar', () => {
    const wrapper = mount(EditorStatusBar, {
      props: {
        currentFile,
        fileStats: '1 行，10 字',
      },
    })

    expect(wrapper.text()).toContain('notes/同步状态.md')
    expect(wrapper.text()).not.toContain('等待同步')
    expect(wrapper.find('.remote-sync-badge').exists()).toBe(false)
    expect(wrapper.find('.sync-status').exists()).toBe(false)
  })
})
