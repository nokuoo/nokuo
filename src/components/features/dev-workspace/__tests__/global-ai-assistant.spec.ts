import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import GlobalAiAssistantDrawer from '@/components/features/settings/GlobalAiAssistantDrawer.vue'
import { useSettingsStore } from '@/stores/settings'
import type { ConfigItem } from '@/stores/devWorkspace'
import {
  buildAssistantConversationPrompt,
  buildReferencedItemsContext,
  buildWorkspaceHealthAuditSummary,
  buildWorkspaceMetadataSummary,
  detectComposerTrigger,
  hydrateReplyWithSecretBindings,
  parseAssistantMarkdownBlocks,
  parseInlineMarkdownSpans,
} from '../global-ai-assistant'

describe('global-ai-assistant', () => {
  it('strips sensitive fields and outputs only non-sensitive workspace metadata', () => {
    const summary = buildWorkspaceMetadataSummary(
      'Prod Project',
      [{ id: 'p1', name: 'Core API', archived: false }],
      [
        {
          name: 'Primary MySQL',
          type: 'database',
          projectId: 'p1',
          tags: ['prod', 'db'],
          // @ts-expect-error verify unexpected secret props are never serialized
          password: 'SUPER_SECRET_PASSWORD_999',
          apiKey: 'sk-live-secret-token-123456',
        },
      ],
    )

    expect(summary).toContain('Workspace: Prod Project')
    expect(summary).toContain('Core API')
    expect(summary).toContain('Primary MySQL')
    expect(summary).not.toContain('SUPER_SECRET_PASSWORD_999')
    expect(summary).not.toContain('sk-live-secret-token-123456')
  })

  it('builds bounded multi-turn conversation prompts with optional contexts', () => {
    const history = Array.from({ length: 10 }, (_, idx) => ({
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx}`,
    }))

    const prompt = buildAssistantConversationPrompt(history, 'Current question', ['Workspace: Personal'])
    expect(prompt).toContain('Workspace: Personal')
    expect(prompt).not.toContain('Turn 0')
    expect(prompt).toContain('Turn 9')
    expect(prompt).toContain('[Current Request]\nCurrent question')
  })

  it('builds non-sensitive referenced item placeholders and hydrates secrets locally', () => {
    const items: ConfigItem[] = [
      {
        id: 'db-1',
        type: 'database',
        templateId: 'database',
        categoryId: 'infrastructure',
        name: 'Orders MySQL',
        environment: 'production',
        status: 'active',
        tags: ['mysql'],
        fields: { host: '10.0.1.5', port: 3306, password: 'REAL_DB_PASSWORD_1' },
        workspaceId: 'personal',
        projectId: null,
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'rd-1',
        type: 'database',
        templateId: 'database',
        categoryId: 'infrastructure',
        name: 'Session Redis',
        environment: 'production',
        status: 'active',
        tags: ['redis'],
        fields: { host: '10.0.1.6', port: 6379, password: 'REAL_REDIS_PASSWORD_2' },
        workspaceId: 'personal',
        projectId: null,
        createdAt: 1,
        updatedAt: 1,
      },
    ]

    const { contextText, secretBindings } = buildReferencedItemsContext(items)
    expect(contextText).toContain('{{ITEM_1_PASSWORD}}')
    expect(contextText).toContain('{{ITEM_2_PASSWORD}}')
    expect(contextText).not.toContain('REAL_DB_PASSWORD_1')
    expect(contextText).not.toContain('REAL_REDIS_PASSWORD_2')

    const template = 'MYSQL_PASS={{ITEM_1_PASSWORD}}\nREDIS_PASS={{ITEM_2_PASSWORD}}'
    const full = hydrateReplyWithSecretBindings(template, secretBindings)
    expect(full).toBe('MYSQL_PASS=REAL_DB_PASSWORD_1\nREDIS_PASS=REAL_REDIS_PASSWORD_2')
  })

  it('builds workspace health & cross-env audit summary without secrets', () => {
    const summary = buildWorkspaceHealthAuditSummary(
      'Core Project',
      [{ id: 'p1', name: 'Core', archived: false }],
      [
        {
          id: '1',
          type: 'database',
          templateId: 'database',
          categoryId: 'infrastructure',
          name: 'Prod DB',
          environment: 'production',
          status: 'rotation-due',
          tags: [],
          fields: { host: '10.0.0.1', password: 'SECRET' },
          workspaceId: 'personal',
          projectId: 'p1',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    )
    expect(summary).toContain('production=1')
    expect(summary).toContain('Prod DB [rotation-due]')
    expect(summary).not.toContain('SECRET')
  })

  it('detects / capability and @ reference triggers at the caret', () => {
    expect(detectComposerTrigger('/', 1)).toEqual({ type: 'slash', start: 0, query: '' })
    expect(detectComposerTrigger('/体检', 3)).toEqual({ type: 'slash', start: 0, query: '体检' })
    expect(detectComposerTrigger('第一行\n/诊断', 7)).toEqual({ type: 'slash', start: 4, query: '诊断' })
    expect(detectComposerTrigger('  /diag', 7)).toEqual({ type: 'slash', start: 2, query: 'diag' })

    expect(detectComposerTrigger('@内网', 3)).toEqual({ type: 'at', start: 0, query: '内网' })
    expect(detectComposerTrigger('帮我看看 @桌下', 8)).toEqual({ type: 'at', start: 5, query: '桌下' })
    // 光标在 token 中间时只取触发符到光标的查询部分
    expect(detectComposerTrigger('看看 @桌下老电脑', 5)).toEqual({ type: 'at', start: 3, query: '桌' })
  })

  it('does not trigger menus for paths, emails, mid-sentence slashes, or plain words', () => {
    expect(detectComposerTrigger('打开 /etc/nginx', 11)).toBeNull()
    expect(detectComposerTrigger('/etc/', 5)).toBeNull()
    expect(detectComposerTrigger('看看 a@b.com', 10)).toBeNull()
    expect(detectComposerTrigger('hello /diag', 11)).toBeNull()
    expect(detectComposerTrigger('hello world', 11)).toBeNull()
    expect(detectComposerTrigger('hello ', 6)).toBeNull()
    expect(detectComposerTrigger('', 0)).toBeNull()
    expect(detectComposerTrigger('@名字 后面的字', 3)).toEqual({ type: 'at', start: 0, query: '名字' })
    expect(detectComposerTrigger('@名字 后面的字', 8)).toBeNull()
  })

  it('parses markdown headings, lists, inline spans, and fenced/unclosed code blocks', () => {
    const blocks = parseAssistantMarkdownBlocks(
      '### Title\n- item **bold** `code`\n\n```nginx\nserver { listen 80; }',
    )
    expect(blocks[0]).toEqual({ type: 'heading', level: 3, text: 'Title' })
    expect(blocks[1]).toEqual({ type: 'list', ordered: false, items: ['item **bold** `code`'] })
    expect(blocks[2]).toEqual({ type: 'code', lang: 'nginx', code: 'server { listen 80; }', unclosed: true })

    const spans = parseInlineMarkdownSpans('Run `ssh host` as **root**')
    expect(spans).toEqual([
      { kind: 'text', text: 'Run ' },
      { kind: 'code', text: 'ssh host' },
      { kind: 'text', text: ' as ' },
      { kind: 'bold', text: 'root' },
    ])
  })

  it('mounts GlobalAiAssistantDrawer cleanly when open and AI is enabled', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const settings = useSettingsStore()
    settings.aiConfig.enabled = true
    settings.aiConfig.providers = [
      {
        id: 'p1',
        name: 'Magpie',
        kind: 'openai',
        baseUrl: 'http://127.0.0.1:3425/v1',
        model: 'gpt-test',
        models: ['gpt-test'],
        requiresApiKey: false,
        isLocal: true,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ]
    const wrapper = mount(GlobalAiAssistantDrawer, {
      props: { modelValue: false },
      attachTo: document.body,
      global: {
        plugins: [pinia, i18n],
      },
    })
    await wrapper.setProps({ modelValue: true })
    await wrapper.vm.$nextTick()
    expect(document.body.innerHTML).toContain('Nokuo AI')
    wrapper.unmount()
  })
})
