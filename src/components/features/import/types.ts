import type { ConfigItem, ConfigType } from '@/stores/devWorkspace'
import type { ConfigCategoryId, TemplateFormType } from '../dev-workspace/templates'
import type { ConfigDraftPayload } from '../dev-workspace/devWorkspaceSchema'

export type ImportSourceKind =
  | 'workspace-package'
  | 'official-template-xlsx'
  | 'official-template-csv'
  | 'password-csv'
  | 'structured-config-file'

export type PasswordCsvProvider = 'chrome' | 'bitwarden' | '1password'

export type ImportResolution = 'create' | 'update' | 'skip'

export type ImportIssueSeverity = 'error' | 'warning'

export type ImportReviewStatus = 'valid' | 'invalid' | 'unsupported'

export interface ImportDraftSource {
  filename: string
  rowNumber?: number
  sheetName?: string
  provider?: PasswordCsvProvider
}

export interface ImportDraft {
  id: string
  sourceKind: ImportSourceKind
  sourceLabel: string
  source: ImportDraftSource
  targetType?: ConfigType
  targetTemplateId?: string
  targetCategoryId?: ConfigCategoryId
  draft: ConfigDraftPayload | null
  providedFields: string[]
  warnings: string[]
  unsupportedReason?: string
}

export interface ImportValidationIssue {
  code: string
  severity: ImportIssueSeverity
  message: string
  field?: string
}

export interface ImportDuplicateMatch {
  kind: 'strong' | 'potential'
  itemId: string
  itemName: string
  message: string
  existingItem: ConfigItem
}

export interface ImportPreviewField {
  key: string
  label: string
  newValue: string
  oldValue?: string
  sensitive: boolean
  changed: boolean
}

export interface ImportReviewItem {
  id: string
  sourceKind: ImportSourceKind
  sourceLabel: string
  source: ImportDraftSource
  draft: ConfigDraftPayload | null
  targetType?: ConfigType
  targetTemplateId?: string
  providedFields: string[]
  issues: ImportValidationIssue[]
  duplicate?: ImportDuplicateMatch
  previewFields: ImportPreviewField[]
  status: ImportReviewStatus
  resolution: ImportResolution | null
  targetItemId: string | null
  summary: string
}

export interface ImportExecutionSummary {
  created: number
  updated: number
  skipped: number
}

export interface TemplateColumnDefinition {
  key: string
  label: string
  zhLabel?: string
  required?: boolean
}

export interface TemplateSheetDefinition {
  templateId: string
  categoryId: ConfigCategoryId
  type: TemplateFormType
  fileSlug: string
  legacySheetNames?: string[]
  label: string
  columns: TemplateColumnDefinition[]
  sampleRows: Array<Record<string, string | number>>
}
