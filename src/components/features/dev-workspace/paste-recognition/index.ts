import { finalizeDraftFields } from './draft-builder'
import { resolveEvidence } from './evidence'
import { primaryExtractors } from './extractors'
import { scoreRecognition } from './scoring'
import { normalizeInput } from './text-utils'
import type { Evidence, ParsedPasteDraftFields, PasteRecognitionResult } from './types'

export { buildConfigDraftFromParsedPaste } from './draft-builder'
export type {
  Evidence,
  Extractor,
  ParsedPasteDraftFields,
  ParsedPasteField,
  PasteRecognitionResult,
  PasteRecognitionWarning,
  RecognitionCandidate,
  TypeProfile,
} from './types'

function hasRecognizedFields(fields: ParsedPasteDraftFields): boolean {
  return Boolean(
    fields.name ||
    fields.url ||
    fields.loginUrl ||
    fields.consoleUrl ||
    fields.host ||
    fields.database ||
    fields.username ||
    fields.password ||
    fields.privateKey ||
    fields.apiKey ||
    fields.key ||
    fields.secret ||
    fields.content ||
    fields.provider,
  )
}

function buildReason(result: ReturnType<typeof scoreRecognition>): string {
  const winner = result.candidates[0]
  if (!winner) return t('devWorkspace.pasteRecognitionMessages.noStructuredContent')
  const runnerUp = result.candidates[1]
  if (!runnerUp || runnerUp.score <= 0) return winner.reason
  return t('devWorkspace.pasteRecognitionMessages.reasonWithRunnerUp', {
    reason: winner.reason,
    type: runnerUp.type,
    score: runnerUp.score,
  })
}

export function parsePasteRecognition(text: string): PasteRecognitionResult | null {
  const input = normalizeInput(text)
  if (!input) return null

  // Run only structured extractors — no loose/fallback guessing
  const evidence: Evidence[] = []
  for (const extractor of primaryExtractors) {
    evidence.push(...extractor.extract({ input, evidence }).evidence)
  }

  const resolved = resolveEvidence(evidence)

  if (!hasRecognizedFields(resolved.fields)) return null

  const scoring = scoreRecognition(resolved.fields, evidence, input.rawText)
  const suggested = scoring.candidates[0]
  if (!suggested) return null

  const leftoverLines = input.lines.filter((_, index) => !resolved.recognizedLineNumbers.has(index))
  if (!resolved.fields.note && leftoverLines.length > 0) {
    resolved.fields.note = leftoverLines.slice(0, 4).join('\n')
  } else if (resolved.fields.note && resolved.fields.note.length < 8 && leftoverLines.length > 0) {
    resolved.fields.note = `${resolved.fields.note}\n${leftoverLines.slice(0, 4).join('\n')}`.trim()
  }

  finalizeDraftFields(resolved.fields, suggested.type)

  return {
    suggestedType: suggested.type,
    confidence: suggested.confidence,
    reason: buildReason(scoring),
    fields: resolved.fields,
    previewFields: resolved.previewFields,
    leftoverLines,
    rawText: input.rawText,
    candidates: scoring.candidates,
    warnings: [...resolved.warnings, ...scoring.warnings],
  }
}
import { t } from '@/i18n'
