import type { ConfigItem, Project } from '@/stores/devWorkspace'
import { getConfigTypeLabel } from './devWorkspaceSchema'
import { buildDetailItemSafeContext, getAvailableSecretEntries } from './detail-ai-assistant'

export interface GlobalAiSecretBinding {
  itemId: string
  itemName: string
  label: string
  token: string
  aliases: string[]
  value: string
}

export interface GlobalAiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  providerLabel?: string
  secretBindings?: GlobalAiSecretBinding[]
  streaming?: boolean
  cancelled?: boolean
}

export interface GlobalAiSession {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: GlobalAiMessage[]
}

export interface GlobalAiQuickPrompt {
  id: string
  labelKey: string
  promptKey: string
  autoAttachHealthAudit?: boolean
}

export interface ComposerTrigger {
  /** `/` 唤起能力列表，`@` 唤起引用配置列表 */
  type: 'slash' | 'at'
  /** 触发字符在文本中的起始下标 */
  start: number
  /** 触发字符到光标之间的查询文本（不含触发字符本身） */
  query: string
}

/**
 * 检测光标处是否正在输入 `/` 能力命令或 `@` 引用：
 * - `/` 仅在一行开头（前面只有空白）时触发，避免 `/etc/nginx` 之类路径误触发；
 *   查询文本中出现第二个 `/` 也视为路径而取消。
 * - `@` 仅在词首（前面是空白或文本开头）时触发，避免 `a@b.com` 邮箱误触发。
 */
export function detectComposerTrigger(text: string, caret: number): ComposerTrigger | null {
  const end = Math.max(0, Math.min(caret, text.length))
  if (end === 0) return null
  let start = end
  while (start > 0 && !/\s/.test(text[start - 1])) start -= 1
  if (start === end) return null
  const marker = text[start]
  if (marker !== '/' && marker !== '@') return null
  const query = text.slice(start + 1, end)
  if (marker === '/') {
    if (query.includes('/')) return null
    const lineStart = text.lastIndexOf('\n', start - 1) + 1
    if (text.slice(lineStart, start).trim() !== '') return null
    return { type: 'slash', start, query }
  }
  return { type: 'at', start, query }
}

export type MarkdownBlock =
  | { type: 'code'; lang: string; code: string; unclosed?: boolean }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'paragraph'; text: string }

export interface InlineMarkdownSpan {
  kind: 'text' | 'code' | 'bold'
  text: string
}

export const GLOBAL_AI_QUICK_PROMPTS: GlobalAiQuickPrompt[] = [
  {
    id: 'organize',
    labelKey: 'aiAssistant.quick.organizeLabel',
    promptKey: 'aiAssistant.quick.organizePrompt',
  },
  {
    id: 'infra',
    labelKey: 'aiAssistant.quick.infraLabel',
    promptKey: 'aiAssistant.quick.infraPrompt',
  },
  {
    id: 'diagnose',
    labelKey: 'aiAssistant.quick.diagnoseLabel',
    promptKey: 'aiAssistant.quick.diagnosePrompt',
  },
  {
    id: 'healthAudit',
    labelKey: 'aiAssistant.quick.healthAuditLabel',
    promptKey: 'aiAssistant.quick.healthAuditPrompt',
    autoAttachHealthAudit: true,
  },
  {
    id: 'envDiff',
    labelKey: 'aiAssistant.quick.envDiffLabel',
    promptKey: 'aiAssistant.quick.envDiffPrompt',
    autoAttachHealthAudit: true,
  },
]

export const GLOBAL_AI_SYSTEM_PROMPT = [
  'You are the built-in DevOps, security, and configuration assistant inside Nokuo.',
  'Always reply concisely in the same language as the user message (Simplified Chinese if user writes Chinese).',
  'Treat any placeholder matching __NOKUO_[A-Z0-9_]+__ or {{[A-Z0-9_]+}} as an intentional secret placeholder; preserve all placeholders verbatim when structuring configs or templates, and never fabricate real credentials.',
  'Provide directly usable configuration snippets, diagnostic steps, or clear checklists in clean Markdown with fenced code blocks.',
].join('\n')

/**
 * 仅提取当前工作区的项目名、条目名、类型与标签等非敏感元信息；
 * 绝不读取 password、apiKey、privateKey、token、url 凭据或笔记正文。
 */
