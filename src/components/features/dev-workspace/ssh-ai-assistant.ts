import { z } from 'zod'
import { aiService } from '@/services/ai-service'
import type { AiProviderProfile } from '@/types/ai'
import { extractJsonFromAiResponse } from './paste-recognition/ai-parser'
import { redactPastedText, restoreRedactedValue, type RedactionResult } from './paste-recognition/paste-redactor'

export type CommandRiskLevel = 'read-only' | 'mutating' | 'destructive'

const RiskLevelSchema = z.enum(['read-only', 'mutating', 'destructive'])

const CommandResultSchema = z.object({
  command: z.string().trim().min(1),
  explanation: z.string().trim().min(1),
  riskLevel: RiskLevelSchema.default('mutating'),
})

const DiagnoseResultSchema = z.object({
  summary: z.string().trim().min(1),
  probableCause: z.string().trim().min(1),
  suggestions: z
    .array(
      z.object({
        command: z.string().trim().min(1),
        explanation: z.string().trim().min(1),
        riskLevel: RiskLevelSchema.default('read-only'),
      }),
    )
    .default([]),
})

export type SshAiCommandSuggestion = z.infer<typeof CommandResultSchema>
export type SshAiDiagnosticOutput = z.infer<typeof DiagnoseResultSchema>

const DESTRUCTIVE_PATTERNS = [
  /\brm\s+-[^\n]*[rf]/i,
  /\brm\s+-rf?\b/i,
  /\b(?:mkfs|fdisk|parted|wipefs|shred)\b/i,
  /\bdd\s+if=/i,
  /\b(?:shutdown|reboot|poweroff|halt|init\s+0)\b/i,
  /\b(?:drop\s+database|drop\s+table|truncate\s+table)\b/i,
  /\bchmod\s+-R\s+777\b/i,
  /\bkill\s+-9\b/i,
]

const MUTATING_PATTERNS = [
  /\b(?:systemctl|service)\s+(?:restart|stop|start|reload|disable|enable)\b/i,
  /\bdocker\s+(?:rm|stop|restart|kill|compose\s+down|system\s+prune)\b/i,
  /\b(?:apt|apt-get|yum|dnf|apk|pip|npm)\s+(?:install|remove|purge|uninstall|upgrade)\b/i,
  /\b(?:mv|cp|rm|chmod|chown|usermod|userdel|kill|pkill|iptables|ufw)\b/i,
  />{1,2}\s*\/[^\s]+/,
]

export function stripAnsiSequences(raw: string): string {
  if (!raw) return ''
  return raw
    // OSC sequences (\x1b]...\x07 or \x1b]...\x1b\\)
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, '')
    // CSI sequences (\x1b[...)
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    // Single ESC sequences
    .replace(/\u001b[@-_]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
}

export function classifyCommandRisk(command: string, modelRisk?: CommandRiskLevel): CommandRiskLevel {
  let staticRisk: CommandRiskLevel = 'read-only'
  if (DESTRUCTIVE_PATTERNS.some((pattern) => pattern.test(command))) {
    staticRisk = 'destructive'
  } else if (MUTATING_PATTERNS.some((pattern) => pattern.test(command))) {
    staticRisk = 'mutating'
  }

  const weight: Record<CommandRiskLevel, number> = {
    'read-only': 0,
    mutating: 1,
    destructive: 2,
  }
  if (!modelRisk) return staticRisk
  return weight[staticRisk] >= weight[modelRisk] ? staticRisk : modelRisk
}

/** 去除末尾换行，确保写入终端时只作为待确认草稿，不会自动触发执行 */
export function sanitizeTerminalCommandForDraft(command: string): string {
  return command
    .trim()
    .replace(/[\r\n]+/g, ' ; ')
    .trim()
}

const COMMAND_SYSTEM_PROMPT = `You are a Linux/macOS/Docker/Nginx operations assistant embedded in Nokuo SSH Terminal.
Given a user request, produce a single safe, accurate shell command.
Return ONLY valid JSON:
{
  "command": "single-line shell command without trailing newline",
  "explanation": "concise Chinese explanation of flags and effect",
  "riskLevel": "read-only" | "mutating" | "destructive"
}
Rules:
- Prefer safe read-only inspection commands unless the user explicitly asks to change state.
- NEVER alter __NOKUO_*__ placeholders if present.`

const DIAGNOSE_SYSTEM_PROMPT = `You are a Linux/DevOps troubleshooting assistant embedded in Nokuo SSH Terminal.
Analyze the provided (possibly redacted) terminal log excerpt and explain the root cause plus safe diagnostic or remediation commands.
Return ONLY valid JSON:
{
  "summary": "1-sentence Chinese summary of what failed",
  "probableCause": "concise Chinese analysis of probable root causes",
  "suggestions": [
    {
      "command": "single-line diagnostic or fix command",
      "explanation": "Chinese explanation of what this command checks/fixes",
      "riskLevel": "read-only" | "mutating" | "destructive"
    }
  ]
}
Rules:
- NEVER alter or omit __NOKUO_*__ placeholders if they appear in the logs.`

export async function generateSshCommandWithAi(input: {
  intentPrompt: string
  serverContext?: string
  provider: AiProviderProfile
  apiKey?: string
  preparedRedaction?: RedactionResult
}): Promise<SshAiCommandSuggestion> {
  const combined = input.serverContext
    ? `Server context: ${input.serverContext}\nRequest: ${input.intentPrompt}`
    : input.intentPrompt

  const redaction =
    input.preparedRedaction ??
    redactPastedText(combined, { enabled: true, redactInfrastructure: false })

  const response = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey,
    model: input.provider.model,
    system: COMMAND_SYSTEM_PROMPT,
    prompt: redaction.redactedText,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.1,
    maxTokens: 1024,
  })

  const parsed = CommandResultSchema.parse(extractJsonFromAiResponse(response.content))
  const restored = restoreRedactedValue(parsed, redaction.tokens)
  return {
    ...restored,
    command: sanitizeTerminalCommandForDraft(restored.command),
    riskLevel: classifyCommandRisk(restored.command, restored.riskLevel),
  }
}

export async function diagnoseSshOutputWithAi(input: {
  terminalExcerpt: string
  userQuestion?: string
  provider: AiProviderProfile
  apiKey?: string
  preparedRedaction?: RedactionResult
}): Promise<SshAiDiagnosticOutput> {
  const cleanLog = stripAnsiSequences(input.terminalExcerpt)
  const rawPrompt = input.userQuestion?.trim()
    ? `Question: ${input.userQuestion.trim()}\n\nTerminal output:\n${cleanLog}`
    : `Terminal output:\n${cleanLog}`

  const redaction =
    input.preparedRedaction ??
    redactPastedText(rawPrompt, { enabled: true, redactInfrastructure: false })

  const response = await aiService.complete({
    kind: input.provider.kind,
    baseUrl: input.provider.baseUrl,
    apiKey: input.apiKey,
    model: input.provider.model,
    system: DIAGNOSE_SYSTEM_PROMPT,
    prompt: redaction.redactedText,
    requiresKey: input.provider.requiresApiKey,
    temperature: 0.1,
    maxTokens: 1536,
  })

  const parsed = DiagnoseResultSchema.parse(extractJsonFromAiResponse(response.content))
  const restored = restoreRedactedValue(parsed, redaction.tokens)
  return {
    ...restored,
    suggestions: restored.suggestions.map((item) => ({
      ...item,
      command: sanitizeTerminalCommandForDraft(item.command),
      riskLevel: classifyCommandRisk(item.command, item.riskLevel),
    })),
  }
}
