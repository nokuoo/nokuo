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

  it('does not hang when both sides insert different lines at the same point', () => {
    const result = threeWayMerge('a\nb\n', 'a\nL\nb\n', 'a\nR\nb\n')

    expect(result.conflict).toBe(true)
    expect(result.merged).toBe('a\nL\nb\n')
  })

  it('merges identical insertions at the same point once', () => {
    const result = threeWayMerge(
      'a\nb\nc\nd\ne\n',
      'a\nb\nX\nc\nd\nE\n',
      'A\nb\nX\nc\nd\ne\n',
    )

    expect(result.conflict).toBe(false)
    expect(result.merged).toBe('A\nb\nX\nc\nd\nE\n')
  })

  it('does not resurrect base lines covered by an overlapping hunk', () => {
    const result = threeWayMerge(
      '0\n1\n2\n3\n4\n5\n6\n7\n',
      'A\n2\n3\n4\nB\n7\n',
      '0\nA\nB\n6\n7\n',
    )

    expect(result.conflict).toBe(false)
    expect(result.merged).toBe('A\nB\n7\n')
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
