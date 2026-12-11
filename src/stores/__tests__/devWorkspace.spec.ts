import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const hostMock = vi.hoisted(() => ({
  runtime: {
    hasNativeHost: true,
  },
  vault: {
    exists: vi.fn(),
    readText: vi.fn(),
    writeText: vi.fn(),
    mkdir: vi.fn(),
  },
}))

const vaultStoreMock = {
  state: {
    isUnlocked: true,
    masterKey: new Uint8Array([1, 2, 3, 4]),
  },
  writeVaultText: vi.fn(async () => {}),
}

vi.mock('@/platform/host', () => ({
  host: hostMock,
}))

vi.mock('../vault', () => ({
  useVaultStore: () => vaultStoreMock,
}))

vi.mock('@/utils/crypto', () => ({
  cryptoService: {
    deriveSubKey: vi.fn(async () => new Uint8Array([9, 8, 7, 6])),
    encrypt: vi.fn(async (plain: string) => ({
      ciphertext: Buffer.from(plain).toString('base64'),
      nonce: 'nonce',
    })),
    decrypt: vi.fn(async (encrypted: { ciphertext: string }) => Buffer.from(encrypted.ciphertext, 'base64').toString()),
  },
}))

describe('dev workspace store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vaultStoreMock.state.isUnlocked = true
    vaultStoreMock.state.masterKey = new Uint8Array([1, 2, 3, 4])
    hostMock.vault.exists.mockResolvedValue(false)
    hostMock.vault.readText.mockResolvedValue('')
    hostMock.vault.writeText.mockResolvedValue(undefined)
    hostMock.vault.mkdir.mockResolvedValue(undefined)
    localStorage.clear()
  })

  it('exports a formal dev workspace package shape', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()

    hostMock.vault.exists.mockResolvedValue(false)
    await store.init()

    const pkg = await store.exportPackage()
    expect(pkg.kind).toBe('dev-workspace-package')
  })

  it('migrates legacy workspace configs to schema v3 and persists the migrated file', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()

    hostMock.vault.readText.mockImplementation(async (relativePath: string) => {
      if (relativePath === 'dev-workspace/meta.json') {
        return JSON.stringify({ projects: [], recentProjectIds: [] })
      }

      if (relativePath === 'dev-workspace/workspace.enc') {
        const workspace = {
          projects: [],
          personalItems: [
            {
              id: 'legacy-db',
              type: 'database',
              templateId: 'database',
              categoryId: 'infrastructure',
              name: 'Legacy DB',
              host: 'db.internal',
              database: 'app',
              username: 'root',
              password: 'secret',
              environment: 'production',
              status: 'active',
              tags: [],
              createdAt: 1,
              updatedAt: 1,
            },
            {
              id: 'legacy-ssh',
              type: 'server',
              templateId: 'ssh-key',
              categoryId: 'credentials',
              name: 'Legacy SSH',
              host: '10.0.0.8',
              username: 'root',
              privateKey: '~/.ssh/id_rsa',
              environment: 'production',
              status: 'active',
              tags: [],
              createdAt: 1,
              updatedAt: 1,
            },
          ],
          projectItems: {},
          customTemplates: [],
        }
        return JSON.stringify({
          ciphertext: Buffer.from(JSON.stringify(workspace)).toString('base64'),
          nonce: 'nonce',
        })
      }

      return ''
    })

    await store.init()

    expect(store.workspaceData?.schemaVersion).toBe(3)
    expect(store.workspaceData?.personalItems[0]).toMatchObject({
      id: 'legacy-db',
      fields: {
        dbType: 'mysql',
        host: 'db.internal',
        port: 3306,
        database: 'app',
        username: 'root',
        password: 'secret',
      },
    })
    expect(store.workspaceData?.personalItems[0]).not.toHaveProperty('host')
    expect(store.workspaceData?.personalItems[1]).toMatchObject({
      type: 'server',
      templateId: 'server',
      categoryId: 'infrastructure',
      fields: {
        serverType: 'ssh',
        authType: 'key',
        port: 22,
        privateKey: '~/.ssh/id_rsa',
      },
    })

    const writeCall = (vaultStoreMock.writeVaultText.mock.calls as unknown as Array<[string, string]>)
      .find(([path]) => path === 'dev-workspace/workspace.enc')
    expect(writeCall).toBeTruthy()
    const encrypted = JSON.parse(writeCall![1])
    const persisted = JSON.parse(Buffer.from(encrypted.ciphertext, 'base64').toString())
    expect(persisted.schemaVersion).toBe(3)
    expect(persisted.personalItems[0].fields.host).toBe('db.internal')
    expect(persisted.personalItems[0].host).toBeUndefined()
  })

  it('opens the most recent project on init', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()

    hostMock.vault.readText.mockImplementation(async (relativePath: string) => {
      if (relativePath === 'dev-workspace/meta.json') {
        return JSON.stringify({
          projects: [
            { id: 'project-1', name: 'First Project', affiliation: '' },
            { id: 'project-2', name: 'Recent Project', affiliation: '' },
          ],
          recentProjectIds: ['project-2', 'project-1'],
        })
      }

      if (relativePath === 'dev-workspace/workspace.enc') {
        const workspace = {
          projects: [
            { id: 'project-1', name: 'First Project', affiliation: '' },
            { id: 'project-2', name: 'Recent Project', affiliation: '' },
          ],
          personalItems: [],
          projectItems: { 'project-1': [], 'project-2': [] },
          customTemplates: [],
        }
        return JSON.stringify({
          ciphertext: Buffer.from(JSON.stringify(workspace)).toString('base64'),
          nonce: 'nonce',
        })
      }

      return ''
    })
    vaultStoreMock.writeVaultText.mockResolvedValue(undefined)

    await store.init()

    expect(store.currentProjectId).toBe('project-2')
    expect(store.currentProjectModule).toBe('all')
  })

  it('falls back to the first project when no recent project exists', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()

    hostMock.vault.readText.mockImplementation(async (relativePath: string) => {
      if (relativePath === 'dev-workspace/meta.json') {
        return JSON.stringify({
          projects: [
            { id: 'project-1', name: 'First Project', affiliation: '' },
            { id: 'project-2', name: 'Second Project', affiliation: '' },
          ],
          recentProjectIds: [],
        })
      }

      if (relativePath === 'dev-workspace/workspace.enc') {
        const workspace = {
          projects: [
            { id: 'project-1', name: 'First Project', affiliation: '' },
            { id: 'project-2', name: 'Second Project', affiliation: '' },
          ],
          personalItems: [],
          projectItems: { 'project-1': [], 'project-2': [] },
          customTemplates: [],
        }
        return JSON.stringify({
          ciphertext: Buffer.from(JSON.stringify(workspace)).toString('base64'),
          nonce: 'nonce',
        })
      }

      return ''
    })
    vaultStoreMock.writeVaultText.mockResolvedValue(undefined)

    await store.init()

    expect(store.currentProjectId).toBe('project-1')
  })

  it('refreshes project space items when a config is edited', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()

    await store.addProject('project-1', 'Project 1')
    const item = await store.addProjectItem('project-1', {
      type: 'database',
      templateId: 'database',
      categoryId: 'infrastructure',
      name: 'Old config name',
      environment: 'production',
      status: 'active',
      tags: [],
      fields: { host: 'db.example.com' },
    })

    expect(item).toBeDefined()
    expect(store.projectSpace?.projects[0]?.items[0]?.name).toBe('Old config name')

    await store.updateProjectItem('project-1', item!.id, { name: 'Updated config name' })

    expect(store.projectSpace?.projects[0]?.items[0]?.name).toBe('Updated config name')
  })

  it('retries a partially failed creation without adding a duplicate', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.addProject('project-1', 'Project 1')
    const item = {
      type: 'database' as const, templateId: 'database', categoryId: 'infrastructure', name: 'Database',
      environment: 'production' as const, status: 'active' as const, tags: [], fields: { host: 'db.example.com' },
    }
    vaultStoreMock.writeVaultText.mockRejectedValueOnce(new Error('sync enqueue failed'))
    await expect(store.addProjectItem('project-1', item, { id: 'retry-id' })).rejects.toThrow('sync enqueue failed')
    await store.addProjectItem('project-1', { ...item, fields: { host: 'updated.example.com' } }, { id: 'retry-id' })

    expect(store.workspaceData?.projectItems['project-1']).toHaveLength(1)
    expect(store.workspaceData?.projectItems['project-1'][0].fields.host).toBe('updated.example.com')
  })

  it('persists custom templates and prevents deleting an in-use template', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()

    const template = await store.addCustomTemplate({
      categoryId: 'credentials', formType: 'apikey', name: '内部令牌', description: '内部服务访问令牌',
      keywords: ['token'], tags: ['内部'], icon: 'settings-2', order: 1000,
      fields: [{ key: 'name', label: '配置名称', type: 'text', required: true }],
    })
    expect(template?.id).toMatch(/^custom-/)
    expect(store.customTemplates).toHaveLength(1)

    await store.setWorkspaceScope('personal')
    await store.addItemToCurrentContext({
      type: 'apikey', templateId: template!.id, categoryId: 'credentials', name: '生产令牌',
      environment: 'production', status: 'active', tags: [], fields: {}, lifecycleEvents: [],
      provider: 'internal', key: 'token', secret: '', endpoint: '', note: '',
    } as any)

    await expect(store.deleteCustomTemplate(template!.id)).rejects.toThrow('该模板仍被配置使用')
  })

  it('protects the fields, category and type of custom templates in use', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    const template = await store.addCustomTemplate({
      categoryId: 'credentials', formType: 'apikey', name: 'Token', description: '',
      keywords: [], tags: [], icon: 'settings-2', order: 1000,
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true },
        { key: 'token', label: 'Token', type: 'textarea', secret: true },
      ],
    })
    await store.setWorkspaceScope('personal')
    await store.addItemToCurrentContext({
      type: 'apikey', templateId: template!.id, categoryId: 'credentials', name: 'Production',
      environment: 'production', status: 'active', tags: [], fields: { token: 'sample' },
    })
    await expect(store.updateCustomTemplate(template!.id, { fields: template!.fields.slice(0, 1) })).rejects.toThrow()
    await expect(store.updateCustomTemplate(template!.id, { fields: [template!.fields[0], { ...template!.fields[1], secret: false }] })).rejects.toThrow()
    await expect(store.updateCustomTemplate(template!.id, { categoryId: 'infrastructure' })).rejects.toThrow()
    await expect(store.updateCustomTemplate(template!.id, { formType: 'server' })).rejects.toThrow()
    await expect(store.updateCustomTemplate(template!.id, {
      fields: [...template!.fields, { key: 'note', label: 'Note', type: 'text' }],
    })).resolves.toBeTruthy()
    expect(store.workspaceData?.personalItems[0].fields.token).toBe('sample')
  })

  it('retries a personal import in its original workspace without creating duplicates', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.addProject('project-1', 'Project')
    await store.setWorkspaceScope('personal')
    const context = { ...store.getCurrentWorkspaceContext() }
    const item = {
      type: 'apikey' as const, templateId: 'access-credential', categoryId: 'credentials', name: 'Imported',
      environment: 'production' as const, status: 'active' as const, tags: [], fields: { key: 'sample' },
    }
    vaultStoreMock.writeVaultText.mockRejectedValueOnce(new Error('sync enqueue failed'))
    await expect(store.addItemsToWorkspace(context, [item], ['import-id'])).rejects.toThrow('sync enqueue failed')
    await store.setWorkspaceScope('project')
    await store.addItemsToWorkspace(context, [item], ['import-id'])
    await store.updateItemInWorkspace(context, 'import-id', { name: 'Updated' })
    expect(store.workspaceData?.personalItems).toHaveLength(1)
    expect(store.workspaceData?.personalItems[0]).toMatchObject({ id: 'import-id', name: 'Updated', projectId: null })
    expect(store.workspaceData?.projectItems['project-1']).toHaveLength(0)
  })

  it('records credential rotation and schedules the next reminder', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.setWorkspaceScope('personal')
    const item = await store.addItemToCurrentContext({
      type: 'apikey', templateId: 'access-credential', categoryId: 'credentials', name: '生产密钥',
      environment: 'production', status: 'rotation-due', tags: [], fields: {}, lifecycleEvents: [],
      rotationIntervalDays: 90, provider: 'internal', key: 'token', secret: '', endpoint: '', note: '',
    } as any)

    const rotated = await store.markItemRotated(item!.id)
    expect(rotated?.status).toBe('active')
    expect(rotated?.nextRotationAt).toBeGreaterThan(rotated!.lastRotatedAt!)
    expect(rotated?.lifecycleEvents?.at(-1)?.type).toBe('rotated')
  })

  it('binds new items to the active personal or project workspace', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()

    await store.setWorkspaceScope('personal')
    const personalItem = await store.addItemToCurrentContext({
      type: 'apikey', templateId: 'access-credential', categoryId: 'credentials', name: '个人密钥',
      environment: 'production', status: 'active', tags: [], fields: { key: 'personal' }, lifecycleEvents: [],
    })
    expect(personalItem).toMatchObject({ workspaceId: 'personal', projectId: null })

    await store.addProject('project-1', 'Project One')
    await store.setCurrentProject('project-1')
    const projectItem = await store.addItemToCurrentContext({
      type: 'server', templateId: 'server', categoryId: 'infrastructure', name: '项目服务器',
      environment: 'production', status: 'active', tags: [], fields: { host: '10.0.0.1' }, lifecycleEvents: [],
    })
    expect(projectItem).toMatchObject({ workspaceId: 'project:project-1', projectId: 'project-1' })
  })

  it('filters by the template category while retaining legacy type filters', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.setWorkspaceScope('personal')
    await store.addItemToCurrentContext({
      type: 'platform', templateId: 'object-storage', categoryId: 'infrastructure', name: 'Bucket',
      environment: 'production', status: 'active', tags: [], fields: {},
    })
    await store.addItemToCurrentContext({
      type: 'platform', templateId: 'payment', categoryId: 'external-services', name: 'Payment',
      environment: 'production', status: 'active', tags: [], fields: {},
    })

    store.setCurrentProjectModule('infrastructure')
    expect(store.currentItems.map((item) => item.name)).toEqual(['Bucket'])
    store.setCurrentProjectModule('platform')
    expect(store.currentItems).toHaveLength(2)
  })

  it('keeps config usage local so opening details does not queue workspace sync', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.setWorkspaceScope('personal')
    const item = await store.addItemToCurrentContext({
      type: 'apikey', templateId: 'access-credential', categoryId: 'credentials', name: '生产密钥',
      environment: 'production', status: 'active', tags: [], fields: { key: 'token' }, lifecycleEvents: [],
    })

    vaultStoreMock.writeVaultText.mockClear()
    const touched = await store.touchItem(item!.id)

    expect(touched?.id).toBe(item!.id)
    expect(store.getItemLastUsedAt(item!.id)).toBeGreaterThan(0)
    expect(store.workspaceData?.personalItems[0].lastAccessedAt).toBeUndefined()
    expect(vaultStoreMock.writeVaultText).not.toHaveBeenCalled()
    expect(localStorage.getItem('nokuo-dev-workspace-local-usage:default')).toContain(item!.id)
  })

  it('keeps project affiliation independent from project type', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.addProject('project-1', 'Client Project', {
      affiliation: 'Acme',
      projectType: 'personal',
    })

    await store.updateProject('project-1', { affiliation: '', projectType: 'client' })

    expect(store.projects).toHaveLength(1)
    expect(store.projects[0]).toMatchObject({ id: 'project-1', affiliation: '', projectType: 'client' })
  })

  it('stores notes on config items and projects', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.addProject('project-1', 'Project One')
    await store.setCurrentProject('project-1')
    const item = await store.addItemToCurrentContext({
      type: 'database', templateId: 'database', categoryId: 'infrastructure', name: 'Database',
      environment: 'production', status: 'active', tags: [], fields: { host: 'db.internal' }, lifecycleEvents: [],
    })

    const notes = JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Runbook' }] }] })
    await store.updateConfigNotes(item!.id, notes)
    await store.updateProjectNotes('project-1', notes)

    expect(store.getItemById(item!.id)?.notes).toBe(notes)
    expect(store.workspaceData?.projects.find((project) => project.id === 'project-1')?.notes).toBe(notes)
  })

  it('moves a config item to another project and rewrites its workspace context', async () => {
    const { useDevWorkspaceStore } = await import('../devWorkspace')
    const store = useDevWorkspaceStore()
    await store.init()
    await store.addProject('project-1', 'Project One')
    await store.addProject('project-2', 'Project Two')
    await store.setCurrentProject('project-1')
    const item = await store.addItemToCurrentContext({
      type: 'database', templateId: 'database', categoryId: 'infrastructure', name: 'Database',
      environment: 'production', status: 'active', tags: [], fields: { host: 'db.internal' }, lifecycleEvents: [],
    })

    const moved = await store.moveItemToProject(item!.id, 'project-2')

    expect(moved).toMatchObject({ id: item!.id, workspaceId: 'project:project-2', projectId: 'project-2' })
    expect(store.workspaceData?.projectItems['project-1']).toHaveLength(0)
    expect(store.workspaceData?.projectItems['project-2']).toHaveLength(1)
  })
})
