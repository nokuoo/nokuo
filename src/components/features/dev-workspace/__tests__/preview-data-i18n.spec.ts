import { beforeEach, describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import { createDevWorkspacePreviewState } from '../devWorkspacePreviewData'

describe('dev workspace preview data i18n', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  it('rebuilds preview seeds per locale', () => {
    setAppLocale('zh-CN')
    const zhState = createDevWorkspacePreviewState()
    expect(zhState.meta.projects[0].name).toBe('开发验收项目')
    expect(zhState.workspaceData.projects[0].notes).toContain('仅存在于浏览器内存中的开发验收数据')
    expect(zhState.workspaceData.projectItems['preview-project'][0].name).toBe('Nokuo 生产站')
    expect(zhState.workspaceData.projectItems['preview-project'][0].tags).toContain('验收数据')

    setAppLocale('en-US')
    const enState = createDevWorkspacePreviewState()
    expect(enState.meta.projects[0].name).toBe('Preview project')
    expect(enState.workspaceData.projects[0].notes).toContain('Development preview data stored only in browser memory')
    expect(enState.workspaceData.projectItems['preview-project'][0].name).toBe('Nokuo production site')
    expect(enState.workspaceData.projectItems['preview-project'][0].tags).toContain('Preview data')
  })
})
