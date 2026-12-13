import { beforeEach, describe, expect, it, vi } from 'vitest'
import { aiService } from '@/services/ai-service'
import type { AiProviderProfile } from '@/types/ai'
import {
  applyFormPatchEntries,
  buildSanitizedEditorMetadata,
  computeFormPatchEntries,
  optimizeEditorMetadataWithAi,
} from '../editor-ai-assistant'

const TEST_PROVIDER: AiProviderProfile = {
  id: 'local-ollama',
  name: 'Local Ollama',
  kind: 'openai',
  baseUrl: 'http://127.0.0.1:11434/v1',
  model: 'qwen2.5:14b',
  models: ['qwen2.5:14b'],
  requiresApiKey: false,
  isLocal: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('editor-ai-assistant', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('strips all secret fields when building sanitized metadata for AI optimization', () => {
    const json = buildSanitizedEditorMetadata({
      type: 'database',
      name: 'db-01',
      host: '10.0.2.8',
      port: 3306,
      database: 'orders',
      username: 'orders_rw',
      password: 'TOP_SECRET_PASSWORD',
      privateKey: '-----BEGIN RSA PRIVATE KEY-----\nSECRET\n-----END RSA PRIVATE KEY-----',
      apiKey: 'sk-live-secret-99999',
      note: 'Order DB',
    })

    expect(json).toContain('"host": "10.0.2.8"')
    expect(json).toContain('"database": "orders"')
    expect(json).not.toContain('TOP_SECRET_PASSWORD')
    expect(json).not.toContain('PRIVATE KEY')
    expect(json).not.toContain('sk-live-secret-99999')
  })

  it('computes incremental form diffs and respects fill-empty-only vs overwrite modes', () => {
    const current = {
      type: 'database',
      name: 'Old DB',
      host: '10.0.0.1',
      port: '3306',
      database: '',
      password: 'keep-my-password',
    }
    const nextDraft = {
      type: 'server',
      name: 'New Prod DB',
      host: '10.0.0.2',
      port: '3306',
      database: 'billing_prod',
    }

    const entries = computeFormPatchEntries(current, nextDraft, { preserveType: true })
    expect(entries.map((e) => e.key)).toEqual(['name', 'host', 'database'])

    const fillEmptyResult = applyFormPatchEntries(current, entries, true)
    expect(fillEmptyResult.name).toBe('Old DB')
    expect(fillEmptyResult.host).toBe('10.0.0.1')
    expect(fillEmptyResult.database).toBe('billing_prod')
    expect(fillEmptyResult.password).toBe('keep-my-password')

    const overwriteResult = applyFormPatchEntries(current, entries, false)
    expect(overwriteResult.name).toBe('New Prod DB')
    expect(overwriteResult.host).toBe('10.0.0.2')
    expect(overwriteResult.database).toBe('billing_prod')
    expect(overwriteResult.password).toBe('keep-my-password')
  })

  it('calls AI service with sanitized payload and parses naming & taxonomy suggestions', async () => {
    const completeSpy = vi.spyOn(aiService, 'complete').mockResolvedValue({
      content: JSON.stringify({
        suggestedName: '订单中心 MySQL (Prod)',
        environment: 'production',
        tags: ['mysql', 'orders', 'prod'],
        noteSuggestion: '核心订单主库，只读及写入请使用专用账号。',
        missingHints: ['建议补充端口或维护窗口说明'],
        reason: '根据库名与生产前缀判断。',
      }),
    })

    const result = await optimizeEditorMetadataWithAi({
      formData: {
        type: 'database',
        host: '10.0.2.8',
        database: 'orders_prod',
        password: 'DO_NOT_SEND_ME',
      },
      provider: TEST_PROVIDER,
      redactSecrets: true,
      redactInfrastructure: true,
    })

    expect(completeSpy).toHaveBeenCalledTimes(1)
    expect(completeSpy.mock.calls[0][0].prompt).not.toContain('DO_NOT_SEND_ME')
    expect(result.suggestedName).toBe('订单中心 MySQL (Prod)')
    expect(result.environment).toBe('production')
    expect(result.tags).toEqual(['mysql', 'orders', 'prod'])
  })
})
