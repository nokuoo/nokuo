import { createEvidence } from '../evidence'
import type { Evidence, Extractor } from '../types'

export const privateKeyExtractor: Extractor = {
  name: 'private-key',
  extract({ input }) {
    const evidence: Evidence[] = []
    const beginIndex = input.lines.findIndex((line) => /-----BEGIN [A-Z ]+PRIVATE KEY-----/.test(line))
    if (beginIndex < 0) return { evidence }

    const endIndex = input.lines.findIndex((line, index) => index >= beginIndex && /-----END [A-Z ]+PRIVATE KEY-----/.test(line))
    const finalIndex = endIndex >= beginIndex ? endIndex : input.lines.length - 1
    const keyLines = input.lines.slice(beginIndex, finalIndex + 1)
    const lineNumbers = keyLines.map((_, offset) => beginIndex + offset)
    const privateKey = keyLines.join('\n')

    evidence.push(createEvidence({
      field: 'privateKey',
      value: privateKey,
      source: 'privateKey',
      priority: 98,
      confidence: 98,
      extractor: 'private-key',
      lineNumbers,
    }))
    evidence.push(createEvidence({
      field: 'authType',
      value: 'key',
      source: 'privateKey',
      priority: 98,
      confidence: 95,
      extractor: 'private-key',
      lineNumbers,
    }))
    evidence.push(createEvidence({
      field: 'serverType',
      value: 'ssh',
      source: 'privateKey',
      priority: 92,
      confidence: 90,
      extractor: 'private-key',
      lineNumbers,
    }))

    return { evidence }
  },
}
