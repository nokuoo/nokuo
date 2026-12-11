import type { ImportDraft } from '../../types'
import { t } from '@/i18n'
import {
  createPasswordImportDraft,
  createUnsupportedPasswordImportDraft,
  normalizePasswordRecord,
  type PasswordCsvRowContext,
} from './shared'

export function parseBitwardenPasswordCsv(filename: string, records: Array<Record<string, string>>): ImportDraft[] {
  return records.map((record, index) => {
    const context: PasswordCsvRowContext = {
      filename,
      rowNumber: index + 2,
      provider: 'bitwarden',
    }
    const normalized = normalizePasswordRecord(record)
    const typeValue = String(normalized.type || '').toLowerCase()

    if (typeValue && typeValue !== 'login') {
      return createUnsupportedPasswordImportDraft(context, t('devWorkspace.importErrors.bitwardenUnsupported', {
        type: normalized.type || 'unknown',
      }))
    }

    const loginUrl = normalized.loginuri || normalized.url || ''
    const username = normalized.loginusername || normalized.username || ''
    const password = normalized.loginpassword || normalized.password || ''
    const note = [normalized.notes, normalized.fields]
      .filter(Boolean)
      .join('\n')
    const mfaNote = normalized.logintotp || normalized.otpauth || ''
    const systemName = normalized.folder || normalized.category || ''

    if (!loginUrl && !username && !password) {
      return createUnsupportedPasswordImportDraft(context, t('devWorkspace.importErrors.bitwardenMissing'))
    }

    return createPasswordImportDraft(context, {
      name: normalized.name || normalized.title || '',
      loginUrl,
      username,
      password,
      note,
      systemName,
      mfaNote,
      providedFields: [
        'name',
        'loginUrl',
        'username',
        'password',
        ...(systemName ? ['systemName'] : []),
        ...(note ? ['note'] : []),
        ...(mfaNote ? ['mfaNote'] : []),
      ],
    })
  })
}
