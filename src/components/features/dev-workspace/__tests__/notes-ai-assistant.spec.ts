import { beforeEach, describe, expect, it, vi } from 'vitest'
import { extractMarkdownFromNotes, transformNotesWithAi } from '../notes-ai-assistant'
import type { AiProviderProfile } from '@/types/ai'

const completeMock = vi.hoisted(() => vi.fn())

vi.mock('@/services/ai-service', () => ({
  aiService: {
    isSupported: () => true,
    complete: completeMock,
  },
}))

const provider: AiProviderProfile = {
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

describe('notes-ai-assistant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('extracts structured Markdown from Tiptap JSON documents', () => {
    const tiptapJson = JSON.stringify({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '发布流程' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: '备份数据库' }] }],
            },
          ],
        },
        {
          type: 'codeBlock',
          attrs: { language: 'bash' },
          content: [{ type: 'text', text: 'systemctl restart api' }],
        },
      ],
    })

    expect(extractMarkdownFromNotes(tiptapJson)).toBe(
      ['## 发布流程', '- 备份数据库', '```bash\nsystemctl restart api\n```'].join('\n\n'),
    )
  })

  it('redacts accidental secrets in notes before calling AI and restores them after', async () => {
    const rawMarkdown = '先登录后台 password=AdminSecret!777 再调接口 OPENAI_API_KEY=sk-proj-secret-abcdef123456'

    completeMock.mockImplementation(async (payload) => {
      expect(payload.prompt).not.toContain('AdminSecret!777')
      expect(payload.prompt).not.toContain('sk-proj-secret-abcdef123456')
      expect(payload.prompt).toContain('__NOKUO_PASS_1__')
      expect(payload.prompt).toContain('__NOKUO_SECRET_1__')

      return {
        content: [
          '## 操作步骤',
          '1. 使用凭据 `password=__NOKUO_PASS_1__` 登录后台',
          '2. 配置密钥 `OPENAI_API_KEY=__NOKUO_SECRET_1__`',
        ].join('\n'),
      }
    })

    const output = await transformNotesWithAi({
      action: 'sop',
      markdownSource: rawMarkdown,
      title: '支付网关配置说明',
      provider,
      apiKey: 'provider-key',
    })

    expect(output).toContain('password=AdminSecret!777')
    expect(output).toContain('OPENAI_API_KEY=sk-proj-secret-abcdef123456')
    expect(output).not.toContain('__NOKUO_')
  })
})
