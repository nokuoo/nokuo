import { resolveFieldByKey } from '../dictionaries'
import { createEvidence } from '../evidence'
import { normalizeKey, splitCells } from '../text-utils'
import type { Evidence, Extractor, ParsedPasteDraftFields } from '../types'
import { extractConnectionEvidence } from './connection-string'

function parseHeaderTable(lines: string[], index: number): Evidence[] {
  const headerLine = lines[index]
  const valueLine = lines[index + 1]
  if (!headerLine || !valueLine) return []
  if (looksLikeKeyValueLine(headerLine) || looksLikeKeyValueLine(valueLine)) return []

  const headers = splitCells(headerLine)
  const values = splitCells(valueLine)
  if (headers.length < 2 || headers.length !== values.length) return []

  const matches: Array<{ header: string; value: string; field: keyof ParsedPasteDraftFields }> = []
  for (let cursor = 0; cursor < headers.length; cursor += 1) {
    const field = resolveFieldByKey(normalizeKey(headers[cursor]))
    const value = values[cursor]?.trim()
    if (field && value) matches.push({ header: headers[cursor], value, field })
  }

  if (matches.length < 2) return []

  const evidence: Evidence[] = []
  for (const match of matches) {
    const typedValue = match.field === 'port' ? Number(match.value) : match.value
    if (match.field === 'port' && !Number.isFinite(typedValue as number)) continue
    evidence.push(createEvidence({
      field: match.field,
      value: typedValue,
      source: 'header',
      priority: 100,
      confidence: 94,
      extractor: 'table',
      lineNumbers: [index, index + 1],
      rawKey: match.header,
      rawValue: match.value,
    }))

    if (['url', 'loginUrl', 'consoleUrl'].includes(match.field)) {
      evidence.push(...extractConnectionEvidence(match.value, {
        lineNumbers: [index, index + 1],
        source: 'header',
        priority: 98,
        extractor: 'table.connection',
        includeUrl: true,
      }))
    }
  }

  return evidence
}

function looksLikeKeyValueLine(line: string): boolean {
  const trimmed = line.trim()
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return false
  return /^[^|=\t:：]{1,40}\s*[:=：]\s*\S/.test(trimmed)
}

export const tableExtractor: Extractor = {
  name: 'table',
  extract({ input }) {
    const evidence: Evidence[] = []
    for (let index = 0; index < input.lines.length - 1; index += 1) {
      evidence.push(...parseHeaderTable(input.lines, index))
    }
    return { evidence }
  },
}
