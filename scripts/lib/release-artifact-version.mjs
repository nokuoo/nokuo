import path from 'node:path'

// Tauri 安装包及其签名文件的命名约定。SHA256SUMS.txt 等清单文件不属于这里的校验范围。
export const releaseFilePattern = /\.(appimage|dmg|deb|rpm|exe|msi|app\.tar\.gz)(\.sig)?$/i

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const hasReleaseArtifactVersion = (relativePath, version) => {
  const normalizedVersion = String(version || '').trim().replace(/^v/i, '')
  if (!normalizedVersion) return false

  // 允许版本号前后出现 _、-、. 等文件名分隔符，避免 1.0.12 错匹配到 1.0.120。
  const versionPattern = new RegExp(
    `(?:^|[^0-9A-Za-z])v?${escapeRegExp(normalizedVersion)}(?=$|[^0-9A-Za-z])`,
    'i',
  )
  return versionPattern.test(path.basename(relativePath))
}

export const findMismatchedReleaseArtifacts = (relativePaths, version) =>
  relativePaths.filter(
    (relativePath) => releaseFilePattern.test(relativePath) && !hasReleaseArtifactVersion(relativePath, version),
  )
