import { DB_TYPE_BY_PROTOCOL } from '../dictionaries'
import { createEvidence } from '../evidence'
import { safeUrl } from '../text-utils'
import type { Evidence, EvidenceSource, Extractor } from '../types'

export function extractConnectionEvidence(
  value: string,
  options: {
    lineNumbers?: number[]
    source?: EvidenceSource
    priority?: number
    extractor?: string
    includeUrl?: boolean
  } = {},
): Evidence[] {
  const url = safeUrl(value)
  if (!url) return []

  const source = options.source || 'conn'
  const priority = options.priority
  const extractor = options.extractor || 'connection-string'
  const lineNumbers = options.lineNumbers
  const protocol = url.protocol.replace(/:$/, '').toLowerCase()
  const evidence: Evidence[] = []

  const add = (field: Evidence['field'], rawValue: string | number, confidence = 92) => {
    evidence.push(createEvidence({ field, value: rawValue, source, priority, confidence, extractor, lineNumbers }))
  }

  const dbType = DB_TYPE_BY_PROTOCOL[protocol]
  if (dbType) {
    if (options.includeUrl) add('url', value.trim(), 86)
    add('dbType', dbType, 96)
    add('host', url.hostname, 96)
    if (url.port) add('port', Number(url.port), 96)
    const database = url.pathname.replace(/^\//, '')
    if (database) add('database', decodeURIComponent(database), 94)
    if (url.username) add('username', decodeURIComponent(url.username), 94)
    if (url.password) add('password', decodeURIComponent(url.password), 94)
    return evidence
  }

  if (protocol === 'ssh') {
    add('serverType', 'ssh', 96)
    add('host', url.hostname, 96)
    if (url.port) add('port', Number(url.port), 96)
    if (url.username) add('username', decodeURIComponent(url.username), 94)
    if (url.password) {
      add('password', decodeURIComponent(url.password), 94)
      add('authType', 'password', 92)
    }
    return evidence
  }

  if (/^https?$/i.test(protocol)) {
    add('url', value.trim(), 92)
  }

  return evidence
}

export const connectionStringExtractor: Extractor = {
  name: 'connection-string',
  extract({ input }) {
    const evidence = input.lines.flatMap((line, index) =>
      extractConnectionEvidence(line.trim(), { lineNumbers: [index], source: 'conn', priority: 96 }),
    )
    return { evidence }
  },
}
