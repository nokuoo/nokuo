import type { NormalizedPasteInput } from './types'

export function normalizeText(text: string): string {
  let normalized = String(text ?? '').replace(/\uFEFF/g, '').replace(/\r\n/g, '\n').trim()
  if (!normalized) return ''

  const lines = normalized.split('\n')
  if (lines.length >= 2 && /^```\w*\s*$/.test(lines[0].trim()) && /^```\s*$/.test(lines[lines.length - 1].trim())) {
    normalized = lines.slice(1, -1).join('\n').trim()
  }

  return normalized
    .replace(/^(?:复制|copy|copied!?)\s*\n?/i, '')
    .replace(/(?:\n|^)(?:复制|copy|copied!?)\s*$/i, '')
    .trim()
}

export function normalizeInput(text: string): NormalizedPasteInput | null {
  const rawText = normalizeText(text)
  if (!rawText) return null
  const lines = rawText.split('\n').map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) return null
  return { rawText, lines }
}

export function splitCells(line: string): string[] {
  const trimmed = line.trim()
  if (!trimmed) return []

  if (trimmed.includes('\t')) {
    return trimmed.split(/\t+/).map((item) => item.trim()).filter(Boolean)
  }

  if (trimmed.includes('|') && trimmed.split('|').filter(Boolean).length >= 2) {
    return trimmed.split(/\|/).map((item) => item.trim()).filter(Boolean)
  }

  const commaCount = (trimmed.match(/,/g) || []).length
  if (commaCount >= 2 && !trimmed.includes('://')) {
    return trimmed.split(',').map((item) => item.trim()).filter(Boolean)
  }

  if (/\s{2,}/.test(trimmed)) {
    return trimmed.split(/\s{2,}/).map((item) => item.trim()).filter(Boolean)
  }

  const compactTokens = trimmed.split(/\s+/).map((item) => item.trim()).filter(Boolean)
  if (compactTokens.length > 1 && compactTokens.length <= 6 && !trimmed.includes('://')) {
    const wordLikeCount = compactTokens.filter((token) => /^[\u4e00-\u9fa5]{2,}$/.test(token)).length
    if (wordLikeCount <= 1 || compactTokens.length <= 3) return compactTokens
  }

  return [trimmed]
}

export function normalizeKey(key: string): string {
  return String(key ?? '').toLowerCase().replace(/[\s_.\-\/]+/g, '')
}

export function stripQuotes(value: string): string {
  const trimmed = String(value ?? '').trim()
  if (trimmed.length < 2) return trimmed
  const first = trimmed[0]
  const last = trimmed[trimmed.length - 1]
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

export function stripInlineComment(value: string): string {
  const text = String(value ?? '')
  let inSingle = false
  let inDouble = false
  let escaped = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]

    if (escaped) {
      escaped = false
      continue
    }
    if (char === '\\') {
      escaped = true
      continue
    }
    if (char === "'" && !inDouble) {
      inSingle = !inSingle
      continue
    }
    if (char === '"' && !inSingle) {
      inDouble = !inDouble
      continue
    }
    if (inSingle || inDouble) continue

    const previous = text[i - 1]
    const hasCommentPrefix = i === 0 || /\s/.test(previous)
    if (char === '#' && hasCommentPrefix) return text.slice(0, i).trim()
    if (char === '/' && next === '/' && hasCommentPrefix) return text.slice(0, i).trim()
  }

  return text.trim()
}

export function normalizeValue(value: string): string {
  return stripQuotes(stripInlineComment(value)).trim()
}

export function isUrlLike(value: string): boolean {
  return /^(https?|ftp|ssh|mysql|mariadb|postgres(?:ql)?|mongodb|redis|sqlite|oracle|sqlserver|mssql):\/\//i.test(value.trim())
}

export function isIpLike(value: string): boolean {
  return /^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?$/.test(value.trim())
}

export function isHostLike(value: string): boolean {
  const raw = value.trim()
  if (isIpLike(raw)) return true
  if (/^[a-z0-9][a-z0-9._-]*\.[a-z]{2,}(?::\d+)?$/i.test(raw)) return true
  if (/^localhost(?::\d+)?$/i.test(raw)) return true
  return false
}

export function looksLikeName(value: string): boolean {
  const raw = value.trim()
  return /[\u4e00-\u9fa5]/.test(raw) || (/^[\w\s.-]+$/.test(raw) && raw.length >= 2 && raw.length <= 32)
}

export function looksLikeSecret(value: string): boolean {
  const raw = value.trim()
  if (raw.length >= 6 && /[A-Za-z]/.test(raw) && /\d/.test(raw)) return true
  if (raw.length >= 4 && /[a-z]/.test(raw) && /[A-Z]/.test(raw) && /\d/.test(raw)) return true
  if (/^\d{4,}$/.test(raw)) return true
  if (raw.length >= 8 && /^[A-Za-z0-9+/=_-]+$/.test(raw) && /[A-Z]/.test(raw) && /[a-z]/.test(raw)) return true
  if (/^[0-9a-fA-F]{8,}$/.test(raw)) return true
  if (/[!@#$%^&*()_+\[\]{}|;':",.<>?/\\`~]/.test(raw) && raw.length >= 4) return true
  return false
}

export function looksLikeUsername(value: string): boolean {
  const raw = value.trim()
  if (raw.length < 1 || raw.length > 64) return false
  if (isUrlLike(raw)) return false
  if (isHostLike(raw) && !/^[\w.@-]+$/i.test(raw)) return false
  return /[\w]/.test(raw) && !looksLikeSecret(raw)
}

export function safeUrl(value: string): URL | null {
  const raw = value.trim()
  if (!raw) return null
  try {
    return new URL(raw)
  } catch {
    if (/^[\w.-]+\.[a-z]{2,}(?::\d+)?(?:\/.*)?$/i.test(raw) && !/^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:\/.*)?$/.test(raw)) {
      try {
        return new URL(`https://${raw}`)
      } catch {
        return null
      }
    }
    if (/^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:\/.*)?$/.test(raw)) {
      try {
        return new URL(`http://${raw}`)
      } catch {
        return null
      }
    }
    return null
  }
}

export function getUrlHost(value: string): string {
  const url = safeUrl(value)
  if (url) return url.hostname
  const match = value.trim().match(/^([^/:?#]+)(?::\d+)?/)
  return match?.[1] || ''
}

export function getUrlPort(value: string): number | undefined {
  const url = safeUrl(value)
  if (!url?.port) return undefined
  const port = Number(url.port)
  return Number.isFinite(port) ? port : undefined
}

export function getUrlPath(value: string): string {
  const url = safeUrl(value)
  if (!url) return ''
  return url.pathname.replace(/^\//, '')
}

export function lineNumbersForAll(lines: string[]): number[] {
  return lines.map((_, index) => index)
}
