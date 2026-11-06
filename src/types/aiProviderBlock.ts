export interface AiModel {
  id: string;
  name: string;
  enabled: boolean;
}

export interface AiProviderBlockData {
  id: string;
  type: 'aiProvider';
  meta: {
    name: string;
    provider?: string; // openai | gemini | anthropic | custom
    icon?: string;
    createdAt: number;
    updatedAt: number;
  };
  config: {
    baseUrl: string;
    models: AiModel[];
  };
  secrets: {
    apiKey: {
      encrypted: {
        algorithm: 'XChaCha20-Poly1305';
        nonce: string;
        ciphertext: string;
      };
      pendingValue?: string;
    };
  };
}

export const createDefaultAiProviderBlock = (): AiProviderBlockData => ({
  id: crypto.randomUUID(),
  type: 'aiProvider',
  meta: {
    name: 'AI Provider',
    provider: 'custom',
    icon: '🤖',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  config: {
    baseUrl: '',
    models: [],
  },
  secrets: {
    apiKey: {
      encrypted: {
        algorithm: 'XChaCha20-Poly1305',
        nonce: '',
        ciphertext: '',
      },
      pendingValue: '',
    },
  },
});
