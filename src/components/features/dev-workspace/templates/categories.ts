import type { ConfigCategoryDefinition } from './types'
import { t } from '@/i18n'

const categoryOrder: Array<{ id: ConfigCategoryDefinition['id']; order: number }> = [
  { id: 'project-entry', order: 10 },
  { id: 'credentials', order: 20 },
  { id: 'infrastructure', order: 30 },
  { id: 'external-services', order: 40 },
  { id: 'delivery', order: 50 },
]

export function getConfigCategories(): ConfigCategoryDefinition[] {
  return categoryOrder.map(({ id, order }) => ({
    id,
    order,
    name: t(`devWorkspace.templateCategories.${id === 'external-services' ? 'externalServices' : id === 'project-entry' ? 'projectEntry' : id}.name`),
    description: t(`devWorkspace.templateCategories.${id === 'external-services' ? 'externalServices' : id === 'project-entry' ? 'projectEntry' : id}.description`),
  }))
}
