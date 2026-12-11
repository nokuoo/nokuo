import { beforeEach, describe, expect, it } from 'vitest'
import { setAppLocale, t } from '@/i18n'
import { buildConfigDraftFromParsedPaste, parsePasteRecognition } from '../paste-recognition'

function expectParsed(text: string) {
  const result = parsePasteRecognition(text)
  expect(result).not.toBeNull()
  return result!
}

describe('paste-recognition', () => {
  beforeEach(() => {
    setAppLocale('zh-CN')
  })

  // ─── Structured extractors only (no loose guessing) ───

  it('returns null for unstructured loose credential lines', () => {
    const result = parsePasteRecognition('测试减碳\t1.71.128.64\tcarbon\tcarbon\tee4P6PpXKAbNAzZr')
    expect(result).toBeNull()
  })

  it('recognizes panel style chinese key value blocks', () => {
    const result = expectParsed(`请使用您的浏览器访问面板:\n外部地址: http://47.93.242.126:18359/e3bdf26346\n内部地址: http://172.17.44.220:18359/e3bdf26346\n面板用户: 4d11785657\n面板密码: 5092b751d8`)

    expect(result.suggestedType).toBe('panel')
    expect(result.fields.url).toBe('http://47.93.242.126:18359/e3bdf26346')
    expect(result.fields.consoleUrl).toBe('http://172.17.44.220:18359/e3bdf26346')
    expect(result.fields.username).toBe('4d11785657')
    expect(result.fields.password).toBe('5092b751d8')

    const draft = buildConfigDraftFromParsedPaste(result)
    expect(draft.type).toBe('panel')
    expect(draft.templateId).toBe('admin-panel')
    expect(draft.url).toBe('http://47.93.242.126:18359/e3bdf26346')
    expect(draft.username).toBe('4d11785657')
    expect(draft.password).toBe('5092b751d8')
    expect(String(draft.note || '')).toContain(t('devWorkspace.pasteRecognitionInternalUrl', { url: 'http://172.17.44.220:18359/e3bdf26346' }))
  })

  it('maps header rows into login fields and generates a usable name', () => {
    const result = expectParsed(`地址\t用户名\t密码\nhttp://192.168.1.81:8888/45760b45\tv2i2hp8z\t5a150d41`)

    expect(result.suggestedType).toBe('account')
    expect(result.fields.url).toBe('http://192.168.1.81:8888/45760b45')
    expect(result.fields.username).toBe('v2i2hp8z')
    expect(result.fields.password).toBe('5a150d41')

    const draft = buildConfigDraftFromParsedPaste(result)
    expect(draft.type).toBe('account')
    expect(draft.name).toContain(t('devWorkspace.pasteRecognitionFallbacks.account'))
    expect(draft.loginUrl).toBe('http://192.168.1.81:8888/45760b45')
    expect(draft.username).toBe('v2i2hp8z')
    expect(draft.password).toBe('5a150d41')
  })

  it('parses database connection strings and env style blocks', () => {
    const connection = expectParsed('mysql://root:secret123@127.0.0.1:3306/app_db')
    expect(connection.suggestedType).toBe('database')
    expect(connection.fields.dbType).toBe('mysql')
    expect(connection.fields.host).toBe('127.0.0.1')
    expect(connection.fields.database).toBe('app_db')
    expect(connection.fields.username).toBe('root')
    expect(connection.fields.password).toBe('secret123')

    const envBlock = expectParsed(`DB_HOST=10.0.0.3\nDB_PORT=3306\nDB_NAME=demo_app\nDB_USER=root\nDB_PASSWORD=secret123`)
    expect(envBlock.suggestedType).toBe('database')
    expect(envBlock.fields.host).toBe('10.0.0.3')
    expect(envBlock.fields.port).toBe(3306)
    expect(envBlock.fields.database).toBe('demo_app')
    expect(envBlock.fields.username).toBe('root')
    expect(envBlock.fields.password).toBe('secret123')
  })

  it('recognizes ssh config snippets as server style configuration', () => {
    const result = expectParsed(`Host prod-api\nHostName 1.2.3.4\nUser root\nPort 22`)

    expect(result.suggestedType).toBe('server')
    expect(result.fields.host).toBe('1.2.3.4')
    expect(result.fields.username).toBe('root')
    expect(result.fields.port).toBe(22)

    const draft = buildConfigDraftFromParsedPaste(result)
    expect(draft.type).toBe('server')
    expect(draft.templateId).toBe('server')
    expect(draft.name).toBe('prod-api')
    expect(draft.host).toBe('1.2.3.4')
    expect(draft.username).toBe('root')
  })

  // === Structured extractor test cases ===

  it('parses .env with quoted values and inline comments', () => {
    const result = expectParsed(`DB_HOST="10.0.0.5"\nDB_PORT=5432  # postgres port\nDB_NAME='myapp'\nDB_USER=admin\nDB_PASSWORD='p@ss!w0rd'`)
    expect(result.fields.host).toBe('10.0.0.5')
    expect(result.fields.port).toBe(5432)
    expect(result.fields.database).toBe('myapp')
    expect(result.fields.username).toBe('admin')
    expect(result.fields.password).toBe('p@ss!w0rd')
    expect(['database', 'server']).toContain(result.suggestedType)
  })

  it('parses JSON content with connection fields', () => {
    const result = expectParsed(JSON.stringify({ host: 'db.example.com', port: 5432, database: 'mydb', username: 'admin', password: 's3cr3t' }))
    expect(result.fields.host).toBe('db.example.com')
    expect(result.fields.port).toBe(5432)
    expect(result.fields.database).toBe('mydb')
    expect(result.fields.username).toBe('admin')
    expect(result.fields.password).toBe('s3cr3t')
  })

  it('returns null for unstructured bare tokens without keys', () => {
    const result = parsePasteRecognition('localhost\nroot\npassword123')
    expect(result).toBeNull()
  })

  it('recognizes redis connection string', () => {
    const result = expectParsed('redis://default:mysecretpassword@127.0.0.1:6379')
    expect(result.fields.host).toBe('127.0.0.1')
    expect(result.fields.port).toBe(6379)
    expect(result.fields.username).toBeTruthy()
  })

  it('recognizes more Chinese field aliases', () => {
    const result = expectParsed('数据库名=mydb\n端口号=3306\n主机地址=10.0.0.1\n用户=admin\n口令=admin123')
    expect(result.fields.database).toBe('mydb')
    expect(result.fields.port).toBe(3306)
    expect(result.fields.host).toBe('10.0.0.1')
    expect(result.fields.username).toBe('admin')
    expect(result.fields.password).toBe('admin123')
  })

  it('recognizes panel output with pipe separators', () => {
    const result = expectParsed('名称 | 测试面板\n地址 | http://1.2.3.4:8888/abc123\n用户名 | admin\n密码 | panel123')
    expect(result.fields.name).toBeTruthy()
    expect(result.fields.url).toBe('http://1.2.3.4:8888/abc123')
    expect(result.fields.username).toBe('admin')
    expect(result.fields.password).toBe('panel123')
  })

  it('handles API key configuration', () => {
    const result = expectParsed(`api_key=sk-xxxxxxxxxxxx\nendpoint=https://api.openai.com/v1\nprovider=OpenAI`)
    expect(['apikey', 'aiprovider']).toContain(result.suggestedType)
    expect(result.fields.apiKey || result.fields.key).toBeTruthy()
    expect(result.fields.endpoint).toBeTruthy()
    const draft = buildConfigDraftFromParsedPaste(result, 'aiprovider')
    expect(draft.templateId).toBe('ai-provider')
  })

  it('handles .env DB_ prefix style variables', () => {
    const result = expectParsed(`DB_HOST=192.168.1.100\nDB_PORT=3306\nDB_USER=app_user\nDB_PASSWORD=app_pass\nDB_NAME=app_db`)
    expect(result.fields.host).toBe('192.168.1.100')
    expect(result.fields.port).toBe(3306)
    expect(result.fields.username).toBe('app_user')
    expect(result.fields.password).toBe('app_pass')
    expect(result.fields.database).toBe('app_db')
  })

  it('recognizes numeric-only passwords', () => {
    const result = expectParsed('用户名: admin\n密码: 123456')
    expect(result.fields.username).toBe('admin')
    expect(result.fields.password).toBe('123456')
  })

  it('recognizes postgresql connection string', () => {
    const result = expectParsed('postgresql://appuser:secretpass@db-server:5432/production_db')
    expect(result.suggestedType).toBe('database')
    expect(result.fields.dbType).toBe('postgresql')
    expect(result.fields.host).toBe('db-server')
    expect(result.fields.database).toBe('production_db')
    expect(result.fields.username).toBe('appuser')
    expect(result.fields.password).toBe('secretpass')
  })


  it('recognizes WeChat Mini Program tab-separated header table', () => {
    const text = '小程序名称\tAppID\tAppSecret\n尚风X\twxb587df5c473c2ebe\td626124b1103d023f0099dfd2b3d02ab'
    const result = expectParsed(text)

    expect(result.fields.name).toBe('尚风X')
    expect(result.fields.key).toBe('wxb587df5c473c2ebe')
    expect(result.fields.secret).toBe('d626124b1103d023f0099dfd2b3d02ab')
    expect(['apikey', 'platform']).toContain(result.suggestedType)
    expect(result.confidence).toBeGreaterThanOrEqual(55)
  })

  it('parses database connection strings stored inside env values', () => {
    const result = expectParsed('DATABASE_URL=postgres://appuser:pass123@db.example.com:5432/app_db')

    expect(result.suggestedType).toBe('database')
    expect(result.fields.dbType).toBe('postgresql')
    expect(result.fields.host).toBe('db.example.com')
    expect(result.fields.port).toBe(5432)
    expect(result.fields.database).toBe('app_db')
    expect(result.fields.username).toBe('appuser')
    expect(result.fields.password).toBe('pass123')
  })

  it('does not strip hash characters inside password values', () => {
    const result = expectParsed('用户名=admin\nPASSWORD=p#ssw0rd')

    expect(result.fields.username).toBe('admin')
    expect(result.fields.password).toBe('p#ssw0rd')
  })

  it('recognizes host from structured KV but does not guess loose credential tokens', () => {
    const result = expectParsed('主机: 1.2.3.4\nroot\nPass1234')

    expect(result.fields.host).toBe('1.2.3.4')
    // Without the loose extractor, bare tokens are not guessed
    expect(result.fields.username).toBeFalsy()
    expect(result.fields.password).toBeFalsy()
    // Unrecognized lines should appear as leftover
    expect(result.leftoverLines).toContain('root')
    expect(result.leftoverLines).toContain('Pass1234')
  })

  it('recognizes URL from structured input but does not guess loose credential tokens', () => {
    const result = expectParsed('https://admin.example.com/login\nadmin\nPass1234')

    // URL is recognized via connection-string extractor
    expect(result.fields.url || result.fields.loginUrl).toBeTruthy()
    // Loose tokens admin and Pass1234 are NOT guessed
    expect(result.fields.username).toBeFalsy()
    expect(result.fields.password).toBeFalsy()
    expect(result.leftoverLines).toContain('admin')
    expect(result.leftoverLines).toContain('Pass1234')
  })

  it('keeps multi-line private keys intact', () => {
    const result = expectParsed(`Host prod\nHostName 10.0.0.9\nUser root\n-----BEGIN OPENSSH PRIVATE KEY-----\nabc123\n-----END OPENSSH PRIVATE KEY-----`)

    expect(result.suggestedType).toBe('server')
    expect(result.fields.privateKey).toContain('-----BEGIN OPENSSH PRIVATE KEY-----')
    expect(result.fields.privateKey).toContain('abc123')
    expect(result.fields.privateKey).toContain('-----END OPENSSH PRIVATE KEY-----')
  })

  it('maps the same recognition report into different target drafts via explicit type', () => {
    // Use structured KV input that the extractors can fully parse
    const result = expectParsed('地址: https://admin.example.com/login\n用户名: admin\n密码: Pass1234')
    const accountDraft = buildConfigDraftFromParsedPaste(result, 'account')
    const panelDraft = buildConfigDraftFromParsedPaste(result, 'panel')

    expect(accountDraft.loginUrl).toBe('https://admin.example.com/login')
    expect(accountDraft.username).toBe('admin')
    expect(panelDraft.url).toBe('https://admin.example.com/login')
    expect(panelDraft.password).toBe('Pass1234')
  })

  it('returns low-confidence warnings when required fields are missing', () => {
    const result = expectParsed('用户名: root')

    // With only a username and no structured type signal, the fallback type is used
    expect(result.confidence).toBeLessThan(65)
    expect(result.warnings.some((warning) => warning.type === 'missing-required')).toBe(true)
    expect(result.warnings.some((warning) => warning.type === 'low-confidence')).toBe(true)
  })

  it.each([
    {
      type: 'website',
      text: '项目官网\nhttps://example.com',
      expected: { url: 'https://example.com' },
    },
    {
      type: 'panel',
      text: '面板地址: https://panel.example.com:8888/login\n用户名: admin\n密码: Panel1234',
      expected: { url: 'https://panel.example.com:8888/login', username: 'admin', password: 'Panel1234' },
    },
    {
      type: 'account',
      text: '登录地址: https://app.example.com/login\n账号: demo\n密码: Demo1234',
      expected: { loginUrl: 'https://app.example.com/login', username: 'demo', password: 'Demo1234' },
    },
    {
      type: 'database',
      text: 'DATABASE_URL=mysql://root:DbPass123@127.0.0.1:3306/app_db',
      expected: { dbType: 'mysql', host: '127.0.0.1', port: 3306, database: 'app_db', username: 'root', password: 'DbPass123' },
    },
    {
      type: 'server',
      text: 'Host prod-api\nHostName 1.2.3.4\nUser root\nPort 22',
      expected: { host: '1.2.3.4', port: 22, username: 'root' },
    },
    {
      type: 'apikey',
      text: '服务商: Stripe\nAPI Key: pk_live_123456\nSecret: sk_live_abcdef\nEndpoint: https://api.stripe.com/v1',
      expected: { provider: 'Stripe', key: 'pk_live_123456', secret: 'sk_live_abcdef', endpoint: 'https://api.stripe.com/v1' },
    },
    {
      type: 'aiprovider',
      text: 'provider=OpenAI\napi_key=sk-test123456\nendpoint=https://api.openai.com/v1',
      expected: { provider: 'openai', apiKey: 'sk-test123456', endpoint: 'https://api.openai.com/v1' },
    },
    {
      type: 'platform',
      text: '小程序名称\tAppID\tAppSecret\n商城小程序\twx1234567890abcdef\tabcdef1234567890abcdef1234567890',
      expected: { provider: '商城小程序', credential: 'wx1234567890abcdef' },
    },
    {
      type: 'devaccess',
      text: 'NPM_TOKEN=npm_abcdef123456\nREGISTRY_URL=https://registry.npmjs.org',
      expected: { url: 'https://registry.npmjs.org', secret: 'npm_abcdef123456' },
    },
  ] as const)('covers add-config type $type with a common paste sample', ({ type, text, expected }) => {
    const result = expectParsed(text)
    expect(result.suggestedType).toBe(type)

    const draft = buildConfigDraftFromParsedPaste(result, type)
    expect(draft.type).toBe(type)
    expect(draft.name).toBeTruthy()
    expect(draft).toMatchObject(expected)
  })
})
