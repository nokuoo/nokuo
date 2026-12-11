import type { FoundCredentialFile, SshConfigEntry } from '@/platform/host/types'

function normalizePath(value: string) {
  return value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, '')
}

/**
 * 把扫描到的私钥文件关联到 `~/.ssh/config` 里的主机块。
 *
 * 匹配顺序：
 * 1. `IdentityFile` 指向的就是这个私钥（最可靠）。
 * 2. 文件名里包含主机 IP 的纯数字形式，例如 `192.168.31.23` → `1921683123`
 *    对应 `id_ed25519_1921683123`。只对 IPv4 字面量启用，避免域名误匹配。
 */
export function matchSshEntry(
  file: Pick<FoundCredentialFile, 'path' | 'name'>,
  entries: SshConfigEntry[],
): SshConfigEntry | undefined {
  if (entries.length === 0) return undefined

  const path = normalizePath(file.path)
  const name = file.name.toLowerCase()

  const byIdentity = entries.find(
    (entry) => entry.identityFile && normalizePath(entry.identityFile) === path,
  )
  if (byIdentity) return byIdentity

  return entries.find((entry) => {
    if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(entry.hostName)) return false
    const digits = digitsOnly(entry.hostName)
    return digits.length >= 8 && name.includes(digits)
  })
}
