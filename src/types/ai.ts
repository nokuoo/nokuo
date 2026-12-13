import type { EncryptedData } from '@/utils/crypto'

export type AiProviderKind = 'openai' | 'anthropic'

export interface AiProviderPreset {
  id: string
  name: string
  kind: AiProviderKind
  baseUrl: string
  defaultModel: string
  models: string[]
  requiresApiKey: boolean
  isLocal?: boolean
  notes?: string
}

export interface AiProviderProfile {
  id: string
  name: string
  presetId?: string
  kind: AiProviderKind
  baseUrl: string
  model: string
  models: string[]
  temperature?: number
  maxTokens?: number
  requiresApiKey: boolean
  isLocal?: boolean
  createdAt: string
  updatedAt: string
}

export interface AiProviderDraft {
  id?: string
  name: string
  presetId?: string
  kind: AiProviderKind
  baseUrl: string
  model: string
  models?: string[]
  apiKey?: string
  clearApiKey?: boolean
  temperature?: number
  maxTokens?: number
  requiresApiKey?: boolean
  isLocal?: boolean
}

export interface PersistedAiSettings {
  enabled: boolean
  defaultRedaction: boolean
  redactInfrastructure: boolean
  defaultProviderId: string | null
  providers: AiProviderProfile[]
  encryptedApiKeys: Record<string, EncryptedData>
}

export interface AiProbePayload {
  kind: AiProviderKind
  baseUrl: string
  apiKey?: string
  model?: string
  requiresKey: boolean
}

export interface AiCompletePayload {
  kind: AiProviderKind
  baseUrl: string
  apiKey?: string
  model: string
  system: string
  prompt: string
  requiresKey: boolean
  temperature?: number
  maxTokens?: number
}

export interface AiUsage {
  inputTokens?: number | null
  outputTokens?: number | null
}

export interface AiCompleteOutput {
  content: string
  usage?: AiUsage | null
}
