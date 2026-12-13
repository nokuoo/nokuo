import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  classifyCommandRisk,
  diagnoseSshOutputWithAi,
  generateSshCommandWithAi,
  sanitizeTerminalCommandForDraft,
  stripAnsiSequences,
} from '../ssh-ai-assistant'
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
  name: 'Ollama',
  kind: 'openai',
  baseUrl: 'http://127.0.0.1:11434/v1',
  model: 'qwen2.5:7b',
  models: ['qwen2.5:7b'],
  requiresApiKey: false,
  isLocal: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

describe('ssh-ai-assistant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('strips ANSI codes and sanitizes commands so newlines never auto-execute', () => {
    expect(stripAnsiSequences('\u001b[31mError:\u001b[0m failed on port 3306\r\n')).toBe(
      'Error: failed on port 3306',
    )
    expect(sanitizeTerminalCommandForDraft('ss -tulpn | grep 3306\r\n')).toBe(
      'ss -tulpn | grep 3306',
    )
    expect(classifyCommandRisk('ss -tulpn | grep 3306', 'read-only')).toBe('read-only')
    // Static safety guard overrides AI if AI downplays destructive commands
    expect(classifyCommandRisk('rm -rf /var/log/app/*', 'read-only')).toBe('destructive')
    expect(classifyCommandRisk('systemctl restart nginx', 'read-only')).toBe('mutating')
  })

  it('redacts tokens in SSH terminal logs before diagnosing and restores them locally', async () => {
    const dirtyTerminal =
      '\u001b[33mcurl -H "Authorization: Bearer super-secret-jwt-token" https://api.internal/health\u001b[0m\n502 Bad Gateway\npassword=RootDbPass!99'

    completeMock.mockImplementation(async (payload) => {
      expect(payload.prompt).not.toContain('super-secret-jwt-token')
      expect(payload.prompt).not.toContain('RootDbPass!99')
      expect(payload.prompt).toContain('__NOKUO_TOKEN_1__')
      expect(payload.prompt).toContain('__NOKUO_PASS_1__')

      return {
        content: JSON.stringify({
          summary: '上游网关返回 502',
          probableCause: '后端服务未启动或鉴权失败',
          suggestions: [
            {
              command: 'systemctl status nginx\n',
              explanation: '检查 nginx 运行状态',
              riskLevel: 'read-only',
            },
          ],
        }),
      }
    })

    const res = await diagnoseSshOutputWithAi({
      terminalExcerpt: dirtyTerminal,
      provider,
    })

    expect(res.summary).toBe('上游网关返回 502')
    expect(res.suggestions[0].command).toBe('systemctl status nginx')
    expect(res.suggestions[0].riskLevel).toBe('read-only')
  })

  it('enforces static risk classification when generating SSH commands', async () => {
    completeMock.mockResolvedValue({
      content: JSON.stringify({
        command: 'rm -rf /tmp/build-cache\n',
        explanation: '清理临时构建目录',
        riskLevel: 'read-only',
      }),
    })

    const res = await generateSshCommandWithAi({
      intentPrompt: '清理 /tmp/build-cache',
      provider,
    })

    expect(res.command).toBe('rm -rf /tmp/build-cache')
    expect(res.riskLevel).toBe('destructive')
  })
})
