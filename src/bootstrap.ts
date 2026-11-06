import { useFilesStore } from './stores/files'
import { useAccountStore } from './stores/account'
import { useSyncStore } from './stores/sync'
import { useTelemetryStore } from './stores/telemetry'
import { useVaultStore } from './stores/vault'

let bootstrapPromise: Promise<void> | null = null

export const bootstrapApp = async () => {
  if (bootstrapPromise) {
    return bootstrapPromise
  }

  bootstrapPromise = (async () => {
    const vaultStore = useVaultStore()
    await vaultStore.init()

    const filesStore = useFilesStore()
    await filesStore.init()

    const accountStore = useAccountStore()
    await accountStore.init()

    const telemetryStore = useTelemetryStore()
    await telemetryStore.init()

    const syncStore = useSyncStore()
    syncStore.init()
  })().catch((error) => {
    bootstrapPromise = null
    throw error
  })

  return bootstrapPromise
}