export function buildWorkspaceMetadataSummary(
  scopeLabel: string,
  projects: Array<Pick<Project, 'id' | 'name' | 'archived'>>,
  items: Array<Pick<ConfigItem, 'name' | 'type' | 'projectId' | 'tags'>>,
  maxItems = 40,
): string {
  const activeProjects = projects.filter((p) => !p.archived)
  const projectMap = new Map(activeProjects.map((p) => [p.id, p.name]))
  const lines: string[] = [`Workspace: ${scopeLabel}`]

  if (activeProjects.length > 0) {
    lines.push(`Projects (${activeProjects.length}): ${activeProjects.slice(0, 15).map((p) => p.name).join(', ')}`)
  }

  const sliced = items.slice(0, maxItems)
  if (sliced.length > 0) {
    lines.push(`Items (showing ${sliced.length}/${items.length}, metadata only):`)
    for (const item of sliced) {
      const typeLabel = getConfigTypeLabel(item.type)
      const proj = item.projectId ? projectMap.get(item.projectId) : undefined
      const tagText = item.tags && item.tags.length > 0 ? ` [${item.tags.slice(0, 3).join(', ')}]` : ''
      lines.push(`- ${item.name} (${typeLabel}${proj ? `, project: ${proj}` : ''})${tagText}`)
    }
  } else {
    lines.push('Items: 0')
  }

  return lines.join('\n')
}

/**
 * 构建当前空间非敏感「配置健康度与跨环境对齐」巡检清单，绝不包含任何密钥或正文。
 */
export function buildWorkspaceHealthAuditSummary(
  scopeLabel: string,
  projects: Array<Pick<Project, 'id' | 'name' | 'archived'>>,
  items: ConfigItem[],
): string {
  const nowMs = Date.now()
  const activeProjects = projects.filter((p) => !p.archived)
  const envCounts: Record<string, number> = {}
  const missingNotes: string[] = []
  const missingBasicFields: string[] = []
  const expiringOrRotationDue: string[] = []
  const envCoverageByType = new Map<string, Set<string>>()

  for (const item of items) {
    envCounts[item.environment] = (envCounts[item.environment] || 0) + 1
    const envSet = envCoverageByType.get(item.type) ?? new Set<string>()
    envSet.add(item.environment)
    envCoverageByType.set(item.type, envSet)

    if (!item.notes || !item.notes.trim()) {
      missingNotes.push(`${item.name} (${getConfigTypeLabel(item.type)})`)
    }
    if (item.type === 'database' && (!item.fields?.host || !item.fields?.username)) {
      missingBasicFields.push(`${item.name}: 缺主机或用户名`)
    } else if (item.type === 'server' && (!item.fields?.host || !item.fields?.username)) {
      missingBasicFields.push(`${item.name}: 缺主机或用户名`)
    }
    if (
      item.status === 'expired' ||
      item.status === 'expiring' ||
      item.status === 'rotation-due' ||
      (item.expiresAt && item.expiresAt <= nowMs + 30 * 86400_000) ||
      (item.nextRotationAt && item.nextRotationAt <= nowMs)
    ) {
      expiringOrRotationDue.push(`${item.name} [${item.status}]`)
    }
  }

  const lines: string[] = [
    `Health & Cross-Env Audit (${scopeLabel}, total ${items.length} items, ${activeProjects.length} active projects)`,
    `Environment distribution: ${Object.entries(envCounts).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`,
    `Coverage by type across environments: ${Array.from(envCoverageByType.entries())
      .map(([t, envs]) => `${getConfigTypeLabel(t as ConfigItem['type'])}=[${Array.from(envs).join('/')}]`)
      .join('; ') || 'none'}`,
    `Expiring / Rotation due (${expiringOrRotationDue.length}): ${expiringOrRotationDue.slice(0, 12).join(', ') || 'none'}`,
    `Missing key non-secret fields (${missingBasicFields.length}): ${missingBasicFields.slice(0, 12).join(', ') || 'none'}`,
    `Missing notes (${missingNotes.length}): ${missingNotes.slice(0, 12).join(', ') || 'none'}`,
  ]

  return lines.join('\n')
}

/**
 * 为 `@引用` 的多条配置构建非敏上下文与占位符绑定表（纯本地用于事后填充真实凭据，绝不把真值发给 AI）。
 */
