import { beforeEach, describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import {
  getExportFormatPrefix,
  getExportFormatTypeLabel,
  getExportFormatTypeLabels,
} from '../export-format-labels'

describe('export format labels', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  it('returns localized labels on each call', () => {
    setAppLocale('zh-CN')
    expect(getExportFormatTypeLabel('database')).toBe('数据库')
    expect(getExportFormatTypeLabels().database).toBe('数据库')

    setAppLocale('en-US')
    expect(getExportFormatTypeLabel('database')).toBe('Database')
    expect(getExportFormatTypeLabels().database).toBe('Database')
  })

  it('keeps export prefixes stable across locales', () => {
    setAppLocale('zh-CN')
    expect(getExportFormatPrefix('server')).toBe('SSH')

    setAppLocale('en-US')
    expect(getExportFormatPrefix('server')).toBe('SSH')
  })
})
