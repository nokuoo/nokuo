import { beforeEach, describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import { getConfigTypeLabel, getConfigTypeOptions, getProjectModuleLabels, getWorkspaceFilterOptions } from '../labels'

describe('dev workspace labels i18n', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  it('rebuilds config type labels per locale', () => {
    setAppLocale('zh-CN')
    expect(getConfigTypeLabel('database')).toBe('数据库')
    expect(getConfigTypeOptions().find((item) => item.value === 'aiprovider')?.label).toBe('AI 配置')

    setAppLocale('en-US')
    expect(getConfigTypeLabel('database')).toBe('Database')
    expect(getConfigTypeOptions().find((item) => item.value === 'aiprovider')?.label).toBe('AI settings')
  })

  it('rebuilds workspace filters and project module labels per locale', () => {
    setAppLocale('zh-CN')
    expect(getWorkspaceFilterOptions().map((item) => item.label)).toEqual(['全部', '最近使用', '已关联文档', '含密钥'])
    expect(getProjectModuleLabels().platform).toBe('第三方平台')

    setAppLocale('en-US')
    expect(getWorkspaceFilterOptions().map((item) => item.label)).toEqual(['All', 'Recent', 'Linked docs', 'Has secrets'])
    expect(getProjectModuleLabels().platform).toBe('Third-party platform')
  })
})
