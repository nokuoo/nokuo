import { describe, expect, it } from 'vitest'
import { parseStructuredConfigText } from '@/components/features/import/adapters/structured-config-file'
import { buildUpdatePayload } from '@/components/features/import/executor'
import type { ConfigItem } from '@/stores/devWorkspace'

describe('structured config file import', () => {
  it('parses JSON arrays into reviewable import drafts', () => {
    const drafts = parseStructuredConfigText('databases.json', JSON.stringify([
      { name: 'Primary DB', host: 'db.example.com', port: 5432, database: 'app', username: 'admin', password: 'secret' },
      { name: 'Replica DB', host: 'replica.example.com', port: 5432, database: 'app', username: 'reader', password: 'secret' },
    ]))

    expect(drafts).toHaveLength(2)
    expect(drafts[0]).toMatchObject({ sourceKind: 'structured-config-file', targetType: 'database' })
    expect(drafts[0].draft?.fields).toMatchObject({ host: 'db.example.com', database: 'app' })
  })

  it('parses env and SSH config files through the recognition pipeline', () => {
    const envDrafts = parseStructuredConfigText('.env', 'DB_HOST=db.example.com\nDB_PORT=3306\nDB_NAME=app\nDB_USER=admin\nDB_PASSWORD=secret')
    const sshDrafts = parseStructuredConfigText('ssh_config', 'Host production\n  HostName 10.0.0.8\n  User root\n  Port 22')

    expect(envDrafts[0].targetType).toBe('database')
    expect(sshDrafts[0].targetType).toBe('server')
  })

  it('merges fields-only imports into the existing canonical field dictionary', () => {
    const existing = {
      id: 'db-1', name: 'Primary DB', type: 'database', templateId: 'database', categoryId: 'infrastructure',
      environment: 'production', status: 'active', tags: [], fields: { host: 'old.example.com', database: 'app', note: 'keep' },
      workspaceId: 'project:one', projectId: 'one', createdAt: 1, updatedAt: 1,
    } satisfies ConfigItem
    const draft = parseStructuredConfigText('database.json', JSON.stringify({
      name: 'Primary DB', host: 'new.example.com', database: 'app', username: 'admin', password: 'new-secret',
    }))[0].draft!

    const update = buildUpdatePayload(existing, draft, ['host', 'username', 'password'])

    expect(update.fields).toMatchObject({ host: 'new.example.com', username: 'admin', password: 'new-secret', note: 'keep' })
    expect((update as Record<string, unknown>).host).toBeUndefined()
  })
})
