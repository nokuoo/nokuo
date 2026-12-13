import { aiService } from '@/services/ai-service'
import type { AiProviderProfile } from '@/types/ai'
import { redactPastedText, restoreRedactedText, type RedactionResult } from './paste-recognition/paste-redactor'

export type NotesAiAction = 'sop' | 'handover' | 'postmortem' | 'translate' | 'polish'

interface TiptapNode {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  content?: TiptapNode[]
}

function inlineText(nodes?: TiptapNode[]): string {
  if (!Array.isArray(nodes)) return ''
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '\n'
      if (typeof node.text === 'string') return node.text
      if (Array.isArray(node.content)) return inlineText(node.content)
      return ''
    })
    .join('')
}

function renderTiptapBlock(node: TiptapNode, listPrefix = ''): string {
  const type = node.type || ''
  if (type === 'heading') {
    const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 1))
    return `${'#'.repeat(level)} ${inlineText(node.content)}`
  }
  if (type === 'paragraph') {
    return `${listPrefix}${inlineText(node.content)}`
  }
  if (type === 'codeBlock') {
    const lang = typeof node.attrs?.language === 'string' ? node.attrs.language : ''
    return `\`\`\`${lang}\n${inlineText(node.content)}\n\`\`\``
  }
  if (type === 'blockquote') {
    const inner = (node.content || []).map((child) => renderTiptapBlock(child)).join('\n')
    return inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')
  }
  if (type === 'bulletList') {
    return (node.content || [])
      .map((item) => renderTiptapBlock(item, '- '))
      .filter(Boolean)
      .join('\n')
  }
  if (type === 'orderedList') {
    return (node.content || [])
      .map((item, idx) => renderTiptapBlock(item, `${idx + 1}. `))
      .filter(Boolean)
      .join('\n')
  }
  if (type === 'taskList') {
    return (node.content || [])
      .map((item) => {
        const checked = Boolean(item.attrs?.checked)
        return renderTiptapBlock(item, checked ? '- [x] ' : '- [ ] ')
      })
      .filter(Boolean)
      .join('\n')
  }
  if (type === 'listItem' || type === 'taskItem') {
    const parts = (node.content || [])
      .map((child, idx) => renderTiptapBlock(child, idx === 0 ? listPrefix : '  '))
      .filter(Boolean)
    return parts.join('\n')
  }
  if (type === 'horizontalRule') {
    return '---'
  }
  if (Array.isArray(node.content)) {
    return node.content.map((child) => renderTiptapBlock(child)).filter(Boolean).join('\n\n')
  }
  return typeof node.text === 'string' ? node.text : ''
}

/** 从 Tiptap JSON 字符串或纯 Markdown 中提取可读 Markdown，便于脱敏后交给 AI 处理 */
export function extractMarkdownFromNotes(rawValue: string): string {
  const trimmed = String(rawValue || '').trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as TiptapNode
      if (parsed && typeof parsed === 'object') {
        const markdown = renderTiptapBlock(parsed).trim()
        if (markdown) return markdown
      }
    } catch {
      // 不是合法 JSON 时按 Markdown/纯文本处理
    }
  }
  return trimmed
}

function buildInstruction(action: NotesAiAction, title?: string): string {
  const docContext = title ? `Document/Item title: ${title}\n\n` : ''
  switch (action) {
    case 'sop':
      return `${docContext}Organize the following notes into a clear, actionable Operations SOP / Runbook in Markdown with sections like: 前置条件 / 环境依赖, 操作步骤, 验证方法, 注意事项与回滚.`
    case 'handover':
      return `${docContext}Summarize the following notes into a concise Handover Checklist & Summary in Markdown for teammates (核心用途、关键依赖、风险与待办).`
    case 'postmortem':
      return `${docContext}Structure the following messy troubleshooting notes into a Postmortem / Incident Review in Markdown (现象、根因分析、排查与处理过程、后续预防措施).`
    case 'translate':
      return `${docContext}Translate the following technical notes between Chinese and English accurately (if mainly Chinese, translate to concise English; if mainly English, translate to natural Chinese). Preserve code blocks, commands, and placeholders verbatim.`
    case 'polish':
    default:
      return `${docContext}Clean up, deduplicate, and format the following technical notes into clean structured Markdown without losing technical details.`
  }
}

const NOTES_SYSTEM_PROMPT = `You are a technical documentation & DevOps runbook assistant for Nokuo Desktop.
Output clean Markdown ONLY (no wrapping commentary outside the Markdown document).
CRITICAL PRIVACY RULE:
- Input may contain redaction placeholders matching __NOKUO_<CATEGORY>_<N>__.
- Preserve EVERY __NOKUO_*__ token verbatim in the exact right position so local restoration recovers the real values.
- Never fabricate passwords, hosts, or commands not implied by the source notes.`

export async function transformNotesWithAi(input: {
  action: NotesAiAction
  markdownSource: string
  title?: string
  provider: AiProviderProfile
  apiKey?: string
  preparedRedaction?: RedactionResult
}): Promise<string> {
  const redaction =
    input.preparedRedaction ??
    redactPastedText(input.markdownSource, {
      enabled: true,
      redactInfrastructure: false,
    })

  const response = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey,
    model: input.provider.model,
    system: NOTES_SYSTEM_PROMPT,
    prompt: `${buildInstruction(input.action, input.title)}\n\n---\n${redaction.redactedText}\n---`,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.2,
    maxTokens: 2048,
  })

  return restoreRedactedText(response.content.trim(), redaction.tokens)
}
