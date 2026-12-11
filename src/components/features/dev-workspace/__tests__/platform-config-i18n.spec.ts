import { beforeEach, describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import {
  getPlatformTypeOptions,
  getProviderDisplayLabel,
  getProviderOption,
  getSensitiveMetadataKeys,
} from '../platformConfig'

describe('platform config i18n', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  it('rebuilds platform type options per locale', () => {
    setAppLocale('zh-CN')
    expect(getPlatformTypeOptions().find((item) => item.value === 'cloud')?.label).toBe('云厂商 / 存储')
    expect(getPlatformTypeOptions().find((item) => item.value === 'social')?.label).toBe('社交媒体 / 小程序')

    setAppLocale('en-US')
    expect(getPlatformTypeOptions().find((item) => item.value === 'cloud')?.label).toBe('Cloud providers / storage')
    expect(getPlatformTypeOptions().find((item) => item.value === 'social')?.label).toBe('Social media / mini programs')
  })

  it('returns localized provider labels and keeps sensitive keys stable', () => {
    setAppLocale('zh-CN')
    expect(getProviderDisplayLabel('social', 'wechat-official')).toBe('微信公众号')
    expect(getProviderOption('social', 'wechat-official')?.fields[2].label).toBe('Token（消息校验）')
    expect(getSensitiveMetadataKeys('social', 'wechat-official')).toEqual(['appSecret', 'token', 'encodingAesKey'])

    setAppLocale('en-US')
    expect(getProviderDisplayLabel('social', 'wechat-official')).toBe('WeChat Official Account')
    expect(getProviderOption('social', 'wechat-official')?.fields[2].label).toBe('Token (message verification)')
    expect(getSensitiveMetadataKeys('social', 'wechat-official')).toEqual(['appSecret', 'token', 'encodingAesKey'])
  })
})
