import { invoke } from '@tauri-apps/api/core'
import { host } from '@/platform/host'
import { parsePasteRecognition, type PasteRecognitionResult } from '@/components/features/dev-workspace/paste-recognition'
import { getConfigTypeLabel } from '@/components/features/dev-workspace/devWorkspaceSchema'

export type ClipboardWatchMode = 'off' | 'on-focus' | 'polling'

export interface ClipboardConfigCandidate {
  fingerprint: string
  text: string
  result: PasteRecognitionResult | null
  typeLabel: string
  safeSummary: string
}

const SELF_COPY_TTL_MS = 10 * 60 * 1000
const MAX_ANALYZE_CHARS = 16_000
const MIN_ANALYZE_CHARS = 8

const selfCopiedHashes = new Map<string, number>()
const dismissedHashes = new Set<string>()

/** 非可逆 FNV-1a 64-bit 双段哈希，仅用于在内存中区分同一段剪贴板文本，绝不保留原文 */
export function hashClipboardText(text: string): string {
  const normalized = text.trim()
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= code + i
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  return `${normalized.length}:${h1.toString(16)}:${h2.toString(16)}`
}

function pruneExpiredSelfCopies(now = Date.now()) {
  for (const [hash, expiresAt] of selfCopiedHashes.entries()) {
    if (expiresAt <= now) {
      selfCopiedHashes.delete(hash)
    }
  }
}

export function markSelfCopied(text: string) {
  const trimmed = text?.trim()
  if (!trimmed) return
  pruneExpiredSelfCopies()
  selfCopiedHashes.set(hashClipboardText(trimmed), Date.now() + SELF_COPY_TTL_MS)
}

export function dismissClipboardText(text: string) {
  const trimmed = text?.trim()
  if (!trimmed) return
  dismissedHashes.add(hashClipboardText(trimmed))
}

export function isClipboardSuppressed(text: string): boolean {
  const trimmed = text?.trim()
  if (!trimmed) return true
  const hash = hashClipboardText(trimmed)
  if (dismissedHashes.has(hash)) return true
  pruneExpiredSelfCopies()
  const expiresAt = selfCopiedHashes.get(hash)
  if (expiresAt && expiresAt > Date.now()) return true
  return false
}

export function resetClipboardMonitorState() {
  selfCopiedHashes.clear()
  dismissedHashes.clear()
}

export async function readSystemClipboardText(): Promise<string | null> {
  if (host.runtime.hasNativeHost) {
    try {
      const value = await invoke<string | null>('read_clipboard_text')
      return value && value.trim() ? value : null
    } catch {
      return null
    }
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      const value = await navigator.clipboard.readText()
      return value && value.trim() ? value : null
    }
  } catch {
    return null
  }
  return null
}

const STRONG_PREFIX_PATTERNS = [
  /(?:mysql|postgres|postgresql|redis|rediss|mongodb(?:\+srv)?|amqp|amqps|mssql|clickhouse):\/\/\S+/i,
  /-----BEGIN (?:RSA |DSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:sk-ant-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{16,}|gh[pous]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|(?:AKIA|ASIA)[0-9A-Z]{16}|LTAI[A-Za-z0-9]{12,})\b/,
]

function looksLikeStructuredSnippet(text: string): boolean {
  if (STRONG_PREFIX_PATTERNS.some((pattern) => pattern.test(text))) {
    return true
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const kvLineCount = lines.filter((line) =>
    /^(?:export\s+)?[A-Za-z0-9_.\-]{2,}\s*[:=：]\s*\S+/.test(line),
  ).length
  if (kvLineCount >= 2) {
    return true
  }
  if (
    lines.length === 1 &&
    /^(?:export\s+)?[A-Za-z0-9_.\-]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|DSN|URI|URL|ENDPOINT|AUTH)[A-Za-z0-9_.\-]*\s*[:=]\s*["']?\S{6,}["']?$/i.test(
      lines[0],
    )
  ) {
    return true
  }

  const trimmed = text.trim()
  if (
    trimmed.startsWith('{') &&
    trimmed.endsWith('}') &&
    /"(?:host|password|passwd|apiKey|api_key|secret|token|database|endpoint|url|username)"/i.test(trimmed)
  ) {
    return true
  }

  return false
}

function buildSafeBannerSummary(text: string, result: PasteRecognitionResult | null): string {
  if (result) {
    const safeHints = [
      result.fields.host,
      result.fields.database,
      result.fields.provider,
      result.fields.systemName,
      result.fields.username,
    ]
      .filter((val): val is string => Boolean(val && String(val).trim()))
      .slice(0, 2)
    if (safeHints.length > 0) {
      return safeHints.join(' · ')
    }
    return `${result.previewFields.length}`
  }

  if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(text)) {
    return 'PEM Private Key'
  }
  const lineCount = text.split('\n').filter((l) => l.trim()).length
  return lineCount > 1 ? `${lineCount} lines` : `${text.trim().length} chars`
}

export function analyzeClipboardCandidate(rawText: string | null | undefined): ClipboardConfigCandidate | null {
  if (!rawText) return null
  const trimmed = rawText.trim()
  if (trimmed.length < MIN_ANALYZE_CHARS || trimmed.length > MAX_ANALYZE_CHARS) {
    return null
  }
  if (isClipboardSuppressed(trimmed)) {
    return null
  }

  const result = parsePasteRecognition(trimmed)
  const strongRuleMatch = Boolean(result && result.confidence >= 65 && result.previewFields.length >= 2)
  const structuredMatch = looksLikeStructuredSnippet(trimmed)

  if (!strongRuleMatch && !structuredMatch) {
    return null
  }

  const typeLabel = result ? getConfigTypeLabel(result.suggestedType) : ''
  return {
    fingerprint: hashClipboardText(trimmed),
    text: rawText,
    result,
    typeLabel,
    safeSummary: buildSafeBannerSummary(trimmed, result),
  }
}

export async function detectClipboardConfigCandidate(): Promise<ClipboardConfigCandidate | null> {
  const raw = await readSystemClipboardText()
  return analyzeClipboardCandidate(raw)
}
