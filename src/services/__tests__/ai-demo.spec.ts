import { describe, expect, it } from 'vitest'
import { aiService } from '../ai-service'
import { buildDemoAiReply, setAiDemoMode } from '../ai-demo'

describe('ai-demo', () => {
  it('generates redacted dotenv and checklist replies', () => {
    const envReply = buildDemoAiReply({
      kind: 'openai',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'demo',
      requiresKey: false,
      system: 'Nokuo assistant',
      prompt: '生成 .env 模板，凭据留空待填',
    })
    expect(envReply).toContain('DB_PASSWORD={{DB_PASSWORD}}')

    const handoffReply = buildDemoAiReply({
      kind: 'openai',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'demo',
      requiresKey: false,
      system: 'Nokuo assistant',
      prompt: 'Write a handoff checklist',
    })
    expect(handoffReply).toContain('Checklist')
  })

  it('streams demo replies via aiService when demo mode is active', async () => {
    setAiDemoMode(true)
    expect(aiService.isSupported()).toBe(true)

    const deltas: string[] = []
    const handle = aiService.completeStream(
      {
        kind: 'openai',
        baseUrl: 'http://127.0.0.1:11434/v1',
        model: 'demo',
        requiresKey: false,
        system: 'Nokuo assistant',
        prompt: '生成 .env 模板',
      },
      { onDelta: (delta) => deltas.push(delta) },
    )

    const result = await handle.promise
    expect(result.content).toContain('DB_PASSWORD={{DB_PASSWORD}}')
    expect(deltas.join('')).toBe(result.content)
    setAiDemoMode(false)
  })
})
