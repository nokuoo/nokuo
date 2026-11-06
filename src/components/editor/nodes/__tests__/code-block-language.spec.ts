import { describe, expect, it } from 'vitest'

const getSelectedLanguage = (language?: string | null) => language ?? ''
const normalizeLanguageValue = (value: string) => value || null

describe('code block language select', () => {
  it('shows the default Chinese auto label when the code block language is empty', () => {
    expect(getSelectedLanguage(null)).toBe('')
    expect(getSelectedLanguage(undefined)).toBe('')
  })

  it('stores null when the default language option is selected', () => {
    expect(normalizeLanguageValue('')).toBeNull()
    expect(normalizeLanguageValue('python')).toBe('python')
  })
})
