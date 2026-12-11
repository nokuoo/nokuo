import {
  ACCESS_TYPE_KEYWORDS,
  ACCOUNT_KEYWORDS,
  AI_PROVIDER_KEYWORDS,
  DB_TYPE_BY_PROTOCOL,
  PANEL_KEYWORDS,
  SERVER_KEYWORDS,
  WEBSITE_KEYWORDS,
  resolveEnvField,
  resolveFieldByKey,
} from '../dictionaries'
import { createEvidence } from '../evidence'
import { normalizeKey, normalizeValue } from '../text-utils'
import type { Evidence, EvidenceSource, Extractor, ParsedPasteDraftFields } from '../types'
import { extractConnectionEvidence } from './connection-string'

const DIRECT_TYPE_FIELDS: Partial<Record<string, keyof ParsedPasteDraftFields>> = {
  dbtype: 'dbType',
  servertype: 'serverType',
  paneltype: 'panelType',
  accounttype: 'accountType',
  websitetype: 'websiteType',
  accesstype: 'accessType',
  platformtype: 'platformType',
  authtype: 'authType',
  auth: 'authType',
}

function inferTypedValue(field: keyof ParsedPasteDraftFields, value: string): string {
  const normalized = normalizeKey(value)
  if (field === 'dbType') {
    return Object.entries(DB_TYPE_BY_PROTOCOL).find(([protocol]) => normalized.includes(protocol))?.[1] || 'other'
  }
  if (field === 'serverType') return SERVER_KEYWORDS.find((item) => item.pattern.test(value))?.value || 'other'
  if (field === 'panelType') return PANEL_KEYWORDS.find((item) => item.pattern.test(value))?.value || 'custom'
  if (field === 'accountType') return ACCOUNT_KEYWORDS.find((item) => item.pattern.test(value))?.value || 'custom'
  if (field === 'websiteType') return WEBSITE_KEYWORDS.find((item) => item.pattern.test(value))?.value || 'custom'
  if (field === 'accessType') return ACCESS_TYPE_KEYWORDS.find((item) => item.pattern.test(value))?.value || 'custom'
  if (field === 'authType') return normalized.includes('key') || /密钥|私钥/.test(value) ? 'key' : 'password'
  if (field === 'platformType') {
    const lower = value.toLowerCase()
    const platformTypes = ['cloud', 'payment', 'social', 'messaging', 'analytics', 'monitoring', 'map', 'push', 'captcha', 'custom']
    return (AI_PROVIDER_KEYWORDS.find((item) => item.pattern.test(value))?.value || (platformTypes.includes(lower) ? lower : 'custom')) as string
  }
  return value
}

function resolveKey(rawKey: string): keyof ParsedPasteDraftFields | null {
  const normalizedKey = normalizeKey(rawKey)
  return resolveEnvField(rawKey) || DIRECT_TYPE_FIELDS[normalizedKey] || resolveFieldByKey(rawKey)
}

function isKnownKey(rawKey: string): boolean {
  return Boolean(resolveKey(rawKey))
}

function addFieldEvidence(
  evidence: Evidence[],
  rawKey: string,
  rawValue: string,
  lineNumbers: number[],
  source: EvidenceSource,
) {
  const field = resolveKey(rawKey)
  const value = normalizeValue(rawValue)
  if (!value) return

  if (!field) {
    evidence.push(createEvidence({
      field: 'metadata',
      metadataKey: rawKey.trim(),
      value,
      source,
      priority: 20,
      confidence: 35,
      extractor: 'key-value',
      lineNumbers,
      rawKey,
      rawValue,
    }))
    return
  }

  const typedValue = field === 'port' ? Number(value) : inferTypedValue(field, value)
  if (field === 'port' && !Number.isFinite(typedValue as number)) return

  evidence.push(createEvidence({
    field,
    value: typedValue,
    source,
    priority: source === 'env' ? 93 : 92,
    confidence: source === 'env' ? 90 : 88,
    extractor: 'key-value',
    lineNumbers,
    rawKey,
    rawValue,
  }))

  if (['url', 'loginUrl', 'consoleUrl', 'endpoint'].includes(field)) {
    evidence.push(...extractConnectionEvidence(value, {
      lineNumbers,
      source,
      priority: 94,
      extractor: 'key-value.connection',
      includeUrl: true,
    }))
  }
}

function parseLine(line: string): { key: string; value: string; source: EvidenceSource } | null {
  const trimmed = line.trim()
  if (!trimmed || /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return null
  if (/^(HostName|User|Port|IdentityFile|Host)\s+.+$/i.test(trimmed)) return null

  const pipeMatch = trimmed.match(/^\s*([^|]+?)\s*\|\s*(.+?)\s*$/)
  if (pipeMatch) return { key: pipeMatch[1].trim(), value: pipeMatch[2].trim(), source: 'kv' }

  const kvMatch = trimmed.match(/^\s*([^:=]+?)\s*(?:[:=：])\s*(.+?)\s*$/)
  if (kvMatch) {
    const key = kvMatch[1].trim()
    return { key, value: kvMatch[2].trim(), source: resolveEnvField(key) ? 'env' : 'kv' }
  }

  const spaceMatch = trimmed.match(/^\s*([^\s:=：]+)\s+(.+?)\s*$/)
  if (spaceMatch && isKnownKey(spaceMatch[1])) {
    return { key: spaceMatch[1].trim(), value: spaceMatch[2].trim(), source: 'kv' }
  }

  return null
}

export const keyValueExtractor: Extractor = {
  name: 'key-value',
  extract({ input }) {
    const evidence: Evidence[] = []
    input.lines.forEach((line, index) => {
      const parsed = parseLine(line)
      if (!parsed) return
      addFieldEvidence(evidence, parsed.key, parsed.value, [index], parsed.source)
    })
    return { evidence }
  },
}
