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

  it('accepts versioned macOS updater pairs for both architectures and rejects stale or unversioned files', () => {
    expect(findMismatchedReleaseArtifacts([
      'nokuo-macos-15-48757353298/macos/Nokuo_1.0.13_aarch64.app.tar.gz',
      'nokuo-macos-15-48757353298/macos/Nokuo_1.0.13_aarch64.app.tar.gz.sig',
      'nokuo-macos-15-intel-48757353298/macos/Nokuo_1.0.13_x86_64.app.tar.gz',
      'nokuo-macos-15-intel-48757353298/macos/Nokuo_1.0.13_x86_64.app.tar.gz.sig',
      'macos/Nokuo.app.tar.gz',
      'macos/Nokuo_1.0.12_aarch64.app.tar.gz.sig',
    ], '1.0.13')).toEqual([
      'macos/Nokuo.app.tar.gz',
      'macos/Nokuo_1.0.12_aarch64.app.tar.gz.sig',
    ])
  })
})
