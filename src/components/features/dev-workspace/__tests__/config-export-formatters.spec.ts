import { describe, expect, it } from 'vitest'
import {
  buildProjectEnvAggregate,
  getExportFormats,
  hasAvailableFormats,
  registerExportFormatProvider,
  resetExportFormatProviders,
} from '../config-export-formatters'
import type { ConfigItem } from '@/stores/devWorkspace'
import { setCustomConfigTemplates } from '../templates'

// ─── Factory helpers ────────────────────────────────────────────────────────

const baseItem = {
  id: 'test-id',
  templateId: 'test-template',
  categoryId: 'credentials',
  environment: 'production' as const,
  status: 'active' as const,
  tags: [],
  fields: {} as Record<string, any>,
  workspaceId: 'project:test-project',
  projectId: 'test-project',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  name: 'Test Config',
}

function makeDatabase(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'database',
    ...restOverrides,
    fields: {
      dbType: 'mysql',
      host: 'db.example.com',
      port: 3306,
      database: 'myapp',
      username: 'admin',
      password: 'secret123',
      ...fieldOverrides,
    },
  }
}

function makeServer(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'server',
    ...restOverrides,
    fields: {
      serverType: 'ssh',
      host: '192.168.1.100',
      port: 22,
      username: 'deploy',
      authType: 'password',
      password: 'sshpass',
      privateKey: '',
      ...fieldOverrides,
    },
  }
}

function makeApiKey(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'apikey',
    ...restOverrides,
    fields: {
      provider: 'openai',
      key: 'sk-1234567890',
      secret: 'sk-secret-value',
      endpoint: 'https://api.openai.com/v1',
      note: 'Test API key',
      ...fieldOverrides,
    },
  }
}

function makeAiProvider(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'aiprovider',
    ...restOverrides,
    fields: {
      provider: 'openai',
      apiKey: 'sk-ai-key',
      endpoint: 'https://api.openai.com',
      defaultModel: 'gpt-4o',
      ...fieldOverrides,
    },
  }
}

function makeWebsite(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'website',
    ...restOverrides,
    fields: {
      websiteType: 'production',
      url: 'https://example.com',
      note: 'Production site',
      ...fieldOverrides,
    },
  }
}

function makePanel(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'panel',
    ...restOverrides,
    fields: {
      panelType: 'bt',
      url: 'http://panel.example.com:8888',
      username: 'admin',
      password: 'panelpass',
      note: '',
      ...fieldOverrides,
    },
  }
}

function makeAccount(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'account',
    ...restOverrides,
    fields: {
      accountType: 'admin',
      loginUrl: 'https://admin.example.com',
      username: 'admin',
      password: 'adminpass',
      mfaNote: 'Google Authenticator',
      systemName: '后台管理',
      note: '',
      ...fieldOverrides,
    },
  }
}

function makePlatform(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'platform',
    ...restOverrides,
    fields: {
      platformType: 'cloud',
      provider: 'aliyun',
      consoleUrl: 'https://console.aliyun.com',
      username: 'user@example.com',
      credential: 'LTAI5txxxxxxxxxxxxx',
      note: '',
      metadata: { accessKeyId: 'LTAI5t123', accessKeySecret: 'secret123' },
      ...fieldOverrides,
    },
  }
}

