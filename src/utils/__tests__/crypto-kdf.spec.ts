import { describe, expect, it } from 'vitest'
import {
  clampKdfParams,
  MAX_KDF_MEMLIMIT_BYTES,
  MAX_KDF_OPSLIMIT,
  MIN_KDF_MEMLIMIT_BYTES,
} from '../crypto'

describe('clampKdfParams', () => {
  it('passes legitimate vault parameters through unchanged', () => {
    expect(clampKdfParams(3, 64 * 1024 * 1024)).toEqual({ opslimit: 3, memlimit: 64 * 1024 * 1024 })
  })

  it('caps absurd work factors from a hostile vault config', () => {
    expect(clampKdfParams(1_000_000, 64 * 1024 * 1024 * 1024)).toEqual({
      opslimit: MAX_KDF_OPSLIMIT,
      memlimit: MAX_KDF_MEMLIMIT_BYTES,
    })
  })

  it('floors degenerate values', () => {
    expect(clampKdfParams(0, 1)).toEqual({
      opslimit: 1,
      memlimit: MIN_KDF_MEMLIMIT_BYTES,
    })
    expect(clampKdfParams(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({
      opslimit: 1,
      memlimit: MIN_KDF_MEMLIMIT_BYTES,
    })
  })
})
