import { beforeEach, describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import {
  getOfficialTemplateOptions,
  getTemplateColumnHeader,
  getTemplateSheetDefinitionBySlug,
  getTemplateSheetDefinitionByTemplateId,
  getTemplateSheetDefinitions,
} from '../templates/schema'

describe('official template schema i18n', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  it('rebuilds sheet definitions when locale changes', () => {
    setAppLocale('zh-CN')
    const zhDatabase = getTemplateSheetDefinitionByTemplateId().database
    const zhAccount = getTemplateSheetDefinitionBySlug()['login-account']

    expect(zhDatabase.label).toBe('数据库')
    expect(zhAccount.label).toBe('登录账号')
    expect(getOfficialTemplateOptions().find((item) => item.value === 'database')?.label).toContain('数据库')

    setAppLocale('en-US')
    const enDatabase = getTemplateSheetDefinitionByTemplateId().database
    const enAccount = getTemplateSheetDefinitionBySlug()['login-account']

    expect(enDatabase.label).toBe('Database')
    expect(enAccount.label).toBe('Login account')
    expect(getOfficialTemplateOptions().find((item) => item.value === 'database')?.label).toContain('Database')
  })

  it('keeps column headers locale aware for exported sheets', () => {
    const sheet = getTemplateSheetDefinitions().find((item) => item.templateId === 'database')
    expect(sheet).toBeTruthy()
    const headersZh = sheet?.columns.map((column) => getTemplateColumnHeader(column, 'zh-CN'))
    const headersEn = sheet?.columns.map((column) => getTemplateColumnHeader(column, 'en-US'))

    expect(headersZh).toContain('名称')
    expect(headersEn).toContain('name')
  })
})
