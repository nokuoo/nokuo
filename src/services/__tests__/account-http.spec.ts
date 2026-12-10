import { afterEach, describe, expect, it, vi } from 'vitest'
import { teamService } from '@/services/team-service'
import { accountService } from '@/services/account-service'

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

const installFetch = () => {
  const calls: { url: string; init?: RequestInit }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: unknown, init?: RequestInit) => {
    calls.push({ url: String((input as { url?: string })?.url || input), init })
    return jsonResponse({ success: true })
  })
  return calls
}

afterEach(() => vi.restoreAllMocks())

describe('json content-type empty body guard', () => {
  it('sends {} for bodyless POST (personal team ensure)', async () => {
    const calls = installFetch()
    await teamService.ensurePersonalTeam('token')
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toContain('/api/teams/personal/ensure')
    expect(calls[0].init?.method).toBe('POST')
    expect(calls[0].init?.body).toBe('{}')
  })

  it('keeps payload bodies untouched', async () => {
    const calls = installFetch()
    await teamService.createTeam('token', { name: 'A' })
    expect(calls[0].init?.body).toBe(JSON.stringify({ name: 'A' }))
  })

  it('does not add a body to GET', async () => {
    const calls = installFetch()
    await teamService.listTeams('token')
    expect(calls[0].init?.body).toBeUndefined()
  })

  it('sends {} for bodyless POST in accountService (cancel subscription)', async () => {
    const calls = installFetch()
    await accountService.cancelSubscription('token')
    expect(calls[0].init?.method).toBe('POST')
    expect(calls[0].init?.body).toBe('{}')
  })
})
