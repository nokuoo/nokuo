import { describe, expect, it } from 'vitest'
import { isVaultDataPath } from '../sync'

describe('isVaultDataPath', () => {
  it('matches vault data files an external sync tool may change', () => {
    expect(isVaultDataPath('manifest.enc')).toBe(true)
    expect(isVaultDataPath('vault.json')).toBe(true)
    expect(isVaultDataPath('docs/d_doc-1.enc')).toBe(true)
    expect(isVaultDataPath('meta/index.enc')).toBe(true)
    expect(isVaultDataPath('meta/d_doc-1.enc')).toBe(true)
    expect(isVaultDataPath('assets/image.png')).toBe(true)
    expect(isVaultDataPath('dev-workspace/meta.json')).toBe(true)
    expect(isVaultDataPath('dev-workspace/workspace.enc')).toBe(true)
  })

  it('normalizes windows separators and leading slashes', () => {
    expect(isVaultDataPath('docs\\d_doc-1.enc')).toBe(true)
    expect(isVaultDataPath('/manifest.enc')).toBe(true)
  })

  it('ignores temp, hidden and non-data paths', () => {
    expect(isVaultDataPath('.restore-tmp/vault-1/manifest.enc')).toBe(false)
    expect(isVaultDataPath('.DS_Store')).toBe(false)
    expect(isVaultDataPath('docs/.d_doc-1.enc.tmp')).toBe(false)
    expect(isVaultDataPath('locks/vault.lock')).toBe(false)
    expect(isVaultDataPath('trash/d_doc-1.enc')).toBe(false)
    expect(isVaultDataPath('backups/manifest-v1-1.enc')).toBe(false)
    expect(isVaultDataPath('README.md')).toBe(false)
    expect(isVaultDataPath('')).toBe(false)
  })
})
