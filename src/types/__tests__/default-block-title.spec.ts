import { describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import { createDefaultCredentialBlock } from '../credentialBlock'
import { createDefaultLinkBlock } from '../linkBlock'

describe('default block titles', () => {
  it('rebuilds default titles per locale', () => {
    setAppLocale('zh-CN')
    expect(createDefaultCredentialBlock().meta.title).toBe('新密钥')
    expect(createDefaultLinkBlock().title).toBe('新链接')

    setAppLocale('en-US')
    expect(createDefaultCredentialBlock().meta.title).toBe('New Credential')
    expect(createDefaultLinkBlock().title).toBe('New Link')
  })
})
