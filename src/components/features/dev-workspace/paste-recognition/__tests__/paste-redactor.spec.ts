import { describe, expect, it } from 'vitest'
import { redactPastedText, restoreRedactedText, restoreRedactedValue } from '../paste-redactor'

describe('paste-redactor', () => {
  it('redacts URI credentials, KV passwords, tokens, and PEM keys while staying reversible', () => {
    const raw = [
      'DB_URL=postgres://deploy:SuperSecretPass99!@10.20.30.40:5432/prod_db',
      'OPENAI_API_KEY=sk-proj-abcdefghijklmnopqrstuvwxyz123456',
      'Authorization: Bearer my.secret.bearer-token-999',
      '-----BEGIN RSA PRIVATE KEY-----',
      'MIIEowIBAAKCAQEA0Z3VS5JJcds3xfnEXAMPLE',
      '-----END RSA PRIVATE KEY-----',
    ].join('\n')

    const result = redactPastedText(raw, { enabled: true })

    expect(result.applied).toBe(true)
    expect(result.redactedText).not.toContain('SuperSecretPass99!')
    expect(result.redactedText).not.toContain('sk-proj-abcdefghijklmnopqrstuvwxyz123456')
    expect(result.redactedText).not.toContain('my.secret.bearer-token-999')
    expect(result.redactedText).not.toContain('MIIEowIBAAKCAQEA0Z3VS5JJcds3xfnEXAMPLE')

    // Structure stays intact for LLM classification
    expect(result.redactedText).toContain('postgres://deploy:__NOKUO_')
    expect(result.redactedText).toContain('@10.20.30.40:5432/prod_db')
    expect(result.redactedText).toContain('OPENAI_API_KEY=')

    const restored = restoreRedactedText(result.redactedText, result.tokens)
    expect(restored).toBe(raw)
  })

  it('redacts single-line JSON sensitive keys and optionally redacts infrastructure fields', () => {
    const raw = '{"host":"internal.db.local","port":3306,"username":"svc_app","password":"MyJsonPassword#1"}'

    const defaultRedaction = redactPastedText(raw, { enabled: true, redactInfrastructure: false })
    expect(defaultRedaction.redactedText).toContain('"host":"internal.db.local"')
    expect(defaultRedaction.redactedText).toContain('"username":"svc_app"')
    expect(defaultRedaction.redactedText).not.toContain('MyJsonPassword#1')
    expect(restoreRedactedText(defaultRedaction.redactedText, defaultRedaction.tokens)).toBe(raw)

    const strictRedaction = redactPastedText(raw, { enabled: true, redactInfrastructure: true })
    expect(strictRedaction.redactedText).not.toContain('internal.db.local')
    expect(strictRedaction.redactedText).not.toContain('svc_app')
    expect(strictRedaction.redactedText).not.toContain('MyJsonPassword#1')
    expect(restoreRedactedText(strictRedaction.redactedText, strictRedaction.tokens)).toBe(raw)
  })

  it('restores placeholders recursively inside nested parsed objects', () => {
    const raw = 'REDIS_PASSWORD=redis_secret_pwd\nAPI_KEY=sk-live-secret-abcdef123456'
    const redaction = redactPastedText(raw, { enabled: true })
    const passToken = Object.keys(redaction.tokens).find((k) => redaction.tokens[k] === 'redis_secret_pwd')!
    const apiToken = Object.keys(redaction.tokens).find((k) => redaction.tokens[k] === 'sk-live-secret-abcdef123456')!

    const restored = restoreRedactedValue(
      {
        fields: { password: passToken, apiKey: apiToken },
        tags: ['redis', passToken],
      },
      redaction.tokens,
    )

    expect(restored.fields.password).toBe('redis_secret_pwd')
    expect(restored.fields.apiKey).toBe('sk-live-secret-abcdef123456')
    expect(restored.tags).toEqual(['redis', 'redis_secret_pwd'])
  })

  it('redacts inline key=value and Chinese password labels inside chat snippets', () => {
    const raw = '生产服务器 root@10.0.0.1 password=ChatPass!88 密码：中文Pass99 端口: 2222'
    const result = redactPastedText(raw, { enabled: true })

    expect(result.applied).toBe(true)
    expect(result.redactedText).not.toContain('ChatPass!88')
    expect(result.redactedText).not.toContain('中文Pass99')
    expect(restoreRedactedText(result.redactedText, result.tokens)).toBe(raw)
  })

  it('returns raw text untouched when redaction is disabled', () => {
    const raw = 'password=plain-secret'
    const result = redactPastedText(raw, { enabled: false })
    expect(result.applied).toBe(false)
    expect(result.redactedText).toBe(raw)
    expect(result.tokens).toEqual({})
  })
})
