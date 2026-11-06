import { describe, it, expect } from 'vitest'
import { calculateDropPosition } from '../drop-position'

describe('calculateDropPosition', () => {
  // ── 文件节点：只允许 before / after ────────────────────────
  describe('on a file node', () => {
    it('returns "before" when pointer is in top 25%', () => {
      expect(calculateDropPosition(10, 40, false)).toBe('before')
    })

    it('returns "after" when pointer is in bottom 25%', () => {
      expect(calculateDropPosition(35, 40, false)).toBe('after')
    })

    it('returns "after" when pointer is in middle zone (files cannot contain)', () => {
      expect(calculateDropPosition(20, 40, false)).toBe('after')
    })

    it('returns "before" at exact 0%', () => {
      expect(calculateDropPosition(0, 40, false)).toBe('before')
    })

    it('returns "after" at exact 100%', () => {
      expect(calculateDropPosition(40, 40, false)).toBe('after')
    })
  })

  // ── 文件夹节点：允许 before / after / inside ───────────────
  describe('on a folder node', () => {
    it('returns "before" when pointer is in top 25%', () => {
      expect(calculateDropPosition(5, 40, true)).toBe('before')
    })

    it('returns "after" when pointer is in bottom 25%', () => {
      expect(calculateDropPosition(38, 40, true)).toBe('after')
    })

    it('returns "inside" when pointer is in middle 50%', () => {
      expect(calculateDropPosition(20, 40, true)).toBe('inside')
    })

    it('returns "inside" at exact 50%', () => {
      expect(calculateDropPosition(20, 40, true)).toBe('inside')
    })
  })

  // ── 边界情况 ───────────────────────────────────────────────
  describe('edge cases', () => {
    it('returns "after" when height is 0 to avoid division by zero', () => {
      expect(calculateDropPosition(0, 0, false)).toBe('after')
    })

    it('returns "before" at exactly 25% boundary', () => {
      // 10 / 40 = 0.25 → should be "before" (≤ 25%)
      expect(calculateDropPosition(10, 40, true)).toBe('before')
    })

    it('returns "after" at exactly 75% boundary', () => {
      // 30 / 40 = 0.75 → should be "after" (≥ 75%)
      expect(calculateDropPosition(30, 40, true)).toBe('after')
    })
  })
})
