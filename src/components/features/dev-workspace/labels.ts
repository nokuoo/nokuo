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

export type WorkspaceFilterMode = 'all' | 'recent' | 'notes' | 'secrets'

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
