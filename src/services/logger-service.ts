import { host } from '@/platform/host'

type LogLevel = 'info' | 'warn' | 'error'

const formatMessage = (scope: string, message: string) => `[${scope}] ${message}`

const formatDebugMessage = (scope: string, message: string, args: unknown[]) => {
  const parts = [formatMessage(scope, message)]

  for (const arg of args) {
    if (arg instanceof Error) {
      parts.push(arg.stack || arg.message)
      continue
    }

    if (typeof arg === 'string') {
      parts.push(arg)
      continue
    }

    try {
      parts.push(JSON.stringify(arg))
    } catch {
      parts.push(String(arg))
    }
  }

  return parts.join(' ')
}

const writeLog = (level: LogLevel, scope: string, message: string, ...args: unknown[]) => {
  const formatted = formatMessage(scope, message)

  if (level === 'error') {
    console.error(formatted, ...args)
    return
  }

  if (level === 'warn') {
    console.warn(formatted, ...args)
    return
  }

  console.log(formatted, ...args)

  if (host.runtime.hasNativeHost) {
    void host.debug?.log(formatDebugMessage(scope, message, args))
  }
}

export const createLogger = (scope: string) => ({
  info(message: string, ...args: unknown[]) {
    writeLog('info', scope, message, ...args)
  },

  warn(message: string, ...args: unknown[]) {
    writeLog('warn', scope, message, ...args)
  },

  error(message: string, ...args: unknown[]) {
    writeLog('error', scope, message, ...args)
  },
})
