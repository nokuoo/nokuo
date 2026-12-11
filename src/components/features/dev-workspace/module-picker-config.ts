import { GitBranch, Globe, KeyRound, Puzzle, Server } from 'lucide-vue-next'
import { t } from '@/i18n'
import type { ConfigCategoryId } from './templates'

export function getModulePickerTexts() {
  return {
    searchPlaceholder: t('devWorkspace.modulePicker.searchPlaceholder'),
    dialogTitle: t('devWorkspace.modulePicker.dialogTitle'),
    quickAccessSectionTitle: t('devWorkspace.modulePicker.quickAccessSectionTitle'),
    emptyResult: t('devWorkspace.modulePicker.emptyResult'),
    allCategoryLabel: t('devWorkspace.modulePicker.allCategoryLabel'),
    customTemplateEntry: t('devWorkspace.modulePicker.customTemplateEntry'),
    categoryLabel: t('devWorkspace.modulePicker.categoryLabel'),
  }
}

export const MODULE_PICKER_COMMON_TEMPLATE_IDS = [
  'database',
  'server',
  'project-website',
  'login-account',
  'access-credential',
  'ai-provider',
  'git-repository',
  'payment',
]

export const MODULE_PICKER_CATEGORY_ICONS: Record<ConfigCategoryId, typeof Globe> = {
  'project-entry': Globe,
  credentials: KeyRound,
  infrastructure: Server,
  'external-services': Puzzle,
  delivery: GitBranch,
}
