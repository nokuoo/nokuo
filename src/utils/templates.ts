import { ServiceBlockData, createDefaultServiceBlock } from '../types/serviceBlock'
import { CredentialBlockData, createDefaultCredentialBlock } from '../types/credentialBlock'
import { AiProviderBlockData, createDefaultAiProviderBlock } from '../types/aiProviderBlock'
import { t } from '../i18n'

export const SERVICE_TEMPLATES: Record<string, () => ServiceBlockData> = {
  database: () => {
    const block = createDefaultServiceBlock();
    block.meta.name = t('templates.database.name');
    block.meta.category = 'database';
    block.meta.icon = '🗄️';
    block.fields = [
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.database.host'), value: 'localhost' },
      { id: crypto.randomUUID(), kind: 'number', label: t('templates.database.port'), value: '5432' },
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.database.dbName'), value: '' },
    ];
    block.secrets = [
      { 
        id: crypto.randomUUID(), 
        kind: 'password', 
        label: t('templates.database.password'), 
        encrypted: { algorithm: 'XChaCha20-Poly1305', nonce: '', ciphertext: '' }, 
        security: { masked: true, copyable: true, revealTimeout: 30 },
        pendingValue: '' // User needs to fill this, but we provide the slot
      }
    ];
    return block;
  },
  server: () => {
    const block = createDefaultServiceBlock();
    block.meta.name = t('templates.server.name');
    block.meta.category = 'server';
    block.meta.icon = '🖥️';
    block.fields = [
      { id: crypto.randomUUID(), kind: 'ip', label: t('templates.server.ip'), value: '' },
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.server.hostname'), value: '' },
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.server.os'), value: 'Ubuntu 22.04' },
    ];
    block.secrets = [
      { 
        id: crypto.randomUUID(), 
        kind: 'sshKey', 
        label: t('templates.server.sshKey'), 
        encrypted: { algorithm: 'XChaCha20-Poly1305', nonce: '', ciphertext: '' },
        security: { masked: true, copyable: true, revealTimeout: 60 },
        pendingValue: ''
      }
    ];
    return block;
  },
  api: () => {
    const block = createDefaultServiceBlock();
    block.meta.name = t('templates.api.name');
    block.meta.category = 'cloud';
    block.meta.icon = '☁️';
    block.fields = [
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.api.endpoint'), value: 'https://api.example.com/v1' },
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.api.docUrl'), value: '' },
    ];
    block.secrets = [
      { 
        id: crypto.randomUUID(), 
        kind: 'apiKey', 
        label: t('templates.api.apiKey'), 
        encrypted: { algorithm: 'XChaCha20-Poly1305', nonce: '', ciphertext: '' },
        security: { masked: true, copyable: true },
        pendingValue: ''
      }
    ];
    return block;
  }
};

export const CREDENTIAL_TEMPLATES: Record<string, () => CredentialBlockData> = {
  aws: () => {
    const block = createDefaultCredentialBlock();
    block.meta.title = t('templates.aws.title');
    block.meta.icon = '🟧';
    block.fields = [
      { id: crypto.randomUUID(), kind: 'text', label: t('templates.aws.region'), value: 'us-east-1' },
    ];
    block.secrets = [
      { 
        id: crypto.randomUUID(), 
        kind: 'apiKey', 
        label: t('templates.aws.accessKeyId'), 
        encrypted: { algorithm: 'XChaCha20-Poly1305', nonce: '', ciphertext: '' },
        security: { masked: false, copyable: true },
        pendingValue: ''
      },
      { 
        id: crypto.randomUUID(), 
        kind: 'token', 
        label: t('templates.aws.secretAccessKey'), 
        encrypted: { algorithm: 'XChaCha20-Poly1305', nonce: '', ciphertext: '' },
        security: { masked: true, copyable: true },
        pendingValue: ''
      }
    ];
    return block;
  }
};

export const AI_PROVIDER_TEMPLATES: Record<string, () => AiProviderBlockData> = {
  openai: () => {
    const block = createDefaultAiProviderBlock();
    block.meta.name = 'OpenAI';
    block.meta.provider = 'openai';
    block.meta.icon = '🟢';
    block.config.baseUrl = 'https://api.openai.com/v1';
    block.config.models = [
      { id: crypto.randomUUID(), name: 'gpt-4o', enabled: true },
      { id: crypto.randomUUID(), name: 'gpt-4o-mini', enabled: true },
      { id: crypto.randomUUID(), name: 'gpt-4-turbo', enabled: false },
    ];
    return block;
  },
  gemini: () => {
    const block = createDefaultAiProviderBlock();
    block.meta.name = 'Google Gemini';
    block.meta.provider = 'gemini';
    block.meta.icon = '🔵';
    block.config.baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
    block.config.models = [
      { id: crypto.randomUUID(), name: 'gemini-1.5-pro', enabled: true },
      { id: crypto.randomUUID(), name: 'gemini-1.5-flash', enabled: true },
    ];
    return block;
  },
  anthropic: () => {
    const block = createDefaultAiProviderBlock();
    block.meta.name = 'Anthropic Claude';
    block.meta.provider = 'anthropic';
    block.meta.icon = '🟠';
    block.config.baseUrl = 'https://api.anthropic.com/v1';
    block.config.models = [
      { id: crypto.randomUUID(), name: 'claude-3-5-sonnet', enabled: true },
      { id: crypto.randomUUID(), name: 'claude-3-haiku', enabled: true },
    ];
    return block;
  },
  custom: () => {
    const block = createDefaultAiProviderBlock();
    block.meta.name = '自定义 AI';
    block.meta.provider = 'custom';
    block.meta.icon = '🤖';
    return block;
  }
};
