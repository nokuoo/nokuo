import {
  detectCsvDelimiter,
  normalizeImportKey,
  parseCsvRows,
  rowsToRecords,
} from '../../utils'
import { t } from '@/i18n'
import type { ImportDraft, PasswordCsvProvider } from '../../types'
import { parseBitwardenPasswordCsv } from './bitwarden'
import { parseChromePasswordCsv } from './chrome'
import { parseOnePasswordCsv } from './onepassword'

export async function parsePasswordCsvFile(file: File, provider?: PasswordCsvProvider | null) {
  const content = await file.text()
  return parsePasswordCsvText(file.name, content, provider || detectPasswordCsvProvider(content))
}

export function detectPasswordCsvProvider(content: string): PasswordCsvProvider | null {
  const records = rowsToRecords(parseCsvRows(content, detectCsvDelimiter(content)))
  const headers = Object.keys(records[0] || {}).map(normalizeImportKey)

  if (headers.includes('type') && headers.includes('loginuri') && headers.includes('loginusername')) {
    return 'bitwarden'
  }

  if (headers.includes('name') && headers.includes('url') && headers.includes('username') && headers.includes('password')) {
    return 'chrome'
  }

  if (headers.includes('title') && headers.includes('username') && headers.includes('password') && (headers.includes('website') || headers.includes('url'))) {
    return '1password'
  }

  return null
}

export function parsePasswordCsvText(
  filename: string,
  content: string,
  provider: PasswordCsvProvider | null,
): ImportDraft[] {
  const detectedProvider = provider || detectPasswordCsvProvider(content)
  if (!detectedProvider) {
    throw new Error(t('devWorkspace.importErrors.passwordCsvSourceNotRecognized'))
  }

  const records = rowsToRecords(parseCsvRows(content, detectCsvDelimiter(content)))

  switch (detectedProvider) {
    case 'chrome':
      return parseChromePasswordCsv(filename, records)
    case 'bitwarden':
      return parseBitwardenPasswordCsv(filename, records)
    case '1password':
      return parseOnePasswordCsv(filename, records)
    default:
      return []
  }
}
