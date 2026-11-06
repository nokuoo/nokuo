import { describe, expect, it } from 'vitest'
import {
  findMismatchedReleaseArtifacts,
  hasReleaseArtifactVersion,
} from '../../../scripts/lib/release-artifact-version.mjs'

describe('release artifact version validation', () => {
  it('matches the exact release version in installer and signature names', () => {
    expect(hasReleaseArtifactVersion('windows/Nokuo_1.0.12_x64-setup.exe', '1.0.12')).toBe(true)
    expect(hasReleaseArtifactVersion('windows/Nokuo_1.0.12_x64-setup.exe.sig', 'v1.0.12')).toBe(true)
    expect(hasReleaseArtifactVersion('windows/Nokuo_1.0.120_x64-setup.exe', '1.0.12')).toBe(false)
  })

  it('finds stale release artifacts while ignoring checksum manifests', () => {
    expect(findMismatchedReleaseArtifacts([
      'windows/Nokuo_1.0.11_x64-setup.exe',
      'windows/Nokuo_1.0.11_x64-setup.exe.sig',
      'windows/Nokuo_1.0.12_x64-setup.exe',
      'SHA256SUMS.txt',
    ], '1.0.12')).toEqual([
      'windows/Nokuo_1.0.11_x64-setup.exe',
      'windows/Nokuo_1.0.11_x64-setup.exe.sig',
    ])
  })
})
