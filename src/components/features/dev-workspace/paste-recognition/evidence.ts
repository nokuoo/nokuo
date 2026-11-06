import { getFieldLabel } from './dictionaries'
import type {
  Evidence,
  EvidenceSource,
  ParsedPasteDraftFields,
  ParsedPasteField,
  PasteRecognitionWarning,
} from './types'

const SOURCE_PRIORITY: Record<EvidenceSource, number> = {
  header: 100,
  conn: 96,
  privateKey: 95,
  ssh: 95,
  json: 93,
  env: 93,
  kv: 92,
  tokens: 70,
  fallback: 30,
}

function getEvidencePriority(evidence: Evidence): number {
  return evidence.priority ?? SOURCE_PRIORITY[evidence.source] ?? 50
}

function normalizeEvidenceValue(evidence: Evidence): string | number | undefined {
  if (evidence.field === 'port') {
    const port = Number(evidence.value)
    return Number.isFinite(port) ? port : undefined
  }

  const text = String(evidence.value ?? '').trim()
  return text || undefined
}

function sameValue(left: string | number | undefined, right: string | number | undefined): boolean {
  return String(left ?? '') === String(right ?? '')
}

export function createEvidence(input: Omit<Evidence, 'confidence'> & { confidence?: number }): Evidence {
  return {
    confidence: input.confidence ?? 80,
    ...input,
  }
}

export function resolveEvidence(evidence: Evidence[]): {
  fields: ParsedPasteDraftFields
  previewFields: ParsedPasteField[]
  warnings: PasteRecognitionWarning[]
  recognizedLineNumbers: Set<number>
} {
  const fields: ParsedPasteDraftFields = { metadata: {} }
  const previewFields: ParsedPasteField[] = []
  const warnings: PasteRecognitionWarning[] = []
  const recognizedLineNumbers = new Set<number>()
  const grouped = new Map<keyof ParsedPasteDraftFields, Evidence[]>()

  for (const item of evidence) {
    for (const lineNumber of item.lineNumbers || []) recognizedLineNumbers.add(lineNumber)
    if (item.field === 'metadata' && item.metadataKey) {
      const value = normalizeEvidenceValue(item)
      if (value !== undefined) fields.metadata![item.metadataKey] = String(value)
      continue
    }
    const normalized = normalizeEvidenceValue(item)
    if (normalized === undefined) continue
    const list = grouped.get(item.field) || []
    list.push({ ...item, value: normalized })
    grouped.set(item.field, list)
  }

  for (const [field, candidates] of grouped.entries()) {
    candidates.sort((left, right) => {
      const priorityDelta = getEvidencePriority(right) - getEvidencePriority(left)
      if (priorityDelta) return priorityDelta
      return right.confidence - left.confidence
    })

    const winner = candidates[0]
    const winnerValue = normalizeEvidenceValue(winner)
    if (winnerValue === undefined) continue

    ;(fields as Record<string, any>)[field] = winnerValue
    previewFields.push({
      key: field,
      label: getFieldLabel(field),
      value: String(winnerValue),
      source: winner.source,
      confidence: winner.confidence,
    })

    const conflicts = candidates.filter((candidate) => {
      const candidateValue = normalizeEvidenceValue(candidate)
      if (sameValue(candidateValue, winnerValue)) return false
      return getEvidencePriority(candidate) >= getEvidencePriority(winner) - 8
    })

    if (conflicts.length > 0) {
      warnings.push({
        type: 'conflict',
        field,
        message: `${getFieldLabel(field)} had multiple candidates; selected ${String(winnerValue)}`,
      })
    }
  }

  if (fields.metadata && Object.keys(fields.metadata).length === 0) {
    delete fields.metadata
  }

  return { fields, previewFields, warnings, recognizedLineNumbers }
}
