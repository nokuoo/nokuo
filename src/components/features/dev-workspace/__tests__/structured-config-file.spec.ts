import { describe, expect, it } from 'vitest'
import { parseStructuredConfigText } from '@/components/features/import/adapters/structured-config-file'
import { buildUpdatePayload } from '@/components/features/import/executor'
import { buildImportReviewItems } from '@/components/features/import/review'
import { getExportFormats } from '../config-export-formatters'
import type { ConfigItem } from '@/stores/devWorkspace'

describe('structured config file import', () => {
  it('round-trips exported payment JSON with provider metadata and masks the import preview', () => {
    const original = {
      id: 'payment-1', name: '微信支付', type: 'platform', templateId: 'payment', categoryId: 'external-services',
      environment: 'production', status: 'active', tags: [],
      fields: { platformType: 'payment', provider: 'wechat-pay', metadata: { mchId: 'merchant-id', apiv3Key: 'audit-secret' } },
      workspaceId: 'project:one', projectId: 'one', createdAt: 1, updatedAt: 1,
    } satisfies ConfigItem
    const json = getExportFormats(original).find((format) => format.id === 'json')!.value
    const draft = parseStructuredConfigText('payment.json', json)[0]

    expect(draft.targetTemplateId).toBe('payment')
    expect(draft.draft?.fields).toMatchObject({
      platformType: 'payment', provider: 'wechat-pay', metadata: { mchId: 'merchant-id', apiv3Key: 'audit-secret' },
    })
    expect(buildImportReviewItems([draft], [])[0].previewFields.find((field) => field.key === 'metadata')?.sensitive).toBe(true)
  })

  it('preserves other provider metadata during a partial import update', () => {
    const existing = {
      id: 'payment-1', name: '微信支付', type: 'platform', templateId: 'payment', categoryId: 'external-services',
      environment: 'production', status: 'active', tags: [],
      fields: { platformType: 'payment', provider: 'wechat-pay', metadata: { mchId: 'old-id', apiv3Key: 'keep-secret' } },
      workspaceId: 'project:one', projectId: 'one', createdAt: 1, updatedAt: 1,
    } satisfies ConfigItem
    const draft = parseStructuredConfigText('payment.json', JSON.stringify({
      type: 'platform', templateId: 'payment', name: '微信支付', platformType: 'payment', provider: 'wechat-pay', metadata: { mchId: 'new-id' },
    }))[0].draft!

    expect(buildUpdatePayload(existing, draft, ['metadata']).fields?.metadata).toEqual({ mchId: 'new-id', apiv3Key: 'keep-secret' })
  })

  it('prefers canonical fields over stale top-level copies in imported app JSON', () => {
    const draft = parseStructuredConfigText('database.json', JSON.stringify({
      type: 'database', templateId: 'database', name: 'Database', host: 'old.example.com',
      fields: { dbType: 'mysql', host: 'saved.example.com', username: 'app' },
    }))[0]
    expect(draft.draft?.fields.host).toBe('saved.example.com')
  })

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
