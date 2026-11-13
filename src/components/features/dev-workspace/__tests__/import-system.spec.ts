import { describe, expect, it, vi } from 'vitest'
import type { ConfigItem } from '@/stores/devWorkspace'
import {
  buildImportReviewItems,
  buildOfficialTemplateCsv,
  buildOfficialTemplateXlsxBase64,
  canSubmitImportReview,
  detectPasswordCsvProvider,
  parseOfficialTemplateCsv,
  parseOfficialTemplateFile,
  parsePasswordCsvText,
  executeImportReviewItems,
  summarizeDevWorkspacePackage,
} from '@/components/features/import'

function createFile(bytes: Uint8Array, name: string, type: string) {
  return new File([bytes], name, { type })
}

describe('dev workspace import system', () => {
  it('imports supplied database type and port when optional columns are absent', () => {
    const drafts = parseOfficialTemplateCsv(
      'dev-workspace-database-template.csv',
      'name,dbType,host,port,database,username\n生产数据库,postgresql,db.example.com,5432,app,app_user',
      'database',
    )

    expect(drafts[0].draft?.fields).toMatchObject({ dbType: 'postgresql', host: 'db.example.com', port: '5432' })
    expect(drafts[0].draft?.tags).toEqual([])
    expect(drafts[0].providedFields).not.toContain('tags')
  })

  it('imports payment and mini-program provider fields without defaulting to another platform', () => {
    const payment = parseOfficialTemplateCsv(
      'payment.csv',
      'name,provider,metadata.mchId,metadata.appId,metadata.apiv3Key\n微信支付,wechat-pay,merchant-id,wx-app,audit-secret',
      'payment',
    )[0]
    expect(payment.draft?.fields).toMatchObject({
      platformType: 'payment', provider: 'wechat-pay',
      metadata: { mchId: 'merchant-id', appId: 'wx-app', apiv3Key: 'audit-secret' },
    })
    expect(buildImportReviewItems([payment], [])[0].previewFields.find((field) => field.key === 'metadata')?.sensitive).toBe(true)

    const mini = parseOfficialTemplateCsv(
      'mini.csv',
      'name,provider,metadata.appId,metadata.appSecret\n小程序,wechat-miniprogram,wx-app,audit-secret',
      'social-platform',
    )[0]
    expect(mini.draft?.fields).toMatchObject({
      platformType: 'social', provider: 'wechat-miniprogram', metadata: { appId: 'wx-app', appSecret: 'audit-secret' },
    })
  })

  it('parses official single-type CSV template rows', () => {
    const drafts = parseOfficialTemplateCsv(
      'dev-workspace-login-account-template.csv',
      'name,environment,status,tags,expiresAt,note,username,password,loginUrl\n后台管理员,production,active,admin|prod,,生产后台账号,root,ChangeMe123!,https://admin.example.com/login',
      'login-account',
    )

    expect(drafts).toHaveLength(1)
    expect(drafts[0].draft).toMatchObject({
      type: 'account',
      templateId: 'login-account',
      name: '后台管理员',
      loginUrl: 'https://admin.example.com/login',
      username: 'root',
      password: 'ChangeMe123!',
    })
  })

  it('exports and parses Chinese official templates', async () => {
    const csv = buildOfficialTemplateCsv('login-account', 'zh-CN')
    expect(csv.split('\n')[0]).toContain('名称')
    expect(csv.split('\n')[0]).toContain('密码')

    const csvDrafts = parseOfficialTemplateCsv(
      'dev-workspace-login-account-template.zh-CN.csv',
      csv,
      'login-account',
    )
    expect(csvDrafts[0].draft).toMatchObject({
      type: 'account',
      templateId: 'login-account',
      username: 'root',
      password: 'ChangeMe123!',
    })

    const base64 = await buildOfficialTemplateXlsxBase64('zh-CN')
    const bytes = Uint8Array.from(Buffer.from(base64, 'base64'))
    const file = createFile(bytes, 'dev-workspace-template.zh-CN.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    const xlsxDrafts = await parseOfficialTemplateFile(file)

    expect(xlsxDrafts.length).toBeGreaterThanOrEqual(8)
    expect(xlsxDrafts.map((item) => item.source.sheetName)).toContain('服务器')
    expect(xlsxDrafts.map((item) => item.draft?.type)).toContain('server')
  })

  it('parses official XLSX template workbook by sheets', async () => {
    const base64 = await buildOfficialTemplateXlsxBase64()
    const bytes = Uint8Array.from(Buffer.from(base64, 'base64'))
    const file = createFile(bytes, 'dev-workspace-template.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    const drafts = await parseOfficialTemplateFile(file)

    expect(drafts.length).toBeGreaterThanOrEqual(8)
    expect(drafts.map((item) => item.draft?.type)).toContain('website')
    expect(drafts.map((item) => item.draft?.type)).toContain('database')
    expect(drafts.map((item) => item.source.sheetName)).toContain('server')
  })

  it('continues to recognize the old Chinese mini-program worksheet name', async () => {
    const XLSX = await import('xlsx')
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([
      { name: '旧小程序', provider: 'wechat-miniprogram', 'metadata.appId': 'wx-old' },
    ]), '社交 小程序')
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as Uint8Array
    const drafts = await parseOfficialTemplateFile(createFile(bytes, 'old-template.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))
    expect(drafts).toHaveLength(1)
    expect(drafts[0].draft).toMatchObject({ templateId: 'social-platform', name: '旧小程序' })
    expect(drafts[0].draft?.fields).toMatchObject({ platformType: 'social', metadata: { appId: 'wx-old' } })
  })

  it('maps password CSV rows and skips unsupported bitwarden rows', () => {
    const rows = parsePasswordCsvText(
      'bitwarden.csv',
      [
        'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp',
        'Prod,0,login,后台管理,运维账号,,0,https://admin.example.com/login,root,Pass1234,otpauth://totp/demo',
        'Secure,0,secureNote,上线说明,备注,,0,,,,',
      ].join('\n'),
      'bitwarden',
    )

    expect(rows).toHaveLength(2)
    expect(rows[0].draft).toMatchObject({
      type: 'account',
      name: '后台管理',
      loginUrl: 'https://admin.example.com/login',
      username: 'root',
      password: 'Pass1234',
    })
    expect(rows[1].draft).toBeNull()
    expect(rows[1].unsupportedReason).toContain('Bitwarden secureNote')
  })

  it('maps 1Password CSV rows into account drafts', () => {
    const rows = parsePasswordCsvText(
      '1password.csv',
      [
        'Title,Website,Username,Password,One-time password,Notes,Tags',
        '后台管理,https://admin.example.com/login,root,Pass1234,otpauth://totp/demo,运维账号,prod;admin',
      ].join('\n'),
      '1password',
    )

    expect(rows).toHaveLength(1)
    expect(rows[0].draft).toMatchObject({
      type: 'account',
      name: '后台管理',
      loginUrl: 'https://admin.example.com/login',
      username: 'root',
      password: 'Pass1234',
      note: '运维账号\nprod;admin',
    })
  })

  it('detects Chrome, Bitwarden and 1Password password CSV headers', () => {
    expect(detectPasswordCsvProvider('name,url,username,password\nAdmin,https://app.example.com,root,pass')).toBe('chrome')
    expect(detectPasswordCsvProvider('folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\nProd,0,login,Admin,,,0,https://app.example.com,root,pass,')).toBe('bitwarden')
    expect(detectPasswordCsvProvider('Title,Website,Username,Password,Notes\nAdmin,https://app.example.com,root,pass,')).toBe('1password')
  })

  it('builds review items and forces strong duplicates to be resolved', async () => {
    const existing = [
      {
        id: 'existing-1',
        type: 'account',
        name: '后台管理员',
        templateId: 'account',
        categoryId: 'credentials',
        environment: 'production',
        status: 'active',
        tags: [],
        fields: { accountType: 'admin', loginUrl: 'https://admin.example.com/login', username: 'root', password: 'old-pass', mfaNote: '', systemName: '管理后台', note: '' },
        workspaceId: 'project:project-1',
        projectId: 'project-1',
        createdAt: 1,
        updatedAt: 1,
      },
    ] as ConfigItem[]

    const drafts = parsePasswordCsvText(
      'chrome.csv',
      'name,url,username,password,notes\n后台管理员,https://admin.example.com/login,root,NewPass1234,',
      'chrome',
    )
    const reviewItems = buildImportReviewItems(drafts, existing)

    expect(reviewItems[0].duplicate?.kind).toBe('strong')
    expect(reviewItems[0].resolution).toBeNull()
    expect(canSubmitImportReview(reviewItems)).toBe(false)
    expect(reviewItems[0].previewFields.find((field) => field.key === 'password')).toMatchObject({
      sensitive: true,
      oldValue: 'old-pass',
      newValue: 'NewPass1234',
      changed: true,
    })

    reviewItems[0].resolution = 'update'
    reviewItems[0].targetItemId = 'existing-1'

    const addProjectItems = vi.fn(async () => [])
    const updateProjectItem = vi.fn(async () => {})
    const summary = await executeImportReviewItems('project-1', reviewItems, {
      addProjectItems,
      updateProjectItem,
    })

    expect(addProjectItems).not.toHaveBeenCalled()
    expect(updateProjectItem).toHaveBeenCalledWith(
      'project-1',
      'existing-1',
      expect.objectContaining({
        fields: expect.objectContaining({
          loginUrl: 'https://admin.example.com/login',
          username: 'root',
          password: 'NewPass1234',
        }),
      }),
    )
    expect(summary).toEqual({ created: 0, updated: 1, skipped: 0 })
  })

  it('checks duplicates against all target project items instead of a visible module subset', () => {
    const fullProjectItems = [
      {
        id: 'server-1',
        type: 'server',
        name: '生产 SSH',
        templateId: 'server', categoryId: 'infrastructure', environment: 'production', status: 'active', tags: [],
        fields: { serverType: 'ssh', host: '10.0.0.8', port: 22, username: 'root', authType: 'password', password: 'old-pass', privateKey: '' },
        workspaceId: 'project:project-1', projectId: 'project-1',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'account-1',
        type: 'account',
        name: '后台管理员',
        templateId: 'account', categoryId: 'credentials', environment: 'production', status: 'active', tags: [],
        fields: { accountType: 'admin', loginUrl: 'https://admin.example.com/login', username: 'root', password: 'old-pass', mfaNote: '', systemName: '管理后台', note: '' },
        workspaceId: 'project:project-1', projectId: 'project-1',
        createdAt: 1,
        updatedAt: 1,
      },
    ] as ConfigItem[]
    const drafts = parsePasswordCsvText(
      'chrome.csv',
      'name,url,username,password\n后台管理员,https://admin.example.com/login,root,NewPass1234',
      'chrome',
    )

    const reviewItems = buildImportReviewItems(drafts, fullProjectItems)

    expect(reviewItems[0].duplicate?.itemId).toBe('account-1')
    expect(reviewItems[0].resolution).toBeNull()
  })

  it('summarizes workspace packages before destructive replace imports', () => {
    expect(summarizeDevWorkspacePackage({
      workspaceData: {
        projects: [
          { id: 'project-1', name: 'A', affiliation: '' },
          { id: 'project-2', name: 'B', affiliation: 'Acme' },
        ],
        personalItems: [{ id: 'item-1' }],
        projectItems: { 'project-1': [{ id: 'item-2' }] },
      },
    })).toEqual({
      projectCount: 2,
      itemCount: 2,
    })
  })
})
