import { resolveEnvField, resolveFieldByKey } from '../dictionaries'
import { createEvidence } from '../evidence'
import { lineNumbersForAll, normalizeKey } from '../text-utils'
import type { Evidence, Extractor, ParsedPasteDraftFields } from '../types'
import { extractConnectionEvidence } from './connection-string'

function flattenObject(value: Record<string, unknown>, prefix = '', depth = 0): Array<[string, unknown]> {
  const entries: Array<[string, unknown]> = []
  for (const [key, current] of Object.entries(value)) {
    const nextKey = prefix ? `${prefix}_${key}` : key
    if (current && typeof current === 'object' && !Array.isArray(current) && depth < 2) {
      entries.push(...flattenObject(current as Record<string, unknown>, nextKey, depth + 1))
      continue
    }
    entries.push([nextKey, current])
  }
  return entries
}

function parseJsonObject(rawText: string): Record<string, unknown> | null {
  let jsonText = rawText.trim()
  if (jsonText.startsWith('```')) {
    const firstNewline = jsonText.indexOf('\n')
    if (firstNewline >= 0) jsonText = jsonText.slice(firstNewline + 1)
    if (jsonText.endsWith('\n```')) jsonText = jsonText.slice(0, -4)
  }

  try {
    const parsed = JSON.parse(jsonText)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

function resolveJsonField(key: string): keyof ParsedPasteDraftFields | null {
  return resolveEnvField(key) || resolveFieldByKey(normalizeKey(key))
}

export const jsonExtractor: Extractor = {
  name: 'json',
  extract({ input }) {
    const parsed = parseJsonObject(input.rawText)
    const evidence: Evidence[] = []
    if (!parsed) return { evidence }

    const lineNumbers = lineNumbersForAll(input.lines)
    for (const [key, value] of flattenObject(parsed)) {
      if (value === null || value === undefined) continue
      const stringValue = typeof value === 'string' ? value : String(value)
      if (!stringValue) continue

      const field = resolveJsonField(key)
      if (!field) {
        evidence.push(createEvidence({
          field: 'metadata',
          metadataKey: key,
          value: stringValue,
          source: 'json',
          priority: 25,
          confidence: 35,
          extractor: 'json',
          lineNumbers,
          rawKey: key,
          rawValue: stringValue,
        }))
        continue
      }

      const typedValue = field === 'port' ? Number(stringValue) : stringValue
      if (field === 'port' && !Number.isFinite(typedValue as number)) continue
      evidence.push(createEvidence({
        field,
        value: typedValue,
        source: 'json',
        priority: 93,
        confidence: 90,
        extractor: 'json',
        lineNumbers,
        rawKey: key,
        rawValue: stringValue,
      }))

      if (['url', 'loginUrl', 'consoleUrl', 'endpoint'].includes(field)) {
        evidence.push(...extractConnectionEvidence(stringValue, {
          lineNumbers,
          source: 'json',
          priority: 94,
          extractor: 'json.connection',
          includeUrl: true,
        }))
      }
    }

    return { evidence }
  },
}
