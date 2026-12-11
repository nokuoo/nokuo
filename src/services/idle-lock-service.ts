interface IdleLockServiceOptions {
  autoLockDuration: number
  isUnlocked: boolean
  onLock: () => void
}

export const createIdleLockService = () => {
  let idleTimer: number | null = null

  const clear = () => {
    if (!idleTimer) return
    window.clearTimeout(idleTimer)
    idleTimer = null
  }

  const reset = ({ autoLockDuration, isUnlocked, onLock }: IdleLockServiceOptions) => {
    clear()

    if (autoLockDuration <= 0 || !isUnlocked) return

    idleTimer = window.setTimeout(() => {
      onLock()
    }, autoLockDuration * 1000)
  }

  return {
    clear,
    reset,
  }
}
