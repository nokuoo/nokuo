import {
  buildConfigPayload,
  type ConfigDraftPayload,
} from '../../../dev-workspace/devWorkspaceSchema'
import { t } from '@/i18n'
import type {
  ImportDraft,
  PasswordCsvProvider,
} from '../../types'
import {
  createImportId,
  getUrlHostFromText,
  normalizeImportKey,
  normalizeImportText,
} from '../../utils'

export interface PasswordCsvRowContext {
  filename: string
  rowNumber: number
  provider: PasswordCsvProvider
}

export interface PasswordCsvItemInput {
  name?: string
  loginUrl?: string
  username?: string
  password?: string
  note?: string
  systemName?: string
  mfaNote?: string
  providedFields: string[]
}

export function normalizePasswordRecord(record: Record<string, string>) {
  return Object.entries(record).reduce<Record<string, string>>((acc, [key, value]) => {
    acc[normalizeImportKey(key)] = normalizeImportText(value)
    return acc
  }, {})
}

export function createPasswordImportDraft(
  context: PasswordCsvRowContext,
  input: PasswordCsvItemInput,
): ImportDraft {
  const label = t('devWorkspace.importShared.rowLabel', {
    filename: context.filename,
    rowNumber: context.rowNumber,
  })
  const draft = buildConfigPayload({
    type: 'account',
    templateId: 'login-account',
    categoryId: 'credentials',
    name: input.name || input.systemName || getUrlHostFromText(input.loginUrl || '') || t('devWorkspace.importErrors.importedAccount'),
    accountType: 'custom',
    loginUrl: input.loginUrl || '',
    username: input.username || '',
    password: input.password || '',
    systemName: input.systemName || '',
    note: input.note || '',
    mfaNote: input.mfaNote || '',
    relatedDocIds: [],
  }) as ConfigDraftPayload

  return {
    id: createImportId('password', `${context.provider}:${context.filename}:${context.rowNumber}`),
    sourceKind: 'password-csv',
    sourceLabel: label,
    source: {
      filename: context.filename,
      rowNumber: context.rowNumber,
      provider: context.provider,
    },
    targetType: 'account',
    targetTemplateId: 'login-account',
    targetCategoryId: 'credentials',
    draft,
    providedFields: input.providedFields,
    warnings: [],
  }
}

export function createUnsupportedPasswordImportDraft(
  context: PasswordCsvRowContext,
  reason: string,
): ImportDraft {
  const label = t('devWorkspace.importShared.rowLabel', {
    filename: context.filename,
    rowNumber: context.rowNumber,
  })
  return {
    id: createImportId('password', `${context.provider}:${context.filename}:${context.rowNumber}`),
    sourceKind: 'password-csv',
    sourceLabel: label,
    source: {
      filename: context.filename,
      rowNumber: context.rowNumber,
      provider: context.provider,
    },
    draft: null,
    targetType: 'account',
    targetTemplateId: 'login-account',
    targetCategoryId: 'credentials',
    providedFields: [],
    warnings: [],
    unsupportedReason: reason,
  }
}
