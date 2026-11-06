import type { ConfigType } from '@/stores/devWorkspace'
import type {
  AccessType,
  AccountType,
  DbType,
  PanelType,
  ServerType,
  WebsiteType,
} from '../templates/types'

export type AiProviderLike = 'openai' | 'anthropic' | 'google' | 'azure' | 'custom'

export type EvidenceSource =
  | 'header'
  | 'kv'
  | 'conn'
  | 'tokens'
  | 'fallback'
  | 'json'
  | 'env'
  | 'ssh'
  | 'privateKey'

export interface ParsedPasteField {
  key: string
  label: string
  value: string
  source: EvidenceSource
  confidence?: number
}

export interface ParsedPasteDraftFields {
  name?: string
  url?: string
  loginUrl?: string
  consoleUrl?: string
  host?: string
  port?: number
  database?: string
  username?: string
  password?: string
  privateKey?: string
  provider?: string
  key?: string
  secret?: string
  endpoint?: string
  apiKey?: string
  content?: string
  note?: string
  systemName?: string
  mfaNote?: string
  panelType?: PanelType
  dbType?: DbType
  serverType?: ServerType
  accountType?: AccountType
  websiteType?: WebsiteType
  accessType?: AccessType
  platformType?: string
  authType?: 'password' | 'key'
  metadata?: Record<string, string>
}

export interface RecognitionCandidate {
  type: ConfigType
  confidence: number
  reason: string
  score: number
}

export interface PasteRecognitionWarning {
  type: 'conflict' | 'missing-required' | 'low-confidence'
  message: string
  field?: keyof ParsedPasteDraftFields
}

export interface PasteRecognitionResult {
  suggestedType: ConfigType
  confidence: number
  reason: string
  fields: ParsedPasteDraftFields
  previewFields: ParsedPasteField[]
  leftoverLines: string[]
  rawText: string
  candidates: RecognitionCandidate[]
  warnings: PasteRecognitionWarning[]
}

export interface Evidence {
  field: keyof ParsedPasteDraftFields
  value: string | number
  source: EvidenceSource
  confidence: number
  priority?: number
  rawKey?: string
  rawValue?: string
  extractor: string
  lineNumbers?: number[]
  metadataKey?: string
}

export interface NormalizedPasteInput {
  rawText: string
  lines: string[]
}

export interface ExtractorContext {
  input: NormalizedPasteInput
  evidence: Evidence[]
  fields?: ParsedPasteDraftFields
}

export interface ExtractorResult {
  evidence: Evidence[]
}

export interface Extractor {
  name: string
  extract(context: ExtractorContext): ExtractorResult
}

export interface TypeProfile {
  type: ConfigType
  label: string
  required: Array<keyof ParsedPasteDraftFields>
  score: (input: {
    fields: ParsedPasteDraftFields
    evidence: Evidence[]
    rawText: string
  }) => { score: number; reasons: string[] }
}
