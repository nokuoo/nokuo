import { computed, reactive } from 'vue'
import { host } from '@/platform/host'
import { createLogger } from './logger-service'

export type CriticalOperationKind = 'sync' | 'update'

export interface CriticalOperationProgress {
  current?: number
  total?: number
  detail?: string
  percent?: number
}

export interface CriticalOperation {
  id: number
  kind: CriticalOperationKind
  reason: string
  startedAt: number
  progress?: CriticalOperationProgress
}

const logger = createLogger('CriticalOperation')
const operations = reactive(new Map<number, CriticalOperation>())
let nextOperationId = 1
let nativeUpdateQueue = Promise.resolve()

const activeOperation = computed(() => {
  const values = Array.from(operations.values())
  return values[values.length - 1] ?? null
})

const isActive = computed(() => operations.size > 0)

const publishNativeState = () => {
  const setCriticalOperationActive = host.window?.setCriticalOperationActive
  if (!host.runtime.hasNativeHost || !setCriticalOperationActive) return

  const active = isActive.value
  const reason = activeOperation.value?.reason

  nativeUpdateQueue = nativeUpdateQueue
    .catch(() => {})
    .then(() => setCriticalOperationActive(active, reason))
    .catch((error) => {
      logger.warn('Failed to publish native critical-operation state', error)
    })
}

const releaseOperation = (id: number) => {
  if (!operations.has(id)) return
  operations.delete(id)
  publishNativeState()
}

const updateOperation = (id: number, progress: CriticalOperationProgress) => {
  const operation = operations.get(id)
  if (!operation) return

  operation.progress = {
    ...operation.progress,
    ...progress,
  }
}

export const criticalOperationService = {
  operations,
  activeOperation,
  isActive,

  begin(
    reason: string,
    options: { kind?: CriticalOperationKind; exclusive?: boolean; progress?: CriticalOperationProgress } = {},
  ) {
    if (options.exclusive && operations.size > 0) {
      return null
    }

    const id = nextOperationId++
    operations.set(id, {
      id,
      kind: options.kind ?? 'sync',
      reason,
      startedAt: Date.now(),
      progress: options.progress,
    })
    publishNativeState()

    let released = false
    const release = (() => {
      if (released) return
      released = true
      releaseOperation(id)
    }) as (() => void) & { update: (progress: CriticalOperationProgress) => void }

    release.update = (progress: CriticalOperationProgress) => {
      updateOperation(id, progress)
    }

    return release
  },

  async run<T>(
    reason: string,
    task: () => Promise<T>,
    options: { kind?: CriticalOperationKind; exclusive?: boolean } = {},
  ) {
    const release = this.begin(reason, options)
    if (!release) {
      throw new Error('Another critical operation is already running')
    }

    try {
      return await task()
    } finally {
      release()
    }
  },
}
