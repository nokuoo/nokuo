import { describe, expect, it } from 'vitest'
import { buildConfigPayload } from '../normalization'
import { buildConfigDraftFromParsedPaste, parsePasteRecognition } from '../paste-recognition'

const PRIVATE_KEY = `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACBhZGFtYWRhbWFkYW1hZGFtYWRhbWFkYWRhbWFkYWRhbWFkYQAAAJg=
-----END OPENSSH PRIVATE KEY-----`

function payloadFor(text: string) {
  const recognition = parsePasteRecognition(text)
  expect(recognition).not.toBeNull()
  const draft = buildConfigDraftFromParsedPaste(recognition!)
  const payload = buildConfigPayload(draft)
  expect(payload).toBeDefined()
  return payload!
}

describe('paste recognition → config payload', () => {
  it('keeps key auth instead of falling back to the template default', () => {
    const payload = payloadFor(PRIVATE_KEY)

    expect(payload.type).toBe('server')
    expect(payload.fields.authType).toBe('key')
    expect(payload.fields.privateKey).toContain('BEGIN OPENSSH PRIVATE KEY')
    expect(payload.fields.serverType).toBe('ssh')
  })

  it('keeps recognized values that overlap with template defaults', () => {
    const payload = payloadFor('postgres://admin:s3cret-pass@db.internal:5432/orders')

    expect(payload.type).toBe('database')
    expect(payload.fields.dbType).toBe('postgresql')
    expect(payload.fields.host).toBe('db.internal')
    expect(payload.fields.port).toBe(5432)
    expect(payload.fields.database).toBe('orders')
  })

  it('never leaves stale defaults in the draft fields', () => {
    const recognition = parsePasteRecognition(PRIVATE_KEY)!
    const draft = buildConfigDraftFromParsedPaste(recognition)

    expect(draft.fields).toEqual({})
    expect(draft.authType).toBe('key')
  })
})
