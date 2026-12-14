import type { AiCompleteOutput, AiCompletePayload, AiProviderProfile } from '@/types/ai'

let aiDemoMode = false

export const DEMO_AI_PROVIDER: AiProviderProfile = {
  id: 'demo-preview-ollama',
  name: 'Ollama (Demo)',
  presetId: 'ollama',
  kind: 'openai',
  baseUrl: 'http://127.0.0.1:11434/v1',
  model: 'qwen2.5:14b (demo)',
  models: ['qwen2.5:14b (demo)'],
  requiresApiKey: false,
  isLocal: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

export function setAiDemoMode(enabled: boolean) {
  aiDemoMode = enabled
}

export function isAiDemoMode(): boolean {
  return aiDemoMode
}

export function buildDemoAiReply(input: AiCompletePayload): string {
  const prompt = `${input.system}\n${input.prompt}`
  const isZh = /[\u4e00-\u9fa5]/.test(input.prompt) || /[\u4e00-\u9fa5]/.test(input.system)

  if (/\.env|dotenv|环境变量|placeholder|占位/i.test(prompt)) {
    return isZh
      ? [
          '根据当前引用的配置已生成脱敏 `.env` 模板（密钥字段已保留占位符）：',
          '',
          '```dotenv',
          'DB_HOST=10.20.4.18',
          'DB_PORT=5432',
          'DB_NAME=nokuo_prod',
          'DB_USER=app_rw',
          'DB_PASSWORD={{DB_PASSWORD}}',
          'REDIS_HOST=10.20.4.25',
          'REDIS_PORT=6379',
          'REDIS_PASSWORD={{REDIS_PASSWORD}}',
          '```',
          '',
          '> 提示：当前为文档交互预览，回复由本地演示逻辑生成；桌面端支持接入 Ollama 或自己的远程模型。',
        ].join('\n')
      : [
          'Drafted a redacted `.env` template from the referenced config (secret fields kept as placeholders):',
          '',
          '```dotenv',
          'DB_HOST=10.20.4.18',
          'DB_PORT=5432',
          'DB_NAME=nokuo_prod',
          'DB_USER=app_rw',
          'DB_PASSWORD={{DB_PASSWORD}}',
          'REDIS_HOST=10.20.4.25',
          'REDIS_PORT=6379',
          'REDIS_PASSWORD={{REDIS_PASSWORD}}',
          '```',
          '',
          '> Note: Running in interactive preview mode with simulated responses. Connect Ollama or your own provider in the desktop app.',
        ].join('\n')
  }

  if (/nginx|docker|compose|部署|template|模板/i.test(prompt)) {
    return isZh
      ? [
          '已结合项目配置生成部署片段，敏感凭据以占位符保留：',
          '',
          '```yaml',
          'services:',
          '  api:',
          '    image: ghcr.io/nokuoo/api:latest',
          '    environment:',
          '      DATABASE_URL: postgres://app_rw:{{DB_PASSWORD}}@10.20.4.18:5432/nokuo_prod',
          '      REDIS_URL: redis://:{{REDIS_PASSWORD}}@10.20.4.25:6379/0',
          '```',
        ].join('\n')
      : [
          'Generated a deployment snippet from the referenced configs with credential placeholders:',
          '',
          '```yaml',
          'services:',
          '  api:',
          '    image: ghcr.io/nokuoo/api:latest',
          '    environment:',
          '      DATABASE_URL: postgres://app_rw:{{DB_PASSWORD}}@10.20.4.18:5432/nokuo_prod',
          '      REDIS_URL: redis://:{{REDIS_PASSWORD}}@10.20.4.25:6379/0',
          '```',
        ].join('\n')
  }

  if (/handoff|交接|diff|差异|对齐|check|对比/i.test(prompt)) {
    return isZh
      ? [
          '### 跨环境核对与交接清单',
          '',
          '1. **已核对连接信息**：主库、缓存地址与端口在当前项目中已完整记录。',
          '2. **待确认凭据**：`DB_PASSWORD`、`REDIS_PASSWORD` 请从加密 Vault 中单独复制。',
          '3. **上线前检查**：确认目标环境安全组放行 `5432` 与 `6379` 端口。',
        ].join('\n')
      : [
          '### Cross-Environment & Handoff Checklist',
          '',
          '1. **Verified endpoints**: Database and Redis hosts/ports are present in the current project.',
          '2. **Secrets to fill**: Retrieve `DB_PASSWORD` and `REDIS_PASSWORD` from the encrypted vault before rollout.',
          '3. **Pre-flight check**: Confirm security-group rules allow traffic on ports `5432` and `6379`.',
        ].join('\n')
  }

  return isZh
    ? [
        '已读取当前项目中的脱敏配置上下文。你可以尝试：',
        '- 输入 `@` 引用一条数据库、Redis 或域名配置',
        '- 输入 `/` 选择 `.env`、Docker 或交接清单模板',
        '- 或直接提问，例如：「生成 .env 模板，凭据留空待填」',
      ].join('\n')
    : [
        'Loaded the redacted project config context. Try:',
        '- Type `@` to reference a database, Redis, or domain entry',
        '- Type `/` to pick an `.env`, Docker, or handoff template',
        '- Or ask directly, e.g. "Draft an .env template with credential placeholders"',
      ].join('\n')
}

export function createDemoAiStream(
  input: AiCompletePayload,
  onDelta?: (delta: string) => void,
) {
  const fullText = buildDemoAiReply(input)
  const chunks = fullText.match(/[\s\S]{1,12}/g) ?? [fullText]
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const promise = new Promise<AiCompleteOutput>((resolve) => {
    let index = 0
    let emitted = ''

    const step = () => {
      if (cancelled) {
        resolve({
          content: emitted,
          usage: { inputTokens: 120, outputTokens: emitted.length },
        })
        return
      }

      if (index >= chunks.length) {
        resolve({
          content: fullText,
          usage: { inputTokens: 120, outputTokens: fullText.length },
        })
        return
      }

      const chunk = chunks[index++]
      emitted += chunk
      onDelta?.(chunk)
      timer = setTimeout(step, 16)
    }

    timer = setTimeout(step, 30)
  })

  return {
    streamId: `demo-${Date.now()}`,
    promise,
    cancel: async () => {
      cancelled = true
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    },
  }
}
