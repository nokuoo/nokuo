import { beforeEach, describe, expect, it, vi } from 'vitest'
import { aiService } from '@/services/ai-service'
import type { AiProviderProfile } from '@/types/ai'
import type { ConfigItem } from '@/stores/devWorkspace'
import {
  buildConfigItemPatchFromSelection,
  buildDetailEnrichDiffItems,
  buildDetailItemSafeContext,
  deriveRelatedConfigWithAi,
  enrichDetailItemWithAi,
  fillLocalSecretsIntoText,
  runDetailTextAiAction,
  toEditorPrefillFromDerived,
} from '../detail-ai-assistant'

const TEST_PROVIDER: AiProviderProfile = {
  id: 'local-magpie',
  name: 'Magpie',
  kind: 'openai',
  baseUrl: 'http://127.0.0.1:3425/v1',
  model: 'gpt-4o-mini',
  models: ['gpt-4o-mini'],
  requiresApiKey: false,
  isLocal: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const SAMPLE_SSH_ITEM: ConfigItem = {
  id: 'srv-1',
  type: 'server',
  templateId: 'server',
  categoryId: 'infrastructure',
  name: 'SSH · fn.codingguy.cn',
  environment: 'production',
  status: 'active',
  tags: ['ssh'],
  fields: {
    serverType: 'ssh',
    host: 'fn.codingguy.cn',
    port: 22,
    authType: 'key',
    privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----\nTOP_SECRET_KEY_DATA\n-----END OPENSSH PRIVATE KEY-----',
    password: 'SHOULD_NEVER_BE_SENT',
  },
  workspaceId: 'personal',
  projectId: null,
  createdAt: 1,
  updatedAt: 1,
}

describe('detail-ai-assistant', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('builds strictly non-sensitive detail context excluding private keys and passwords', () => {
    const contextJson = buildDetailItemSafeContext(SAMPLE_SSH_ITEM)
    expect(contextJson).toContain('fn.codingguy.cn')
    expect(contextJson).toContain('SSH · fn.codingguy.cn')
    expect(contextJson).not.toContain('TOP_SECRET_KEY_DATA')
    expect(contextJson).not.toContain('SHOULD_NEVER_BE_SENT')
  })

  it('enriches missing fields safely and filters out sensitive field overrides', async () => {
    vi.spyOn(aiService, 'complete').mockResolvedValue({
      content: JSON.stringify({
        suggestedName: '香港网关 SSH (fn.codingguy.cn)',
        tags: ['ssh', 'gateway', 'prod'],
        rotationIntervalDays: 90,
        notesSuggestion: '生产环境主网关入口，仅使用私钥认证。',
        fieldPatches: {
          username: 'deploy',
          password: 'HACKED_PASSWORD',
        },
        reason: '补全登录用户名与轮换策略。',
      }),
    })

    const suggestion = await enrichDetailItemWithAi({
      item: SAMPLE_SSH_ITEM,
      supplement: '登录用户是 deploy',
      provider: TEST_PROVIDER,
    })

    const diffs = buildDetailEnrichDiffItems(SAMPLE_SSH_ITEM, suggestion)
    expect(diffs.some((d) => d.key === 'password')).toBe(false)
    expect(diffs.some((d) => d.key === 'username' && d.newValue === 'deploy')).toBe(true)

    const selectedIds = new Set(diffs.map((d) => d.id))
    const patch = buildConfigItemPatchFromSelection(SAMPLE_SSH_ITEM, diffs, selectedIds)
    expect(patch.name).toBe('香港网关 SSH (fn.codingguy.cn)')
    expect(patch.rotationIntervalDays).toBe(90)
    expect(patch.fields?.username).toBe('deploy')
    expect(patch.fields?.privateKey).toContain('TOP_SECRET_KEY_DATA')
    expect(patch.fields?.password).toBe('SHOULD_NEVER_BE_SENT')
  })

  it('derives related config prefill draft and generates usage snippets without secrets', async () => {
    const completeSpy = vi
      .spyOn(aiService, 'complete')
      .mockResolvedValueOnce({
        content: JSON.stringify({
          type: 'database',
          name: '生产 MySQL (fn.codingguy.cn)',
          environment: 'production',
          tags: ['mysql', 'prod'],
          fields: { dbType: 'mysql', host: 'fn.codingguy.cn', port: '3306', database: 'app_prod' },
          note: '部署在 fn.codingguy.cn 上',
        }),
      })
      .mockResolvedValueOnce({
        content: '```nginx\nserver { proxy_pass http://127.0.0.1:8080; }\n```',
      })

    const derived = await deriveRelatedConfigWithAi({
      item: SAMPLE_SSH_ITEM,
      requestText: '同服务器上的 MySQL',
      provider: TEST_PROVIDER,
    })
    const prefill = toEditorPrefillFromDerived(derived)
    expect(prefill.type).toBe('database')
    expect(prefill.host).toBe('fn.codingguy.cn')

    const generated = await runDetailTextAiAction({
      mode: 'generate',
      item: SAMPLE_SSH_ITEM,
      requestText: '生成 Nginx 反代模板',
      provider: TEST_PROVIDER,
    })
    expect(generated).toContain('proxy_pass')
    expect(completeSpy).toHaveBeenCalledTimes(2)
  })

  it('hydrates real secrets locally into handoff templates without ever sending secrets to AI', () => {
    const contextJson = buildDetailItemSafeContext(SAMPLE_SSH_ITEM)
    expect(contextJson).toContain('{{PRIVATE_KEY}}')
    expect(contextJson).not.toContain('TOP_SECRET_KEY_DATA')

    const template = 'Host: fn.codingguy.cn\nPassword: {{PASSWORD}}'
    const hydrated = fillLocalSecretsIntoText(template, SAMPLE_SSH_ITEM, { appendMissingSection: true })
    expect(hydrated).toContain('SHOULD_NEVER_BE_SENT')
    expect(hydrated).toContain('TOP_SECRET_KEY_DATA')
  })
})
