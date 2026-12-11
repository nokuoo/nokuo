import type { HostKind } from './types'

export const hasTauriHost = () => {
  if (typeof window === 'undefined') return false

  const runtimeWindow = window as typeof window & {
    __TAURI__?: unknown
    __TAURI_INTERNALS__?: unknown
  }

  return !!runtimeWindow.__TAURI__ || !!runtimeWindow.__TAURI_INTERNALS__
}

export const detectHostKind = (): HostKind => {
  if (hasTauriHost()) {
    return 'tauri'
  }

  return 'browser'
}
