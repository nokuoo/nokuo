import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAccountVaultTransport } from '@/services/account-vault-transport'

const TEAM_ID = 'team-1'
const VAULT_ID = 'vault-1'

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

interface FakeServerState {
  blobs: Map<string, string>
  validToken: string
  currentToken: string
  refreshedToken: string
}

const installFakeServer = (state: FakeServerState) => {
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = new URL(String((input as { url?: string })?.url || input))
    const headers = (init?.headers || {}) as Record<string, string>
    if (headers.Authorization !== `Bearer ${state.validToken}`) {
      return jsonResponse({ success: false, message: 'Unauthorized' }, 401)
    }

    const relativePath = url.searchParams.get('relativePath') || ''
    const key = `${TEAM_ID}/${VAULT_ID}/${relativePath}`

    if (init?.method === 'PUT') {
      const payload = JSON.parse(String(init.body || '{}')) as { relativePath: string; base64: string }
      state.blobs.set(`${TEAM_ID}/${VAULT_ID}/${payload.relativePath}`, payload.base64)
      return jsonResponse({ success: true, size: payload.base64.length })
    }

    if (init?.method === 'DELETE') {
      if (!state.blobs.has(key)) return jsonResponse({ success: false, message: 'Blob not found' }, 404)
      state.blobs.delete(key)
      return jsonResponse({ success: true })
    }

    if (relativePath) {
      const base64 = state.blobs.get(key)
      if (!base64) return jsonResponse({ success: false, message: 'Blob not found' }, 404)
      return jsonResponse({ success: true, base64, size: base64.length, lastModified: null })
    }

    const prefix = url.searchParams.get('prefix') || ''
    const objects = Array.from(state.blobs.entries())
      .filter(([blobKey]) => blobKey.startsWith(`${TEAM_ID}/${VAULT_ID}/`))
      .map(([blobKey, base64]) => blobKey.slice(`${TEAM_ID}/${VAULT_ID}/`.length))
      .filter((path) => !prefix || path.startsWith(prefix))
      .map((path) => ({ relativePath: path, size: 1, lastModified: null }))
    return jsonResponse({ success: true, objects })
  })
  vi.spyOn(globalThis, 'fetch').mockImplementation(fetchMock as typeof fetch)
  return fetchMock
}

const buildTransport = (state: FakeServerState) => createAccountVaultTransport({
  getAccessToken: vi.fn(async (force = false) => (force ? state.refreshedToken : state.currentToken)),
})

describe('account vault transport', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('round-trips blobs through PUT, GET and DELETE', async () => {
    const state: FakeServerState = {
      blobs: new Map(),
      validToken: 'token-good',
      currentToken: 'token-good',
      refreshedToken: 'token-good',
    }
    installFakeServer(state)
    const transport = buildTransport(state)

    await transport.put(TEAM_ID, VAULT_ID, 'docs/d_1.enc', Buffer.from('hello').toString('base64'))

    const fetched = await transport.get(TEAM_ID, VAULT_ID, 'docs/d_1.enc')
    expect(fetched.success).toBe(true)
    expect(Buffer.from(fetched.base64 || '', 'base64').toString()).toBe('hello')

    const listed = await transport.list(TEAM_ID, VAULT_ID)
    expect(listed.map((entry) => entry.relativePath)).toEqual(['docs/d_1.enc'])

    await transport.delete(TEAM_ID, VAULT_ID, 'docs/d_1.enc')
    const afterDelete = await transport.get(TEAM_ID, VAULT_ID, 'docs/d_1.enc')
    expect(afterDelete.success).toBe(false)
  })

  it('refreshes the token once after a 401 and retries', async () => {
    const state: FakeServerState = {
      blobs: new Map([[`${TEAM_ID}/${VAULT_ID}/manifest.enc`, Buffer.from('data').toString('base64')]]),
      validToken: 'token-good',
      currentToken: 'token-stale',
      refreshedToken: 'token-good',
    }
    installFakeServer(state)
    const transport = buildTransport(state)

    const fetched = await transport.get(TEAM_ID, VAULT_ID, 'manifest.enc')
    expect(fetched.success).toBe(true)
    expect(Buffer.from(fetched.base64 || '', 'base64').toString()).toBe('data')
  })

  it('throws when the refreshed token is still rejected', async () => {
    const state: FakeServerState = {
      blobs: new Map(),
      validToken: 'token-good',
      currentToken: 'token-stale',
      refreshedToken: 'token-also-bad',
    }
    installFakeServer(state)
    const transport = buildTransport(state)

    await expect(transport.put(TEAM_ID, VAULT_ID, 'x.enc', 'eA==')).rejects.toThrow('Unauthorized')
  })

  it('maps a missing GET to success:false and a missing DELETE to a resolve', async () => {
    const state: FakeServerState = {
      blobs: new Map(),
      validToken: 'token-good',
      currentToken: 'token-good',
      refreshedToken: 'token-good',
    }
    installFakeServer(state)
    const transport = buildTransport(state)

    const fetched = await transport.get(TEAM_ID, VAULT_ID, 'missing.enc')
    expect(fetched.success).toBe(false)
    await expect(transport.delete(TEAM_ID, VAULT_ID, 'missing.enc')).resolves.toBeUndefined()
  })
})
