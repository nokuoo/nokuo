import { beforeEach, describe, expect, it, vi } from 'vitest'
import { extractJsonFromAiResponse, parseAiModelJsonResponse, parsePasteWithAi } from '../ai-parser'
import { buildConfigDraftFromParsedPaste } from '../draft-builder'
import type { AiProviderProfile } from '@/types/ai'

const completeMock = vi.hoisted(() => vi.fn())

vi.mock('@/services/ai-service', () => ({
  aiService: {
    isSupported: () => true,
    complete: completeMock,
  },
}))

const sampleProvider: AiProviderProfile = {
  id: 'p1',
  name: 'DeepSeek',
  kind: 'openai',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  models: ['deepseek-chat'],
  requiresApiKey: true,
  isLocal: false,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

describe('ai-parser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('extracts JSON wrapped in markdown fences and restores redacted placeholders', () => {
    const rawText = 'mysql://root:RealDbPass!@10.0.0.8:3307/orders_prod # 生产订单库'
    const modelResponse = [
      'Here is the parsed JSON:',
      '```json',
      JSON.stringify({
        items: [
          {
            type: 'database',
            confidence: 94,
            reason: 'MySQL 连接串',
            environment: 'production',
            expiresAt: '2027-01-15',
            tags: ['orders', 'mysql'],
            fields: {
              name: '生产订单库',
              dbType: 'mysql',
              host: '10.0.0.8',
              port: 3307,
              database: 'orders_prod',
              username: 'root',
              password: '__NOKUO_PASS_1__',
            },
          },
        ],
      }),
      '```',
    ].join('\n')

    const parsed = parseAiModelJsonResponse(modelResponse, rawText, {
      __NOKUO_PASS_1__: 'RealDbPass!',
    })

    expect(parsed.items).toHaveLength(1)
    expect(parsed.primary.suggestedType).toBe('database')
    expect(parsed.primary.fields.password).toBe('RealDbPass!')
    expect(parsed.primary.fields.port).toBe(3307)

    const draft = buildConfigDraftFromParsedPaste(parsed.primary, 'database')
    expect(draft.password).toBe('RealDbPass!')
    expect(draft.environment).toBe('production')
    expect(draft.tags).toEqual(['orders', 'mysql'])
    expect(typeof draft.expiresAt).toBe('number')
  })

  it('sends redacted text to aiService.complete and restores multi-item results locally', async () => {
    const rawText = [
      '生产 SSH: root@192.168.1.10 password=SshRealPassword!23',
      'OpenAI Key: sk-proj-secret-xyz987654321000',
    ].join('\n')

    completeMock.mockImplementation(async (payload) => {
      // 确保发往 AI 的 prompt 中不包含真实密码或 OpenAI Key 明文
      expect(payload.prompt).not.toContain('SshRealPassword!23')
      expect(payload.prompt).not.toContain('sk-proj-secret-xyz987654321000')
      expect(payload.prompt).toContain('__NOKUO_PASS_1__')
      expect(payload.prompt).toContain('__NOKUO_SECRET_1__')

      return {
        content: JSON.stringify({
          items: [
            {
              type: 'server',
              confidence: 92,
              environment: 'production',
              fields: {
                name: '生产 SSH',
                host: '192.168.1.10',
                port: 22,
                username: 'root',
                password: '__NOKUO_PASS_1__',
              },
            },
            {
              type: 'aiprovider',
              confidence: 96,
              fields: {
                name: 'OpenAI Key',
                provider: 'OpenAI',
                apiKey: '__NOKUO_SECRET_1__',
              },
            },
          ],
        }),
      }
    })

    const output = await parsePasteWithAi({
      rawText,
      provider: sampleProvider,
      apiKey: 'provider-api-key',
      redact: true,
    })

    expect(output.redaction.applied).toBe(true)
    expect(output.items).toHaveLength(2)
    expect(output.items[0].suggestedType).toBe('server')
    expect(output.items[0].fields.password).toBe('SshRealPassword!23')
    expect(output.items[1].suggestedType).toBe('aiprovider')
    expect(output.items[1].fields.apiKey).toBe('sk-proj-secret-xyz987654321000')
  })

  it('throws descriptive error when AI returns invalid or empty output', () => {
    expect(() => extractJsonFromAiResponse('')).toThrow('AI_EMPTY_RESPONSE')
    expect(() => extractJsonFromAiResponse('Not JSON at all')).toThrow('AI_INVALID_JSON_RESPONSE')
  })
})
