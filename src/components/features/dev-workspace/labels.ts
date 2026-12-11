import { t } from '@/i18n'
import type { ConfigType } from '@/stores/devWorkspace'

export interface ConfigTypeOption {
  value: ConfigType
  label: string
}

export interface WorkspaceFilterOption {
  value: WorkspaceFilterMode
  label: string
}

export interface WorkspaceSortOption {
  value: WorkspaceSortMode
  label: string
}

export type WorkspaceFilterMode = 'all' | 'recent' | 'notes' | 'secrets'
export type WorkspaceSortMode = 'updated' | 'created' | 'name' | 'recent' | 'expiring'

const configTypeValues: ConfigType[] = [
  'website',
  'panel',
  'account',
  'database',
  'server',
  'apikey',
  'aiprovider',
  'platform',
  'devaccess',
]

export function getConfigTypeOptions(): ConfigTypeOption[] {
  return configTypeValues.map((value) => ({ value, label: t(`devWorkspace.configTypes.${value}`) }))
}

export function getWorkspaceFilterOptions(): WorkspaceFilterOption[] {
  return [
    { value: 'all', label: t('devWorkspace.workspaceFilters.all') },
    { value: 'recent', label: t('devWorkspace.workspaceFilters.recent') },
    { value: 'notes', label: t('devWorkspace.workspaceFilters.notes') },
    { value: 'secrets', label: t('devWorkspace.workspaceFilters.secrets') },
  ]
}

export function getWorkspaceSortOptions(): WorkspaceSortOption[] {
  return [
    { value: 'updated', label: t('devWorkspace.nav.sortOptions.updated') },
    { value: 'recent', label: t('devWorkspace.nav.sortOptions.recent') },
    { value: 'name', label: t('devWorkspace.nav.sortOptions.name') },
    { value: 'expiring', label: t('devWorkspace.nav.sortOptions.expiring') },
    { value: 'created', label: t('devWorkspace.nav.sortOptions.created') },
  ]
}

export function getProjectModuleLabels(): Record<ConfigType, string> {
  return Object.fromEntries(
    configTypeValues.map((value) => [value, t(`devWorkspace.configTypes.${value}`)]),
  ) as Record<ConfigType, string>
}

export const getConfigTypeLabel = (type: ConfigType | string) => {
  const key = String(type || '-')
  const translated = t(`devWorkspace.configTypes.${key}`)
  return translated !== `devWorkspace.configTypes.${key}` ? translated : getConfigTypeOptions().find((option) => option.value === type)?.label || String(type || '-')
}
