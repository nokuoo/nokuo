import { describe, expect, it } from 'vitest'
import { matchSshEntry } from '../sshConfigMatch'
import type { SshConfigEntry } from '@/platform/host/types'

const entries: SshConfigEntry[] = [
  {
    alias: 'prod',
    hostName: '192.168.31.23',
    user: 'root',
    port: 2222,
    identityFile: '/Users/j/.ssh/id_ed25519_1921683123',
  },
  {
    alias: 'korea',
    hostName: '192.168.81.37',
    user: 'ubuntu',
    identityFile: '/Users/j/.ssh/korea_server',
  },
  {
    alias: 'db',
    hostName: 'db.internal',
    user: 'deploy',
  },
]

describe('matchSshEntry', () => {
  it('matches by IdentityFile path', () => {
    const match = matchSshEntry(
      { path: '/Users/j/.ssh/korea_server', name: 'korea_server' },
      entries,
    )
    expect(match?.alias).toBe('korea')
    expect(match?.hostName).toBe('192.168.81.37')
  })

  it('matches by IP digits in the key filename', () => {
    const match = matchSshEntry(
      { path: '/Users/j/.ssh/id_ed25519_server_root_1921688137', name: 'id_ed25519_server_root_1921688137' },
      entries,
    )
    expect(match?.alias).toBe('korea')
  })

  it('prefers the IdentityFile match over the filename heuristic', () => {
    const ambiguous: SshConfigEntry[] = [
      { alias: 'by-ip', hostName: '192.168.31.23' },
      { alias: 'by-identity', hostName: 'other.internal', identityFile: '/Users/j/.ssh/id_ed25519_1921683123' },
    ]
    const match = matchSshEntry(
      { path: '/Users/j/.ssh/id_ed25519_1921683123', name: 'id_ed25519_1921683123' },
      ambiguous,
    )
    expect(match?.alias).toBe('by-identity')
  })

  it('does not guess from domain names', () => {
    expect(matchSshEntry({ path: '/Users/j/.ssh/unknown_key', name: 'unknown_key' }, entries)).toBeUndefined()
  })

  it('returns undefined when there is no ssh config', () => {
    expect(matchSshEntry({ path: '/Users/j/.ssh/id_rsa', name: 'id_rsa' }, [])).toBeUndefined()
  })
})
