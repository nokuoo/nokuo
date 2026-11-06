import { t } from '@/i18n'

export interface LinkBlockData {
  url: string;
  title: string;
  description?: string;
  icon?: string;
}

export const createDefaultLinkBlock = (): LinkBlockData => ({
  url: '',
  title: t('templates.newLink'),
  icon: '🔗'
});
