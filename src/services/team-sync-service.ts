import type { RecordsPage } from '@/services/team-workspace-service'

export interface PaginatedSyncResult {
  records: RecordsPage['records']
  headSequence: string
}

/**
 * 按固定截止序号分页拉取（规格 §10.2）：
 * 首轮响应的 headSequence 作为本轮截止值，全部页面处理成功后才推进游标，
 * 中途失败不会产生半同步状态（调用方仅在成功后更新本地游标）。
 */
export const fetchAllPages = async (
  fetchPage: (cursor: string, until?: string) => Promise<RecordsPage>,
): Promise<PaginatedSyncResult> => {
  const records: RecordsPage['records'] = []
  let cursor = '0'
  let headSequence: string | null = null

  for (;;) {
    const page = await fetchPage(cursor, headSequence ?? undefined)
    if (headSequence === null) headSequence = page.headSequence
    records.push(...page.records)
    if (!page.nextCursor) break
    cursor = page.nextCursor
    if (headSequence !== null && BigInt(cursor) >= BigInt(headSequence)) break
  }

  return { records, headSequence: headSequence ?? cursor }
}