function makeDevAccess(overrides: Partial<ConfigItem> = {}): ConfigItem {
  const { fields: fieldOverrides, ...restOverrides } = overrides
  return {
    ...baseItem,
    type: 'devaccess',
    ...restOverrides,
    fields: {
      accessType: 'git',
      provider: 'github',
      url: 'https://github.com/org/repo',
      username: 'gituser',
      secret: 'ghp_xxxxxxxxxxxx',
      content: '',
      note: '',
      ...fieldOverrides,
    },
  }
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('config-export-formatters', () => {
  it('allows custom export profile providers to be registered', () => {
    setCustomConfigTemplates([
      {
        id: 'custom-template',
        name: 'Custom Template',
        description: '',
        categoryId: 'credentials',
        formType: 'account',
        order: 999,
        source: 'custom',
        exportProfile: 'custom-profile',
        fields: [
          {
            key: 'value',
            label: 'Value',
            type: 'text',
          },
        ],
      } as any,
    ])

    registerExportFormatProvider('custom-profile', (item) => [
      {
        id: 'custom',
        label: 'Custom Export',
        value: `custom:${item.name}`,
      },
    ])

    try {
      const item = {
        ...baseItem,
        templateId: 'custom-template',
        type: 'account',
        fields: {
          value: 'x',
        },
      } as ConfigItem

      const formats = getExportFormats(item)

      expect(formats.find((format) => format.id === 'custom')?.value).toBe('custom:Test Config')
    } finally {
      resetExportFormatProviders()
      setCustomConfigTemplates([])
    }
  })

  // ─── Database ─────────────────────────────────────────────────────────────

  describe('database', () => {
    it('generates MySQL connection string correctly', () => {
      const item = makeDatabase({ fields: { dbType: 'mysql' } })
      const formats = getExportFormats(item)

      const connStr = formats.find((f) => f.id === 'connection-string')
      expect(connStr).toBeDefined()
      expect(connStr!.disabledReason).toBeUndefined()
      expect(connStr!.value).toBe('mysql://admin:secret123@db.example.com:3306/myapp')
    })

    it('generates PostgreSQL connection string correctly', () => {
      const item = makeDatabase({ fields: { dbType: 'postgresql', port: 5432 } })
      const formats = getExportFormats(item)

      const connStr = formats.find((f) => f.id === 'connection-string')
      expect(connStr).toBeDefined()
      expect(connStr!.value).toBe('postgresql://admin:secret123@db.example.com:5432/myapp')
    })

    it('encodes special characters in password', () => {
      const item = makeDatabase({ fields: { password: 'p@ss:w#rd/123' } })
      const formats = getExportFormats(item)

      const connStr = formats.find((f) => f.id === 'connection-string')
      expect(connStr).toBeDefined()
      // 密码中的 @:#/ 应该被 encode
      expect(connStr!.value).toContain('p%40ss%3Aw%23rd%2F123')
      // 连接串不应该包含未转义的 @（除了分隔符那个）
      const atCount = (connStr!.value.match(/@/g) || []).length
      expect(atCount).toBe(1) // 只有 user:pass@host 中的那个 @
    })

    it('disables connection string when host is missing', () => {
      const item = makeDatabase({ fields: { host: '' } })
      const formats = getExportFormats(item)

      const connStr = formats.find((f) => f.id === 'connection-string')
      expect(connStr).toBeDefined()
      expect(connStr!.disabledReason).toContain('host')
    })

    it('disables connection string when database is missing', () => {
      const item = makeDatabase({ fields: { database: '' } })
      const formats = getExportFormats(item)

      const connStr = formats.find((f) => f.id === 'connection-string')
      expect(connStr).toBeDefined()
      expect(connStr!.disabledReason).toContain('database')
    })

    it('generates .env block with all required keys', () => {
      const item = makeDatabase()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env).toBeDefined()
      expect(env!.value).toContain('DB_TYPE=mysql')
      expect(env!.value).toContain('DB_HOST=db.example.com')
      expect(env!.value).toContain('DB_PORT=3306')
      expect(env!.value).toContain('DB_NAME=myapp')
      expect(env!.value).toContain('DB_USER=admin')
      expect(env!.value).toContain('DB_PASSWORD=secret123')
      expect(env!.value).toContain('DATABASE_URL=')
    })

    it('generates valid JSON with stable field order', () => {
      const item = makeDatabase()
      const formats = getExportFormats(item)

      const json = formats.find((f) => f.id === 'json')
      expect(json).toBeDefined()
      const parsed = JSON.parse(json!.value)
      expect(parsed.type).toBe('database')
      expect(parsed.name).toBe('Test Config')
      expect(parsed.host).toBe('db.example.com')
      expect(parsed.database).toBe('myapp')
    })
  })

  // ─── Server ───────────────────────────────────────────────────────────────

  describe('server', () => {
    it('never inserts PEM content as an SSH IdentityFile path', () => {
      const pem = '-----BEGIN PRIVATE KEY-----\nAUDIT_ONLY\n-----END PRIVATE KEY-----'
      const item = makeServer({ fields: { authType: 'key', privateKey: pem } })
      const config = getExportFormats(item).find((format) => format.id === 'ssh-config')!

      expect(config.value).not.toContain(pem)
      expect(config.value).not.toContain('IdentityFile -----BEGIN')
      expect(config.value).toContain('IdentityFile')
    })

    it('generates SSH config with Host, HostName, User, Port', () => {
      const item = makeServer()
      const formats = getExportFormats(item)

      const sshConfig = formats.find((f) => f.id === 'ssh-config')
      expect(sshConfig).toBeDefined()
      expect(sshConfig!.value).toContain('Host Test Config')
      expect(sshConfig!.value).toContain('HostName 192.168.1.100')
      expect(sshConfig!.value).toContain('User deploy')
      expect(sshConfig!.value).toContain('Port 22')
    })

    it('generates SSH command', () => {
      const item = makeServer()
      const formats = getExportFormats(item)

      const cmd = formats.find((f) => f.id === 'ssh-command')
      expect(cmd).toBeDefined()
      expect(cmd!.value).toBe("SSHPASS='sshpass' sshpass -e ssh deploy@192.168.1.100")
    })

    it('includes -p flag when port is not 22', () => {
      const item = makeServer({ fields: { port: 2222 } })
      const formats = getExportFormats(item)

      const cmd = formats.find((f) => f.id === 'ssh-command')
      expect(cmd!.value).toBe("SSHPASS='sshpass' sshpass -e ssh -p 2222 deploy@192.168.1.100")
    })

    it('shell-quotes passwords in password-auth SSH commands', () => {
      const item = makeServer({ fields: { password: "p'ass $word" } })
      const cmd = getExportFormats(item).find((format) => format.id === 'ssh-command')

      expect(cmd!.value).toBe("SSHPASS='p'\\''ass $word' sshpass -e ssh deploy@192.168.1.100")
    })

    it('keeps a plain SSH command for key auth or an empty password', () => {
      const keyAuth = makeServer({ fields: { authType: 'key', password: 'unused' } })
      const emptyPassword = makeServer({ fields: { password: '' } })

      expect(getExportFormats(keyAuth).find((format) => format.id === 'ssh-command')!.value)
        .toBe('ssh deploy@192.168.1.100')
      expect(getExportFormats(emptyPassword).find((format) => format.id === 'ssh-command')!.value)
        .toBe('ssh deploy@192.168.1.100')
    })

    it('includes IdentityFile for key-based auth', () => {
      const item = makeServer({ fields: { authType: 'key', privateKey: '~/.ssh/id_rsa', password: '' } })
      const formats = getExportFormats(item)

      const sshConfig = formats.find((f) => f.id === 'ssh-config')
      expect(sshConfig!.value).toContain('IdentityFile ~/.ssh/id_rsa')
    })

    it('disables SSH formats when host is missing', () => {
      const item = makeServer({ fields: { host: '' } })
      const formats = getExportFormats(item)

      const sshConfig = formats.find((f) => f.id === 'ssh-config')
      expect(sshConfig!.disabledReason).toContain('host')

      const cmd = formats.find((f) => f.id === 'ssh-command')
      expect(cmd!.disabledReason).toContain('host')
    })

    it('generates .env with SSH keys', () => {
      const item = makeServer()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('SSH_HOST=192.168.1.100')
      expect(env!.value).toContain('SSH_PORT=22')
      expect(env!.value).toContain('SSH_USER=deploy')
      expect(env!.value).toContain('SSH_AUTH_TYPE=password')
    })
  })

  // ─── ApiKey ───────────────────────────────────────────────────────────────

  describe('apikey', () => {
    it('generates .env with API keys', () => {
      const item = makeApiKey()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('API_PROVIDER=openai')
      expect(env!.value).toContain('API_KEY=sk-1234567890')
      expect(env!.value).toContain('API_SECRET=sk-secret-value')
      expect(env!.value).toContain('API_ENDPOINT=')
    })

    it('generates valid JSON', () => {
      const item = makeApiKey()
      const formats = getExportFormats(item)

      const json = formats.find((f) => f.id === 'json')
      const parsed = JSON.parse(json!.value)
      expect(parsed.type).toBe('apikey')
      expect(parsed.key).toBe('sk-1234567890')
    })

    it('uses webhook-specific export keys when templateId is webhook', () => {
      const item = makeApiKey({
        templateId: 'webhook',
        name: 'Stripe Webhook',
        fields: {
          key: '',
          endpoint: 'https://api.example.com/webhooks/stripe',
          secret: 'whsec_xxx',
        },
      })
      const formats = getExportFormats(item)
      const env = formats.find((format) => format.id === 'env')

      expect(env!.value).toContain('WEBHOOK_URL=https://api.example.com/webhooks/stripe')
      expect(env!.value).toContain('WEBHOOK_SECRET=whsec_xxx')
      expect(env!.value).not.toContain('API_KEY=')
    })
  })

  // ─── AI Provider ──────────────────────────────────────────────────────────

  describe('aiprovider', () => {
    it('generates .env with AI config', () => {
      const item = makeAiProvider()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('AI_PROVIDER=openai')
      expect(env!.value).toContain('AI_API_KEY=sk-ai-key')
      expect(env!.value).toContain('AI_DEFAULT_MODEL=gpt-4o')
    })
  })

  // ─── Website ──────────────────────────────────────────────────────────────

  describe('website', () => {
    it('generates .env with URL', () => {
      const item = makeWebsite()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('WEBSITE_URL=https://example.com')
      expect(env!.value).toContain('WEBSITE_TYPE=production')
    })

    it('generates valid JSON', () => {
      const item = makeWebsite()
      const formats = getExportFormats(item)

      const json = formats.find((f) => f.id === 'json')
      const parsed = JSON.parse(json!.value)
      expect(parsed.url).toBe('https://example.com')
    })
  })

  // ─── Panel ────────────────────────────────────────────────────────────────

  describe('panel', () => {
    it('generates .env with panel credentials', () => {
      const item = makePanel()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('PANEL_URL=')
      expect(env!.value).toContain('PANEL_USERNAME=admin')
      expect(env!.value).toContain('PANEL_PASSWORD=panelpass')
    })
  })

  // ─── Account ──────────────────────────────────────────────────────────────

  describe('account', () => {
    it('generates .env with account credentials', () => {
      const item = makeAccount()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('ACCOUNT_USERNAME=admin')
      expect(env!.value).toContain('ACCOUNT_PASSWORD=adminpass')
      expect(env!.value).toContain('ACCOUNT_LOGIN_URL=')
    })
  })

  // ─── Platform ─────────────────────────────────────────────────────────────

  describe('platform', () => {
    it('includes provider metadata in the single-item Docker Compose export', () => {
      const pem = '-----BEGIN PRIVATE KEY-----\nAUDIT_ONLY\n-----END PRIVATE KEY-----'
      const item = makePlatform({
        templateId: 'payment',
        fields: { provider: 'wechat-pay', metadata: { mchId: '123', privateKey: pem, apiv3Key: 'audit-key' } },
      })
      const compose = getExportFormats(item).find((format) => format.id === 'docker-compose-env')!

      expect(compose.value).toContain('PLATFORM_MCH_ID: 123')
      expect(compose.value).toContain(`PLATFORM_PRIVATE_KEY: ${JSON.stringify(pem)}`)
      expect(compose.value).toContain('PLATFORM_APIV3_KEY: audit-key')
    })

    it('exports metadata keys in .env', () => {
      const item = makePlatform()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('PLATFORM_META_ACCESSKEYID=LTAI5t123')
      expect(env!.value).toContain('PLATFORM_META_ACCESSKEYSECRET=secret123')
    })

    it('generates valid JSON with metadata', () => {
      const item = makePlatform()
      const formats = getExportFormats(item)

      const json = formats.find((f) => f.id === 'json')
      const parsed = JSON.parse(json!.value)
      expect(parsed.metadata).toBeDefined()
      expect(parsed.metadata.accessKeyId).toBe('LTAI5t123')
    })

    it('uses object-storage-specific env keys when templateId is object-storage', () => {
      const item = makePlatform({
        templateId: 'object-storage',
        fields: {
          provider: 'Cloudflare R2',
          credential: '',
          username: '',
          metadata: { accessKeyId: 'AKIA_TEST', secretAccessKey: 'SECRET_TEST' },
          endpoint: 'https://xxx.r2.cloudflarestorage.com',
          region: 'auto',
          bucket: 'app-prod',
        },
      })
      const formats = getExportFormats(item)
      const env = formats.find((format) => format.id === 'env')

      expect(env!.value).toContain('S3_ENDPOINT=https://xxx.r2.cloudflarestorage.com')
      expect(env!.value).toContain('S3_REGION=auto')
      expect(env!.value).toContain('S3_BUCKET=app-prod')
      expect(env!.value).toContain('S3_ACCESS_KEY_ID=AKIA_TEST')
      expect(env!.value).toContain('S3_SECRET_ACCESS_KEY=SECRET_TEST')
    })
  })

  // ─── DevAccess ────────────────────────────────────────────────────────────

  describe('devaccess', () => {
    it('provides SSH config format for sshconfig access type', () => {
      const sshContent = 'Host myserver\n  HostName 10.0.0.1\n  User admin'
      const item = makeDevAccess({ fields: { accessType: 'sshconfig', content: sshContent } })
      const formats = getExportFormats(item)

      const sshConfig = formats.find((f) => f.id === 'ssh-config')
      expect(sshConfig).toBeDefined()
      expect(sshConfig!.value).toBe(sshContent)
    })

    it('provides raw .env format for env access type', () => {
      const envContent = 'NODE_ENV=production\nAPI_URL=https://api.example.com'
      const item = makeDevAccess({ fields: { accessType: 'env', content: envContent } })
      const formats = getExportFormats(item)

      const rawEnv = formats.find((f) => f.id === 'raw-env')
      expect(rawEnv).toBeDefined()
      expect(rawEnv!.value).toBe(envContent)
    })

    it('does not provide SSH config for non-sshconfig types', () => {
      const item = makeDevAccess({ fields: { accessType: 'git' } })
      const formats = getExportFormats(item)

      const sshConfig = formats.find((f) => f.id === 'ssh-config')
      expect(sshConfig).toBeUndefined()
    })

    it('generates .env with devaccess fields', () => {
      const item = makeDevAccess()
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).toContain('DEVACCESS_TYPE=git')
      expect(env!.value).toContain('DEVACCESS_PROVIDER=github')
      expect(env!.value).toContain('DEVACCESS_URL=')
    })
  })

  // ─── General ──────────────────────────────────────────────────────────────

  describe('general', () => {
    it('includes specialized and custom fields in JSON exports', () => {
      const domain = makeWebsite({
        templateId: 'domain-dns',
        fields: { domain: 'example.test', registrar: 'Example', dnsProvider: 'DNS' },
      })
      const json = getExportFormats(domain).find((format) => format.id === 'json')!
      expect(JSON.parse(json.value)).toMatchObject({ domain: 'example.test', registrar: 'Example', dnsProvider: 'DNS' })

      setCustomConfigTemplates([{
        id: 'custom-app', name: 'Custom app', description: '', categoryId: 'credentials', formType: 'apikey',
        keywords: [], tags: [], icon: 'key-round', order: 1, source: 'custom', exportProfile: 'access-credential',
        fields: [{ key: 'appKey', label: 'App key', type: 'text' }, { key: 'appSecret', label: 'Secret', type: 'password', secret: true }],
      }])
      try {
        const custom = makeApiKey({ templateId: 'custom-app', fields: { appKey: 'app-id', appSecret: 'app-secret' } })
        const customJson = getExportFormats(custom).find((format) => format.id === 'json')!
        expect(JSON.parse(customJson.value)).toMatchObject({ appKey: 'app-id', appSecret: 'app-secret' })
      } finally {
        setCustomConfigTemplates([])
      }
    })

    it('hasAvailableFormats returns true for valid config', () => {
      expect(hasAvailableFormats(makeDatabase())).toBe(true)
      expect(hasAvailableFormats(makeServer())).toBe(true)
      expect(hasAvailableFormats(makeApiKey())).toBe(true)
    })

    it('.env skips empty values', () => {
      const item = makeApiKey({ fields: { secret: '' } })
      const formats = getExportFormats(item)

      const env = formats.find((f) => f.id === 'env')
      expect(env!.value).not.toContain('API_SECRET=')
      expect(env!.value).toContain('API_KEY=')
    })

    it('JSON output has stable field order starting with type and name', () => {
      const item = makeDatabase()
      const formats = getExportFormats(item)

      const json = formats.find((f) => f.id === 'json')
      const parsed = JSON.parse(json!.value)
      const keys = Object.keys(parsed)
      expect(keys[0]).toBe('type')
      expect(keys[1]).toBe('name')
    })

    it('all format types return at least JSON and .env', () => {
      const items = [
        makeDatabase(),
        makeServer(),
        makeApiKey(),
        makeAiProvider(),
        makeWebsite(),
        makePanel(),
        makeAccount(),
        makePlatform(),
        makeDevAccess(),
      ]

      for (const item of items) {
        const formats = getExportFormats(item)
        const hasJson = formats.some((f) => f.id === 'json')
        const hasEnv = formats.some((f) => f.id === 'env')
        expect(hasJson, `${item.type} should have JSON format`).toBe(true)
        expect(hasEnv, `${item.type} should have .env format`).toBe(true)
      }
    })

    it('all config types include plain-text format', () => {
      const items = [
        makeDatabase(),
        makeServer(),
        makeApiKey(),
        makeAiProvider(),
        makeWebsite(),
        makePanel(),
        makeAccount(),
        makePlatform(),
        makeDevAccess(),
      ]

      for (const item of items) {
        const formats = getExportFormats(item)
        const plainText = formats.find((f) => f.id === 'plain-text')
        expect(plainText, `${item.type} should have plain-text format`).toBeDefined()
        expect(plainText!.disabledReason).toBeUndefined()
      }
    })

    it('all config types include YAML and Docker Compose environment formats', () => {
      const item = makeDatabase({
        fields: {
          host: 'db.example.com',
          port: 3306,
          database: 'myapp',
          username: 'admin',
          password: 'secret123',
        },
      })
      const formats = getExportFormats(item)

      expect(formats.find((format) => format.id === 'yaml')?.value).toContain('host: db.example.com')
      expect(formats.find((format) => format.id === 'docker-compose-env')?.value).toContain('DB_HOST: db.example.com')
    })

    it('plain-text includes config name and type label', () => {
      const item = makeDatabase()
      const formats = getExportFormats(item)

      const plainText = formats.find((f) => f.id === 'plain-text')
      expect(plainText!.value).toContain('Test Config')
      expect(plainText!.value).toMatch(/Type: Database|类型：数据库/)
    })

    it('plain-text contains key field values', () => {
      const item = makeDatabase()
      const formats = getExportFormats(item)

      const plainText = formats.find((f) => f.id === 'plain-text')
      expect(plainText!.value).toContain('host: db.example.com')
      expect(plainText!.value).toContain('port: 3306')
      expect(plainText!.value).toContain('database: myapp')
      expect(plainText!.value).toContain('username: admin')
      expect(plainText!.value).toContain('password: secret123')
    })

    it('plain-text skips empty fields and metadata keys', () => {
      const item = makeDatabase({ fields: { password: '' } })
      const formats = getExportFormats(item)

      const plainText = formats.find((f) => f.id === 'plain-text')
      expect(plainText!.value).not.toContain('password:')
      // 不应包含 id、createdAt 等元数据
      expect(plainText!.value).not.toContain('id:')
      expect(plainText!.value).not.toContain('createdAt:')
    })

    it('plain-text expands nested metadata objects', () => {
      const item = makePlatform()
      const formats = getExportFormats(item)

      const plainText = formats.find((f) => f.id === 'plain-text')
      expect(plainText!.value).toContain('metadata:')
      expect(plainText!.value).toContain('accessKeyId: LTAI5t123')
      expect(plainText!.value).toContain('accessKeySecret: secret123')
    })

    it('exports canonical fields-only items without legacy top-level properties', () => {
      const item = {
        ...baseItem,
        type: 'panel' as const,
        templateId: 'custom-panel',
        fields: {
          panelType: 'custom',
          url: 'https://panel.example.com',
          username: 'operator',
          password: 'secret',
        },
      }

      const env = getExportFormats(item).find((format) => format.id === 'env')
      expect(env?.value).toContain('PANEL_URL=https://panel.example.com')
      expect(env?.value).toContain('PANEL_USERNAME=operator')
    })
  })
})

