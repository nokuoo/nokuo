/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEBUG_MODE: string
  readonly VITE_BROWSER_ONLY?: string
  readonly VITE_ACCOUNT_API_BASE_URL?: string
  readonly VITE_ANALYTICS_BASE_URL?: string
  readonly VITE_ENABLE_AUTO_UPDATE_CHECK?: string
  // more env variables...
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
