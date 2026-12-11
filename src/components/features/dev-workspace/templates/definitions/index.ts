import type { ConfigTemplateDefinition } from '../types'
import { getProjectEntryTemplates } from './project-entry'
import { getCredentialsTemplates } from './credentials'
import { getInfrastructureTemplates } from './infrastructure'
import { getExternalServicesTemplates } from './external-services'
import { getDeliveryTemplates } from './delivery'
export { getCloudProviders, getPaymentProviders, getMessagingProviders, getSocialProviders, getMonitoringProviders } from './providers'

export function getBuiltinTemplateGroups() {
  return {
    projectEntryTemplates: getProjectEntryTemplates(),
    credentialsTemplates: getCredentialsTemplates(),
    infrastructureTemplates: getInfrastructureTemplates(),
    externalServicesTemplates: getExternalServicesTemplates(),
    deliveryTemplates: getDeliveryTemplates(),
  } as const
}

export function getBuiltinConfigTemplates(): ConfigTemplateDefinition[] {
  const groups = getBuiltinTemplateGroups()
  return [
    ...groups.projectEntryTemplates,
    ...groups.credentialsTemplates,
    ...groups.infrastructureTemplates,
    ...groups.externalServicesTemplates,
    ...groups.deliveryTemplates,
  ]
}
