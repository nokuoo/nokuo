import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyAiSuggestionToReviewItem,
  buildSanitizedReviewMetadata,
  buildSanitizedScanMetadata,
  classifySanitizedBatchWithAi,
} from '../ai-review-classifier'
import type { ImportReviewItem } from '../types'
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

describe('ai-review-classifier', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('strips all sensitive credentials when building sanitized review metadata', () => {
    const item: ImportReviewItem = {
      id: 'item-1',
      sourceKind: 'password-csv',
      sourceLabel: 'chrome.csv · Row 2',
      source: { filename: 'chrome.csv', rowNumber: 2, provider: 'chrome' },
      targetType: 'account',
      targetTemplateId: 'account',
      providedFields: ['name', 'loginUrl', 'username', 'password'],
      issues: [],
      previewFields: [],
      status: 'valid',
      resolution: 'create',
      targetItemId: null,
      summary: 'prod-admin',
      draft: {
        name: 'prod-admin',
        type: 'account',
        templateId: 'account',
        categoryId: 'accounts',
        environment: 'other',
        status: 'active',
        tags: [],
        fields: {
          loginUrl: 'https://grafana.internal.company.com/login',
          username: 'ops_admin',
          password: 'SuperSecretPassword!987',
        },
      },
    }

    const json = buildSanitizedReviewMetadata([item])
    expect(json).toContain('grafana.internal.company.com')
    expect(json).toContain('ops_admin')
    expect(json).not.toContain('SuperSecretPassword!987')
  })

  it('builds sanitized scan metadata without file contents', () => {
    const meta = buildSanitizedScanMetadata([
      { path: '/Users/alice/.ssh/id_prod_ed25519', name: 'id_prod_ed25519', group: '~/.ssh', hintType: 'ssh-key', sizeBytes: 512 },
    ])
    expect(meta).toContain('~/.ssh/id_prod_ed25519')
    expect(meta).toContain('ssh-key')
  })

  it('applies AI type/name/environment/tag suggestions while preserving secret fields intact', async () => {
    const item: ImportReviewItem = {
      id: 'item-1',
      sourceKind: 'password-csv',
      sourceLabel: 'bitwarden.csv',
      source: { filename: 'bitwarden.csv', provider: 'bitwarden' },
      targetType: 'account',
      targetTemplateId: 'account',
      providedFields: ['name', 'loginUrl', 'username', 'password'],
      issues: [],
      previewFields: [],
      status: 'valid',
      resolution: 'create',
      targetItemId: null,
      summary: 'bt-panel',
      draft: {
        name: 'bt-panel',
        type: 'account',
        templateId: 'account',
        categoryId: 'accounts',
        environment: 'other',
        status: 'active',
        tags: [],
        fields: {
          url: 'https://panel.prod.example.com:8888',
          loginUrl: 'https://panel.prod.example.com:8888',
          username: 'bt_admin',
          password: 'KeepThisSecretIntact!2026',
        },
      },
    }

    completeMock.mockResolvedValue({
      content: JSON.stringify({
        suggestions: [
          {
            index: 0,
            suggestedType: 'panel',
            suggestedName: '生产宝塔运维面板',
            environment: 'production',
            tags: ['bt', 'ops'],
            reason: '检测到 8888 端口与面板地址',
          },
        ],
      }),
    })

    const map = await classifySanitizedBatchWithAi({
      rawMetadataJson: buildSanitizedReviewMetadata([item]),
      provider,
      apiKey: 'test-key',
    })

    const suggestion = map.get(0)!
    expect(suggestion.suggestedType).toBe('panel')

    const updated = applyAiSuggestionToReviewItem(item, suggestion, [])
    expect(updated.draft?.name).toBe('生产宝塔运维面板')
    expect(updated.draft?.type).toBe('panel')
    expect(updated.draft?.environment).toBe('production')
    expect(updated.draft?.tags).toEqual(['bt', 'ops'])
    expect(updated.draft?.fields.password).toBe('KeepThisSecretIntact!2026')
  })
})
