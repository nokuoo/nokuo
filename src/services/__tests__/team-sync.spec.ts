import { describe, expect, it } from 'vitest'
import { fetchAllPages } from '../team-sync-service'
import type { RecordsPage } from '../team-workspace-service'
import type { TeamWorkspaceRecord } from '@/types/team-workspace'

const record = (sequence: number): TeamWorkspaceRecord => ({
  recordId: `record-${sequence}`,
  kind: 'config',
  projectId: null,
  ciphertext: 'cipher',
  nonce: 'nonce',
  keyVersion: 1,
  revision: 1,
  changeSequence: String(sequence),
  createdById: 'user-1',
  updatedById: 'user-1',
  deleted: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

describe('fetchAllPages', () => {
  it('pages until the fixed head sequence and returns all records in order', async () => {
    const pages: Record<string, RecordsPage> = {
      '0': { records: [record(1), record(2)], nextCursor: '2', headSequence: '5', keyVersion: 1 },
      '2': { records: [record(3), record(4)], nextCursor: '4', headSequence: '5', keyVersion: 1 },
      '4': { records: [record(5)], nextCursor: null, headSequence: '5', keyVersion: 1 },
    }
    const seenCursors: Array<{ cursor: string; until?: string }> = []
    const result = await fetchAllPages(async (cursor, until) => {
      seenCursors.push({ cursor, until })
      return pages[cursor]
    })
    expect(result.records.map((item) => item.changeSequence)).toEqual(['1', '2', '3', '4', '5'])
    expect(result.headSequence).toBe('5')
    expect(seenCursors).toEqual([
      { cursor: '0', until: undefined },
      { cursor: '2', until: '5' },
      { cursor: '4', until: '5' },
    ])
  })

  it('does not advance when a page fails', async () => {
    await expect(fetchAllPages(async (cursor) => {
      if (cursor === '0') {
        return { records: [record(1)], nextCursor: '1', headSequence: '3', keyVersion: 1 } satisfies RecordsPage
      }
      throw new Error('offline')
    })).rejects.toThrow('offline')
  })
})