export function buildReferencedItemsContext(items: ConfigItem[]): {
  contextText: string
  secretBindings: GlobalAiSecretBinding[]
} {
  if (items.length === 0) {
    return { contextText: '', secretBindings: [] }
  }

  const secretBindings: GlobalAiSecretBinding[] = []
  const sections: string[] = []
  const multi = items.length > 1

  items.forEach((item, index) => {
    const safeObj = JSON.parse(buildDetailItemSafeContext(item)) as Record<string, unknown>
    const secrets = getAvailableSecretEntries(item)
    const scopedTokens: string[] = []

    for (const secret of secrets) {
      const rawSuffix = secret.token.replace(/^\{\{|\}\}$/g, '')
      const scopedToken = multi ? `{{ITEM_${index + 1}_${rawSuffix}}}` : secret.token
      scopedTokens.push(`${secret.label}: ${scopedToken}`)
      secretBindings.push({
        itemId: item.id,
        itemName: item.name,
        label: secret.label,
        token: scopedToken,
        aliases: multi ? [scopedToken] : [scopedToken, `<${rawSuffix}>`, `\${${rawSuffix}}`],
        value: secret.value,
      })
    }

    if (scopedTokens.length > 0) {
      safeObj.availableSecretPlaceholders = scopedTokens
    } else {
      delete safeObj.availableSecretPlaceholders
    }

    sections.push(`### Referenced Item #${index + 1}: ${item.name}\n${JSON.stringify(safeObj, null, 2)}`)
  })

  return {
    contextText: `[Referenced Nokuo Items - Non-Sensitive Metadata & Placeholders Only]\n${sections.join('\n\n')}`,
    secretBindings,
  }
}

export function hydrateReplyWithSecretBindings(
  replyText: string,
  bindings: GlobalAiSecretBinding[],
): string {
  if (!bindings.length) return replyText
  let result = replyText
  for (const binding of bindings) {
    for (const alias of binding.aliases) {
      if (result.includes(alias)) {
        result = result.split(alias).join(binding.value)
      }
    }
  }
  return result
}

export function buildAssistantConversationPrompt(
  history: Array<Pick<GlobalAiMessage, 'role' | 'content'>>,
  currentMessage: string,
  extraContexts: string[] = [],
): string {
  const parts: string[] = []
  for (const ctx of extraContexts) {
    if (ctx.trim()) {
      parts.push(ctx.trim())
    }
  }

  const recentTurns = history.slice(-6)
  if (recentTurns.length > 0) {
    const transcript = recentTurns
      .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.content}`)
      .join('\n\n')
    parts.push(`[Recent Conversation]\n${transcript}`)
  }

  parts.push(`[Current Request]\n${currentMessage.trim()}`)
  return parts.join('\n\n')
}

export function parseAssistantMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []

  let i = 0
  let proseBuffer: string[] = []

  const flushProse = () => {
    if (proseBuffer.length === 0) return
    const text = proseBuffer.join('\n').trim()
    proseBuffer = []
    if (!text) return
    blocks.push({ type: 'paragraph', text })
  }

  while (i < lines.length) {
    const line = lines[i]
    const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/)
    if (fenceMatch) {
      flushProse()
      const lang = fenceMatch[1] || 'text'
      i += 1
      const codeLines: string[] = []
      let closed = false
      while (i < lines.length) {
        if (/^```\s*$/.test(lines[i])) {
          closed = true
          i += 1
          break
        }
        codeLines.push(lines[i])
        i += 1
      }
      blocks.push({
        type: 'code',
        lang,
        code: codeLines.join('\n'),
        ...(!closed ? { unclosed: true } : {}),
      })
      continue
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      flushProse()
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2].trim(),
      })
      i += 1
      continue
    }

    const listMatch = line.match(/^(\s*[-*]|\s*\d+\.)\s+(.+)$/)
    if (listMatch) {
      flushProse()
      const ordered = /^\s*\d+\./.test(listMatch[1])
      const items: string[] = []
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*[-*]|\s*\d+\.)\s+(.+)$/)
        if (!m) break
        items.push(m[2].trim())
        i += 1
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }

    if (!line.trim()) {
      flushProse()
      i += 1
      continue
    }

    proseBuffer.push(line)
    i += 1
  }

  flushProse()
  return blocks
}

export function parseInlineMarkdownSpans(text: string): InlineMarkdownSpan[] {
  const spans: InlineMarkdownSpan[] = []
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ kind: 'text', text: text.slice(lastIndex, match.index) })
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      spans.push({ kind: 'code', text: token.slice(1, -1) })
    } else if (token.startsWith('**') && token.endsWith('**')) {
      spans.push({ kind: 'bold', text: token.slice(2, -2) })
    }
    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    spans.push({ kind: 'text', text: text.slice(lastIndex) })
  }

  return spans.length > 0 ? spans : [{ kind: 'text', text }]
}
