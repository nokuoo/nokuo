import { createEvidence } from '../evidence'
import { isExactFieldAlias } from '../dictionaries'
import {
  isHostLike,
  isIpLike,
  isUrlLike,
  looksLikeName,
  looksLikeSecret,
  looksLikeUsername,
  safeUrl,
  splitCells,
} from '../text-utils'
import type { Evidence, Extractor, ParsedPasteDraftFields } from '../types'
import { extractConnectionEvidence } from './connection-string'

interface LooseToken {
  value: string
  lineNumber: number
  index: number
}

function collectTokens(lines: string[]): LooseToken[] {
  const tokens: LooseToken[] = []
  lines.forEach((line, lineNumber) => {
    splitCells(line).forEach((value) => {
      tokens.push({ value, lineNumber, index: tokens.length })
    })
  })
  return tokens
}

function hasConcreteField(fields: ParsedPasteDraftFields, field: keyof ParsedPasteDraftFields): boolean {
  return Boolean((fields as Record<string, unknown>)[field])
}

function isHeaderToken(value: string): boolean {
  return isExactFieldAlias(value.replace(/[：:]$/, ''))
}

function isExistingFieldValue(fields: ParsedPasteDraftFields, value: string): boolean {
  const text = String(value || '')
  return Object.values(fields).some((current) => typeof current === 'string' && current === text)
}

function isNoiseToken(value: string): boolean {
  return /^\.?env$/i.test(value.trim())
}

function addLooseEvidence(
  evidence: Evidence[],
  field: keyof ParsedPasteDraftFields,
  token: LooseToken,
  confidence = 58,
  priority = 45,
) {
  const value = field === 'host' ? token.value.replace(/:\d+$/, '') : token.value
  evidence.push(createEvidence({
    field,
    value,
    source: 'fallback',
    priority,
    confidence,
    extractor: 'loose',
    lineNumbers: [token.lineNumber],
  }))
}

export const looseExtractor: Extractor = {
  name: 'loose',
  extract({ input, fields = {} }) {
    const evidence: Evidence[] = []
    const tokens = collectTokens(input.lines)
    if (tokens.length < 2 || tokens.length > 14) return { evidence }

    const hostTokens = tokens.filter((token) =>
      (isHostLike(token.value) || isIpLike(token.value) || /^localhost(?::\d+)?$/i.test(token.value)) && !isUrlLike(token.value),
    )
    const urlTokens = tokens.filter((token) =>
      isUrlLike(token.value) || (Boolean(safeUrl(token.value)) && !isHostLike(token.value)),
    )
    const secretTokens = tokens.filter((token) =>
      !isNoiseToken(token.value) && !isHeaderToken(token.value) && looksLikeSecret(token.value) && !isHostLike(token.value) && !isUrlLike(token.value),
    )
    const userTokens = tokens.filter((token) =>
      !isNoiseToken(token.value) && !isHeaderToken(token.value) && looksLikeUsername(token.value) && !isHostLike(token.value) && !isUrlLike(token.value) && !looksLikeSecret(token.value),
    )

    if (!hasConcreteField(fields, 'url') && urlTokens.length > 0 && hostTokens.length === 0) {
      const token = urlTokens[0]
      addLooseEvidence(evidence, 'url', token, 55, 40)
      evidence.push(...extractConnectionEvidence(token.value, {
        lineNumbers: [token.lineNumber],
        source: 'fallback',
        priority: 42,
        extractor: 'loose.connection',
        includeUrl: true,
      }))
    }

    const hostToken = hostTokens[0]
    if (!hasConcreteField(fields, 'host') && hostToken) {
      addLooseEvidence(evidence, 'host', hostToken, 68, 58)
      const portMatch = hostToken.value.match(/:(\d+)$/)
      if (portMatch && !hasConcreteField(fields, 'port')) {
        evidence.push(createEvidence({
          field: 'port',
          value: Number(portMatch[1]),
          source: 'fallback',
          priority: 58,
          confidence: 65,
          extractor: 'loose',
          lineNumbers: [hostToken.lineNumber],
        }))
      }
    }

    if (!hasConcreteField(fields, 'name') && !hasConcreteField(fields, 'host')) {
      const beforeHost = hostToken
        ? tokens.filter((token) => token.index < hostToken.index)
        : (!fields.url && urlTokens.length === 0 ? tokens : [])
      const nameToken = beforeHost.find((token) =>
        !isNoiseToken(token.value) && looksLikeName(token.value) && !isHeaderToken(token.value) && !isExistingFieldValue(fields, token.value) && !isHostLike(token.value) && !looksLikeSecret(token.value),
      )
      if (nameToken) addLooseEvidence(evidence, 'name', nameToken, 54, 42)
    }

    const usedValues = new Set<string>([
      ...Object.values(fields).filter((value): value is string => typeof value === 'string'),
      ...evidence.map((item) => String(item.value)),
    ].filter(Boolean))

    if (!hasConcreteField(fields, 'username')) {
      const afterHost = hostToken ? userTokens.filter((token) => token.index > hostToken.index) : userTokens
      const usernameToken = afterHost.find((token) => !usedValues.has(token.value))
      if (usernameToken) {
        addLooseEvidence(evidence, 'username', usernameToken, 58, 44)
        usedValues.add(usernameToken.value)
      }
    }

    if (!hasConcreteField(fields, 'password')) {
      const passwordToken = [...secretTokens].reverse().find((token) => !usedValues.has(token.value))
      if (passwordToken) addLooseEvidence(evidence, 'password', passwordToken, 62, 46)
    }

    return { evidence }
  },
}
