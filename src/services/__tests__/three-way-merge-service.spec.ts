import { describe, expect, it } from 'vitest'
import { threeWayMerge } from '../three-way-merge-service'

describe('threeWayMerge', () => {
  it('keeps independent local and remote edits', () => {
    const result = threeWayMerge(
      'title\nbody\nfooter\n',
      'title\nlocal body\nfooter\n',
      'remote title\nbody\nfooter\n',
    )

    expect(result.conflict).toBe(false)
    expect(result.merged).toBe('remote title\nlocal body\nfooter\n')
  })

  it('reports overlapping edits as a conflict', () => {
    const result = threeWayMerge(
      'title\nbody\n',
      'title\nlocal body\n',
      'title\nremote body\n',
    )

    expect(result.conflict).toBe(true)
    expect(result.merged).toBe('title\nlocal body\n')
  })
})
