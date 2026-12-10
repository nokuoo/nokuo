import { accountService } from '@/services/account-service'

export interface AccountBlobListEntry {
  relativePath: string
  size: number
  lastModified: string | null
}

export interface AccountBlobGetResult {
  success: boolean
  base64?: string
  error?: string
}

export interface AccountVaultTransport {
  list(teamId: string, vaultId: string, prefix?: string): Promise<AccountBlobListEntry[]>
  get(teamId: string, vaultId: string, relativePath: string): Promise<AccountBlobGetResult>
  put(teamId: string, vaultId: string, relativePath: string, base64: string): Promise<void>
  delete(teamId: string, vaultId: string, relativePath: string): Promise<void>
}

interface AccountVaultTransportDeps {
  getAccessToken: (force?: boolean) => Promise<string | null>
}

interface ApiShape {
  success?: boolean
  message?: string
  base64?: string
  objects?: AccountBlobListEntry[]
}

const objectsPath = (teamId: string, vaultId: string) =>
  `/api/teams/${encodeURIComponent(teamId)}/vaults/${encodeURIComponent(vaultId)}/storage/objects`

const errorMessage = (data: unknown, status: number) =>
  (data as ApiShape)?.message || `Request failed with status ${status}`

export const createAccountVaultTransport = ({ getAccessToken }: AccountVaultTransportDeps): AccountVaultTransport => {
  const rawRequest = async (path: string, init: RequestInit, token: string | null) => {
    const method = (init.method || 'GET').toUpperCase()
    const response = await fetch(`${accountService.resolveBaseUrl()}${path}`, {
      ...init,
      // Fastify rejects an empty body with a JSON content-type; bodyless writes send '{}'.
      body: init.body ?? (method === 'POST' || method === 'PUT' || method === 'PATCH' ? '{}' : undefined),
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    const data = await response.json().catch(() => ({})) as ApiShape
    return { response, data }
  }

  const SESSION_EXPIRED_MESSAGE = 'Session expired. Please sign in again.'

  // HTTP-level failures resolve with status+data; only network errors throw.
  // On 401 the token is force-refreshed once and the request retried once.
  // Without a usable token the request is not sent at all: an unauthenticated
  // retry only surfaces the server's "Missing authorization header" per file,
  // which hides that the real problem is an expired sign-in.
  const requestWithStatus = async (path: string, init: RequestInit = {}) => {
    const token = await getAccessToken(false)
    if (!token) throw new Error(SESSION_EXPIRED_MESSAGE)
    let result = await rawRequest(path, init, token)
    if (result.response.status === 401) {
      const refreshed = await getAccessToken(true)
      if (!refreshed || refreshed === token) {
        throw new Error(SESSION_EXPIRED_MESSAGE)
      }
      result = await rawRequest(path, init, refreshed)
    }
    return result
  }

  const isFailure = (status: number, data: ApiShape) => status < 200 || status >= 300 || data.success === false

  return {
    async list(teamId, vaultId, prefix) {
      const query = prefix ? `?prefix=${encodeURIComponent(prefix)}` : ''
      const { response, data } = await requestWithStatus(`${objectsPath(teamId, vaultId)}${query}`)
      if (isFailure(response.status, data)) {
        throw new Error(errorMessage(data, response.status))
      }
      return data.objects || []
    },

    async get(teamId, vaultId, relativePath) {
      try {
        const { response, data } = await requestWithStatus(
          `${objectsPath(teamId, vaultId)}?relativePath=${encodeURIComponent(relativePath)}`,
        )
        if (isFailure(response.status, data) || !data.base64) {
          return { success: false, error: errorMessage(data, response.status) }
        }
        return { success: true, base64: data.base64 }
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : String(error) }
      }
    },

    async put(teamId, vaultId, relativePath, base64) {
      const { response, data } = await requestWithStatus(objectsPath(teamId, vaultId), {
        method: 'PUT',
        body: JSON.stringify({ relativePath, base64 }),
      })
      if (isFailure(response.status, data)) {
        throw new Error(errorMessage(data, response.status))
      }
    },

    async delete(teamId, vaultId, relativePath) {
      const { response, data } = await requestWithStatus(
        `${objectsPath(teamId, vaultId)}?relativePath=${encodeURIComponent(relativePath)}`,
        { method: 'DELETE' },
      )
      if (response.status === 404) return
      if (isFailure(response.status, data)) {
        throw new Error(errorMessage(data, response.status))
      }
    },
  }
}
