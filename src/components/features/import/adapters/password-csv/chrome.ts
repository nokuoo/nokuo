import type { ImportDraft } from '../../types'
import { t } from '@/i18n'
import {
  createPasswordImportDraft,
  createUnsupportedPasswordImportDraft,
  normalizePasswordRecord,
  type PasswordCsvRowContext,
} from './shared'

export function parseChromePasswordCsv(filename: string, records: Array<Record<string, string>>): ImportDraft[] {
  return records.map((record, index) => {
    const context: PasswordCsvRowContext = {
      filename,
      rowNumber: index + 2,
      provider: 'chrome',
    }
    const normalized = normalizePasswordRecord(record)
    const loginUrl = normalized.url || normalized.link || ''
    const username = normalized.username || ''
    const password = normalized.password || ''
    const note = normalized.notes || normalized.note || ''

    if (!loginUrl && !username && !password) {
      return createUnsupportedPasswordImportDraft(context, t('devWorkspace.importErrors.chromePasswordMissing'))
    }

    return createPasswordImportDraft(context, {
      name: normalized.name || normalized.title || '',
      loginUrl,
      username,
      password,
      note,
      providedFields: ['name', 'loginUrl', 'username', 'password', ...(note ? ['note'] : [])],
    })
  })
}
