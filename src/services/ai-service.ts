import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { host } from '@/platform/host'
import { buildDemoAiReply, createDemoAiStream, isAiDemoMode } from '@/services/ai-demo'
import type { AiCompleteOutput, AiCompletePayload, AiProbePayload } from '@/types/ai'

export interface AiStreamEventPayload {
  streamId: string
  kind: 'delta' | 'done' | 'error'
  delta?: string | null
  content?: string | null
  usage?: AiCompleteOutput['usage']
  error?: string | null
}

export interface AiStreamHandle {
  streamId: string
  promise: Promise<AiCompleteOutput>
  cancel: () => Promise<void>
}

function ensureNativeHost() {
  if (!host.runtime.hasNativeHost) {
    throw new Error('AI_NATIVE_HOST_REQUIRED')
  }
}

export const aiService = {
  isSupported(): boolean {
    return host.runtime.hasNativeHost || isAiDemoMode()
  },

  async listModels(input: AiProbePayload): Promise<string[]> {
    ensureNativeHost()
    return invoke<string[]>('ai_list_models', { input })
  },

  async testProvider(input: AiProbePayload): Promise<string> {
    ensureNativeHost()
    return invoke<string>('ai_test_provider', { input })
  },

  async complete(input: AiCompletePayload): Promise<AiCompleteOutput> {
    if (!host.runtime.hasNativeHost && isAiDemoMode()) {
      const content = buildDemoAiReply(input)
      return { content, usage: { inputTokens: 120, outputTokens: content.length } }
    }
    ensureNativeHost()
    return invoke<AiCompleteOutput>('ai_complete', { input })
  },

  completeStream(
    input: AiCompletePayload,
    handlers: { onDelta?: (delta: string) => void } = {},
  ): AiStreamHandle {
    if (!host.runtime.hasNativeHost && isAiDemoMode()) {
      return createDemoAiStream(input, handlers.onDelta)
    }
    ensureNativeHost()
    const streamId = crypto.randomUUID()
    let unlisten: UnlistenFn | null = null

    const promise = (async () => {
      try {
        unlisten = await listen<AiStreamEventPayload>('ai-stream', (event) => {
          const payload = event.payload
          if (!payload || payload.streamId !== streamId) return
          if (payload.kind === 'delta' && payload.delta) {
            handlers.onDelta?.(payload.delta)
          }
        })
        return await invoke<AiCompleteOutput>('ai_complete_stream', {
          input: {
            streamId,
            ...input,
          },
        })
      } finally {
        if (unlisten) {
          unlisten()
          unlisten = null
        }
      }
    })()

    return {
      streamId,
      promise,
      cancel: async () => {
        try {
          await invoke('ai_cancel_stream', { streamId })
        } catch {
          // ignore if stream already closed
        }
      },
    }
  },
}
