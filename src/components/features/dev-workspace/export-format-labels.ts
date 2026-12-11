import { t } from '@/i18n'

const exportFormatPrefixMap: Record<string, string> = {
  database: 'DB',
  server: 'SSH',
  apikey: 'API',
  aiprovider: 'AI',
  website: 'WEBSITE',
  panel: 'PANEL',
  account: 'ACCOUNT',
  platform: 'PLATFORM',
  devaccess: 'DEV',
}

export function getExportFormatPrefix(type: string) {
  return exportFormatPrefixMap[type] || 'CONFIG'
}

export function getExportFormatTypeLabel(type: string) {
  return t(`devWorkspace.exportFormatLabels.${type}`)
}

export function getExportFormatTypeLabels(): Record<string, string> {
  return {
    database: t('devWorkspace.exportFormatLabels.database'),
    server: t('devWorkspace.exportFormatLabels.server'),
    apikey: t('devWorkspace.exportFormatLabels.apikey'),
    aiprovider: t('devWorkspace.exportFormatLabels.aiprovider'),
    website: t('devWorkspace.exportFormatLabels.website'),
    panel: t('devWorkspace.exportFormatLabels.panel'),
    account: t('devWorkspace.exportFormatLabels.account'),
    platform: t('devWorkspace.exportFormatLabels.platform'),
    devaccess: t('devWorkspace.exportFormatLabels.devaccess'),
  }
}
