import type { AiProviderPreset } from '@/types/ai'

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-3-5-haiku-latest',
    models: ['claude-3-5-haiku-latest', 'claude-sonnet-4-0'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'qwen',
    name: '通义千问 (Qwen)',
    kind: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'moonshot',
    name: 'Moonshot (Kimi)',
    kind: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    kind: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-plus',
    models: ['glm-4-plus', 'glm-4-air', 'glm-4-flash'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    kind: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    models: ['Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-haiku'],
    requiresApiKey: true,
    isLocal: false,
  },
  {
    id: 'ollama',
    name: 'Ollama (本地)',
    kind: 'openai',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    models: ['qwen2.5:7b', 'llama3.2'],
    requiresApiKey: false,
    isLocal: true,
  },
  {
    id: 'lmstudio',
    name: 'LM Studio (本地)',
    kind: 'openai',
    baseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: 'local-model',
    models: ['local-model'],
    requiresApiKey: false,
    isLocal: true,
  },
  {
    id: 'magpie',
    name: 'Magpie 网关 (本地)',
    kind: 'openai',
    baseUrl: 'http://127.0.0.1:3425/v1',
    defaultModel: '',
    models: [],
    requiresApiKey: false,
    isLocal: true,
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容',
    kind: 'openai',
    baseUrl: '',
    defaultModel: '',
    models: [],
    requiresApiKey: true,
    isLocal: false,
  },
]

export function findAiProviderPreset(presetId?: string | null): AiProviderPreset | undefined {
  if (!presetId) return undefined
  return AI_PROVIDER_PRESETS.find((preset) => preset.id === presetId)
}

export function isLocalBaseUrl(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl.trim())
    const host = parsed.hostname.toLowerCase()
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local')
    )
  } catch {
    return false
  }
}
