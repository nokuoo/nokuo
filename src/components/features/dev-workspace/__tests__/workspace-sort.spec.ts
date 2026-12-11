import { describe, expect, it } from 'vitest'
import { normalizeConfigItem } from '../devWorkspaceSchema'
import { sortWorkspaceItems } from '../search'

function makeItem(overrides: Record<string, unknown>) {
  return normalizeConfigItem({
    type: 'database',
    templateId: 'database',
    name: 'item',
    environment: 'production',
    status: 'active',
    tags: [],
    fields: {},
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  })!
}

describe('sortWorkspaceItems', () => {
  const older = makeItem({ id: 'older', name: 'Beta', createdAt: 100, updatedAt: 100 })
  const newer = makeItem({ id: 'newer', name: 'Alpha', createdAt: 300, updatedAt: 300 })
  const expiring = makeItem({ id: 'expiring', name: 'Gamma', createdAt: 200, updatedAt: 200, expiresAt: 500 })

  it('sorts by last update descending by default', () => {
    expect(sortWorkspaceItems([older, newer, expiring], 'updated').map((item) => item.id))
      .toEqual(['newer', 'expiring', 'older'])
  })

  it('sorts by name', () => {
    expect(sortWorkspaceItems([older, newer, expiring], 'name').map((item) => item.id))
      .toEqual(['newer', 'older', 'expiring'])
  })

  it('sorts by creation time descending', () => {
    expect(sortWorkspaceItems([older, newer, expiring], 'created').map((item) => item.id))
      .toEqual(['newer', 'expiring', 'older'])
  })

  it('sorts by recent usage and falls back to last activity', () => {
    const result = sortWorkspaceItems([older, newer, expiring], 'recent', (item) => (
      item.id === 'older' ? 900 : undefined
    ))

    expect(result.map((item) => item.id)).toEqual(['older', 'newer', 'expiring'])
  })

  it('puts expiring items first and never-expiring items last', () => {
    expect(sortWorkspaceItems([older, newer, expiring], 'expiring').map((item) => item.id))
      .toEqual(['expiring', 'older', 'newer'])
  })

  it('does not mutate the input array', () => {
    const input = [older, newer]
    sortWorkspaceItems(input, 'name')

    expect(input.map((item) => item.id)).toEqual(['older', 'newer'])
  })
})
