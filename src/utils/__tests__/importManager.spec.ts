import { describe, expect, it } from 'vitest'
import { importManager, type ImportStats } from '../importManager'

const createStats = (): ImportStats => ({
  processed: 0,
  unsupported: new Set(),
  images: 0,
  toggles: 0,
  databases: 0,
  errors: 0,
})

describe('importManager', () => {
  it('does not import raw HTML as executable or active document nodes', () => {
    const normalized = importManager.normalize(
      '<img src=x onerror=alert(1)><script>alert(2)</script><iframe src="javascript:alert(3)"></iframe>',
      createStats(),
    )
    const json = JSON.parse(normalized)
    const serialized = JSON.stringify(json)

    expect(serialized).not.toContain('"type":"image"')
    expect(serialized).not.toContain('"type":"iframe"')
    expect(serialized).not.toContain('"type":"script"')
    expect(serialized).toContain('<img src=x onerror=alert(1)>')
  })
})
