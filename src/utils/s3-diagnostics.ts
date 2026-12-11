import type { S3DiagnosticResult } from '@/platform/host/types'

const FIELD_LABELS: Record<string, string> = {
  endpoint: 'Endpoint',
  region: 'Region',
  accessKeyId: 'Access Key ID',
  secretAccessKey: 'Secret Access Key',
  bucket: 'Bucket Name',
}

export class S3DiagnosticError extends Error {
  detail?: string
  hint?: string
  suspectFields: string[]
  errorCode?: string

  constructor(result: S3DiagnosticResult, fallbackMessage: string) {
    super(result.message || fallbackMessage)
    this.name = 'S3DiagnosticError'
    this.detail = result.detail
    this.hint = result.hint
    this.suspectFields = result.suspectFields || []
    this.errorCode = result.errorCode
  }
}

export const describeSuspectFields = (fields?: string[]) => {
  const values = (fields || [])
    .map((field) => FIELD_LABELS[field] || field)
    .filter(Boolean)

  return values.length > 0 ? values.join('、') : ''
}

export const toS3DiagnosticError = (result: S3DiagnosticResult, fallbackMessage: string) => {
  return new S3DiagnosticError(result, fallbackMessage)
}
