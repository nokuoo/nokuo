import type { ImportDraft } from '../../types'
import { t } from '@/i18n'
import {
  createPasswordImportDraft,
  createUnsupportedPasswordImportDraft,
  normalizePasswordRecord,
  type PasswordCsvRowContext,
} from './shared'

export function parseOnePasswordCsv(filename: string, records: Array<Record<string, string>>): ImportDraft[] {
  return records.map((record, index) => {
    const context: PasswordCsvRowContext = {
      filename,
      rowNumber: index + 2,
      provider: '1password',
    }
    const normalized = normalizePasswordRecord(record)
    const loginUrl = normalized.website || normalized.url || ''
    const username = normalized.username || ''
    const password = normalized.password || ''
    const noteParts = [normalized.notes, normalized.tags]
      .filter(Boolean)
    const note = noteParts.join('\n')
    const mfaNote = normalized.onetimepassword || normalized.otpauth || ''

    if (!loginUrl && !username && !password) {
      return createUnsupportedPasswordImportDraft(context, t('devWorkspace.importErrors.onePasswordMissing'))
    }

    return createPasswordImportDraft(context, {
      name: normalized.title || normalized.name || '',
      loginUrl,
      username,
      password,
      note,
      mfaNote,
      providedFields: [
        'name',
        'loginUrl',
        'username',
        'password',
        ...(note ? ['note'] : []),
        ...(mfaNote ? ['mfaNote'] : []),
      ],
    })
  })
}
