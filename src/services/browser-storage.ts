const isBrowserStorageAvailable = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined'

const parseJson = <T>(key: string, raw: string | null): T | null => {
  if (!raw) return null

  try {
    return JSON.parse(raw) as T
  } catch (error) {
    console.error(`[browserStorage] Failed to parse "${key}"`, error)
    return null
  }
}

interface BrowserStorage {
  getString(key: string): string | null
  setString(key: string, value: string): void
  remove(key: string): void
  getJson<T>(key: string): T | null
  getStringWithFallback(key: string, legacyKey: string): string | null
  getJsonWithFallback<T>(key: string, legacyKey: string): T | null
  setJson(key: string, value: unknown): void
}

export const browserStorage: BrowserStorage = {
  getString(key: string) {
    if (!isBrowserStorageAvailable()) return null
    return localStorage.getItem(key)
  },

  setString(key: string, value: string) {
    if (!isBrowserStorageAvailable()) return
    localStorage.setItem(key, value)
  },

  remove(key: string) {
    if (!isBrowserStorageAvailable()) return
    localStorage.removeItem(key)
  },

  getJson<T>(key: string): T | null {
    return parseJson<T>(key, this.getString(key))
  },

  getStringWithFallback(key: string, legacyKey: string) {
    const value = this.getString(key)
    if (value !== null) return value

    const legacyValue = this.getString(legacyKey)
    if (legacyValue !== null) {
      this.setString(key, legacyValue)
    }

    return legacyValue
  },

  getJsonWithFallback<T>(key: string, legacyKey: string): T | null {
    const value = parseJson<T>(key, this.getString(key))
    if (value !== null) return value

    const legacyValue = parseJson<T>(legacyKey, this.getString(legacyKey))
    if (legacyValue !== null) {
      this.setJson(key, legacyValue)
    }

    return legacyValue
  },

  setJson(key: string, value: unknown) {
    this.setString(key, JSON.stringify(value))
  },
}
