import { describe, expect, it } from 'vitest'
import type { ConfigItem, Project } from '@/stores/devWorkspace'
import type { ConfigTemplateDefinition } from '@/components/features/dev-workspace/templates'
import { prepareConfigCopy, prepareProjectCopy, summarizeConfigFields } from '../team-sharing-service'

const makeItem = (overrides: Partial<ConfigItem> = {}): ConfigItem => ({
  id: 'item-1',
  name: '生产 MySQL',
  type: 'database',
  templateId: 'database',
  categoryId: 'infrastructure',
  environment: 'production',
  status: 'active',
  tags: ['prod'],
  fields: { host: 'db.internal', password: 's3cret' },
  workspaceId: 'project:project-1',
  projectId: 'project-1',
  createdAt: 1000,
  updatedAt: 2000,
  lastAccessedAt: 3000,
  lifecycleEvents: [{ id: 'evt-1', type: 'created', timestamp: 1000 }],
  ...overrides,
} as ConfigItem)

const makeProject = (): Project => ({
  id: 'project-1',
  name: '后台管理系统',
  affiliation: 'internal',
  projectType: 'internal',
  tags: [],
  archived: false,
  createdAt: 1000,
  updatedAt: 2000,
})

const makeCustomTemplate = (overrides: Partial<ConfigTemplateDefinition> = {}): ConfigTemplateDefinition => ({
  id: 'custom-template-1',
  name: '自定义数据库',
  categoryId: 'infrastructure',
  formType: 'database',
  source: 'custom',
  fields: [
    { key: 'host', label: '主机', type: 'text', required: true },
    { key: 'password', label: '密码', type: 'password', secret: true },
  ],
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
} as ConfigTemplateDefinition)

describe('prepareConfigCopy', () => {
  it('creates a new UUID, keeps fields and drops local usage/history', () => {
    const prepared = prepareConfigCopy(makeItem(), 'team-project-1')
    expect(prepared).toHaveLength(1)
    const payload = prepared[0].payload as { item: ConfigItem }
    expect(payload.item.id).not.toBe('item-1')
    expect(payload.item.projectId).toBe('team-project-1')
    expect(payload.item.fields).toMatchObject({ host: 'db.internal', password: 's3cret' })
    expect(payload.item.lastAccessedAt).toBeUndefined()
    expect(payload.item.lifecycleEvents).toHaveLength(1)
    expect(payload.item.lifecycleEvents?.[0].type).toBe('created')
  })

  it('carries the custom template dependency with a remapped id', () => {
    const template = makeCustomTemplate()
    const prepared = prepareConfigCopy(makeItem({ templateId: 'custom-template-1' }), null, [template])
    expect(prepared.map((record) => record.kind)).toEqual(['template', 'config'])
    const templateRecord = prepared[0]
    const configRecord = prepared[1]
    expect((configRecord.payload as { item: ConfigItem }).item.templateId).toBe(templateRecord.recordId)
    expect((templateRecord.payload as { template: ConfigTemplateDefinition }).template.id).toBe(templateRecord.recordId)
  })
})

describe('prepareProjectCopy', () => {
  it('remaps project, item and custom template ids and reuses identical team templates', () => {
    const template = makeCustomTemplate()
    const items = [
      makeItem({ templateId: 'custom-template-1' }),
      makeItem({ id: 'item-2', name: '测试 MySQL', templateId: 'custom-template-1' }),
    ]
    const existingTeamTemplate = { ...makeCustomTemplate(), id: 'custom-team-template' }
    const prepared = prepareProjectCopy(makeProject(), items, [template], {
      existingTargetTemplates: [existingTeamTemplate],
    })

    expect(prepared.newProjectId).not.toBe('project-1')
    expect(prepared.templateIdMap).toEqual({})
    expect(prepared.counts).toMatchObject({ total: 2, templates: 0 })

    const configRecords = prepared.records.filter((record) => record.kind === 'config')
    expect(configRecords).toHaveLength(2)
    for (const record of configRecords) {
      const payload = record.payload as { item: ConfigItem }
      expect(payload.item.projectId).toBe(prepared.newProjectId)
      expect(payload.item.templateId).toBe('custom-team-template')
      expect(record.projectId).toBe(prepared.newProjectId)
    }
    const projectRecord = prepared.records.find((record) => record.kind === 'project')
    expect((projectRecord?.payload as { project: Project }).project.id).toBe(prepared.newProjectId)
  })

  it('creates a new template record with a valid UUID when the team has no identical template', () => {
    const template = makeCustomTemplate()
    const item = makeItem({ templateId: 'custom-template-1' })
    const prepared = prepareProjectCopy(makeProject(), [item], [template])
    expect(prepared.counts.templates).toBe(1)
    const templateRecord = prepared.records.find((record) => record.kind === 'template')
    const payload = templateRecord?.payload as { template: ConfigTemplateDefinition }
    expect(payload.template.id).toMatch(/^[0-9a-f-]{36}$/i)
    expect(payload.template.id).not.toBe('custom-template-1')
    expect(payload.template.id).toBe(prepared.templateIdMap['custom-template-1'])
    const configRecord = prepared.records.find((record) => record.kind === 'config')
    expect((configRecord?.payload as { item: ConfigItem }).item.templateId).toBe(payload.template.id)

    const summary = summarizeConfigFields(item, [template])
    expect(summary).toEqual([
      { key: 'host', label: '主机', secret: false },
      { key: 'password', label: '密码', secret: true },
    ])
  })
})
