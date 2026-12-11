import { createEvidence } from '../evidence'
import { isHostLike, isUrlLike } from '../text-utils'
import type { Evidence, Extractor } from '../types'

export const sshExtractor: Extractor = {
  name: 'ssh',
  extract({ input }) {
    const evidence: Evidence[] = []

    input.lines.forEach((line, index) => {
      const match = line.match(/^\s*(HostName|User|Port|IdentityFile|Host)\s+(.+?)\s*$/i)
      if (!match) return

      const key = match[1].trim().toLowerCase()
      const value = match[2].trim()
      const lineNumbers = [index]

      if (key === 'host') {
        const field = isHostLike(value) || isUrlLike(value) ? 'host' : 'name'
        evidence.push(createEvidence({ field, value, source: 'ssh', priority: 95, confidence: 92, extractor: 'ssh', lineNumbers, rawKey: key, rawValue: value }))
        return
      }

      if (key === 'hostname') {
        evidence.push(createEvidence({ field: 'host', value, source: 'ssh', priority: 95, confidence: 94, extractor: 'ssh', lineNumbers, rawKey: key, rawValue: value }))
        return
      }

      if (key === 'user') {
        evidence.push(createEvidence({ field: 'username', value, source: 'ssh', priority: 95, confidence: 94, extractor: 'ssh', lineNumbers, rawKey: key, rawValue: value }))
        return
      }

      if (key === 'port') {
        const port = Number(value)
        if (Number.isFinite(port)) {
          evidence.push(createEvidence({ field: 'port', value: port, source: 'ssh', priority: 95, confidence: 94, extractor: 'ssh', lineNumbers, rawKey: key, rawValue: value }))
        }
        return
      }

      if (key === 'identityfile') {
        evidence.push(createEvidence({ field: 'privateKey', value, source: 'ssh', priority: 95, confidence: 82, extractor: 'ssh', lineNumbers, rawKey: key, rawValue: value }))
        evidence.push(createEvidence({ field: 'authType', value: 'key', source: 'ssh', priority: 95, confidence: 90, extractor: 'ssh', lineNumbers, rawKey: key, rawValue: value }))
      }
    })

    if (evidence.length > 0) {
      evidence.push(createEvidence({ field: 'serverType', value: 'ssh', source: 'ssh', priority: 90, confidence: 88, extractor: 'ssh' }))
    }

    return { evidence }
  },
}
