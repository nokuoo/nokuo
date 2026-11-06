import { t } from '@/i18n'
import { FieldItem, SecretItem } from './serviceBlock';

export interface CredentialBlockData {
  id: string;
  type: 'credential';
  meta: {
    title: string;
    icon?: string;
    createdAt: number;
    updatedAt: number;
  };
  fields: FieldItem[];
  secrets: SecretItem[];
}

export const createDefaultCredentialBlock = (): CredentialBlockData => ({
  id: crypto.randomUUID(),
  type: 'credential',
  meta: {
    title: t('templates.newCredential'),
    icon: '🔑',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  fields: [],
  secrets: [],
});
