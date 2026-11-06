export interface ServiceBlockData {
  id: string;
  type: 'service';
  meta: {
    name: string;
    category?: string; // payment | cloud | server | custom
    environment?: 'prod' | 'staging' | 'dev';
    icon?: string;
    tags?: string[];
    createdAt: number;
    updatedAt: number;
  };
  fields: FieldItem[];
  secrets: SecretItem[];
  note?: string; // Markdown content
}

export interface FieldItem {
  id: string;
  kind: 'text' | 'ip' | 'domain' | 'number' | 'select';
  label: string;
  value: string;
  meta?: {
    placeholder?: string;
    description?: string;
    validation?: string; // regex
    options?: string[]; // for select
  };
}

export interface SecretItem {
  id: string;
  kind: 'password' | 'apiKey' | 'token' | 'sshKey' | 'custom';
  label: string;
  encrypted: {
    algorithm: 'XChaCha20-Poly1305';
    nonce: string; // hex
    ciphertext: string; // hex
    salt?: string; // hex (if using unique salt per secret, though usually block-level salt is enough if key is derived once)
  };
  security: {
    masked: boolean;
    copyable: boolean;
    revealTimeout?: number; // seconds
  };
  meta?: {
    expiresAt?: number;
    rotationHint?: string;
  };
  // Temporary field for templates to provide initial values
  // This should be removed after the block is initialized and encrypted
  pendingValue?: string;
}

import { t } from '../i18n'

// Helper to create a default empty block
export const createDefaultServiceBlock = (): ServiceBlockData => ({
  id: crypto.randomUUID(),
  type: 'service',
  meta: {
    name: t('templates.newService'),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    icon: '📦'
  },
  fields: [],
  secrets: []
});
