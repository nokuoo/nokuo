export function normalizeImportText(value: unknown) {
  return String(value ?? '').trim()
}

export function normalizeImportKey(value: string) {
  return normalizeImportText(value).toLowerCase().replace(/[\s_.\-\/()]+/g, '')
}

export function isNonEmptyRecord(record: Record<string, unknown>) {
  return Object.values(record).some((value) => normalizeImportText(value))
}

export function parseRelatedDocIds(value: unknown) {
  const text = normalizeImportText(value)
  if (!text) return [] as string[]
  return Array.from(
    new Set(
      text
        .split(/[,\n;|]+/g)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  )
}

export function parseCsvRows(text: string, delimiter: ',' | ';' = ',') {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (!inQuotes && char === delimiter) {
      row.push(cell.trim())
      cell = ''
      continue
    }

    if (!inQuotes && (char === '\n' || char === '\r')) {
      if (char === '\r' && next === '\n') index += 1
      row.push(cell.trim())
      if (row.some((value) => value !== '')) rows.push(row)
      row = []
      cell = ''
      continue
    }

    cell += char
  }

  row.push(cell.trim())
  if (row.some((value) => value !== '')) rows.push(row)
  return rows
}

export function detectCsvDelimiter(text: string) {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) || ''
  const candidates = [
    { delimiter: ',' as const, count: (firstLine.match(/,/g) || []).length },
    { delimiter: ';' as const, count: (firstLine.match(/;/g) || []).length },
  ]
  return candidates.sort((left, right) => right.count - left.count)[0].delimiter
}

export function rowsToRecords(rows: string[][]) {
  const [headerRow, ...valueRows] = rows
  if (!headerRow || valueRows.length === 0) return [] as Array<Record<string, string>>

  const headers = headerRow.map((value, index) => normalizeImportText(value || `field_${index + 1}`))
  return valueRows
    .map((row) => headers.reduce<Record<string, string>>((record, header, index) => {
      record[header] = normalizeImportText(row[index])
      return record
    }, {}))
    .filter(isNonEmptyRecord)
}

export function getUrlHostFromText(value: string) {
  const text = normalizeImportText(value)
  if (!text) return ''
  try {
    const url = new URL(text.includes('://') ? text : `https://${text}`)
    return url.hostname || ''
  } catch {
    return ''
  }
}

export function createImportId(prefix: string, sourceLabel: string) {
  return `${prefix}:${sourceLabel}`
}