// ─── Project-level env aggregate ───────────────────────────────────────────

describe('buildProjectEnvAggregate', () => {
  it('returns empty string for items without fields', () => {
    const result = buildProjectEnvAggregate([])
    expect(result).toBe('')
  })

  it('aggregates fields from multiple configs with type prefixes', () => {
    const items = [
      {
        ...baseItem,
        id: 'db-1',
        name: '生产数据库',
        type: 'database' as const,
        fields: { host: 'db.example.com', port: 3306, database: 'myapp', password: 'secret123' },
      },
      {
        ...baseItem,
        id: 'srv-1',
        name: '生产服务器',
        type: 'server' as const,
        fields: { host: '10.0.0.8', port: 22, username: 'root' },
      },
    ]

    const result = buildProjectEnvAggregate(items)
    expect(result).toContain('# 生产数据库')
    expect(result).toContain('DB_HOST=db.example.com')
    expect(result).toContain('DB_PORT=3306')
    expect(result).toContain('DB_DATABASE=myapp')
    expect(result).toContain('# 生产服务器')
    expect(result).toContain('SSH_HOST=10.0.0.8')
    expect(result).toContain('SSH_USERNAME=root')
  })

  it('disambiguates conflicting keys across configs using config name prefix', () => {
    const items = [
      {
        ...baseItem,
        id: 'db-prod',
        name: '生产数据库',
        type: 'database' as const,
        fields: { host: 'db-prod.example.com', password: 'prod-secret' },
      },
      {
        ...baseItem,
        id: 'db-staging',
        name: '测试数据库',
        type: 'database' as const,
        fields: { host: 'db-staging.example.com', password: 'staging-secret' },
      },
    ]

    const result = buildProjectEnvAggregate(items)
    // 第一个 DB_HOST 保留原样
    expect(result).toContain('DB_HOST=db-prod.example.com')
    // 冲突时，后来者用自身配置名前缀消歧
    expect(result).toContain('测试数据库_DB_HOST=db-staging.example.com')
    // 不应该出现两个相同的 DB_HOST 行（不消歧的情况）
    const dbHostLines = result.split('\n').filter((line) => line.startsWith('DB_HOST='))
    expect(dbHostLines).toHaveLength(1)
  })

  it('keeps same key when value is identical (no false conflict)', () => {
    const items = [
      {
        ...baseItem,
        id: 'srv-1',
        name: '服务器一',
        type: 'server' as const,
        fields: { username: 'root' },
      },
      {
        ...baseItem,
        id: 'srv-2',
        name: '服务器二',
        type: 'server' as const,
        fields: { username: 'root' },
      },
    ]

    const result = buildProjectEnvAggregate(items)
    // 相同值不冲突，第二条被去重跳过
    const usernameLines = result.split('\n').filter((line) => line.includes('SSH_USERNAME=root'))
    expect(usernameLines).toHaveLength(1)
  })

  it('expands metadata sub-fields for platform configs', () => {
    const items = [
      {
        ...baseItem,
        id: 's3-1',
        name: '对象存储',
        type: 'platform' as const,
        fields: {
          provider: 'R2',
          endpoint: 'https://r2.example.com',
          metadata: {
            accessKeyId: 'AKIA123',
            secretAccessKey: 'shhh',
          },
        },
      },
    ]

    const result = buildProjectEnvAggregate(items)
    expect(result).toContain('PLATFORM_PROVIDER=R2')
    expect(result).toContain('PLATFORM_ENDPOINT=https://r2.example.com')
    expect(result).toContain('PLATFORM_ACCESS_KEY_ID=AKIA123')
    expect(result).toContain('PLATFORM_SECRET_ACCESS_KEY=shhh')
  })

  it('produces docker-compose format when requested', () => {
    const items = [
      {
        ...baseItem,
        id: 'db-1',
        name: '生产数据库',
        type: 'database' as const,
        fields: { host: 'db.example.com', port: 3306 },
      },
    ]

    const result = buildProjectEnvAggregate(items, { format: 'docker-compose' })
    expect(result.startsWith('environment:')).toBe(true)
    expect(result).toContain('  DB_HOST: db.example.com')
    expect(result).toContain('  DB_PORT: 3306')
    expect(result).not.toContain('# 生产数据库')
  })
})
