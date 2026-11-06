import type { AiProviderBlockData } from '@/types/aiProviderBlock'
import type { CredentialBlockData } from '@/types/credentialBlock'
import type { ServiceBlockData } from '@/types/serviceBlock'

const cloneJson = <T>(data: T): T => JSON.parse(JSON.stringify(data)) as T

export const cloneServiceBlockData = (data: ServiceBlockData) => cloneJson(data)

export const cloneAiProviderBlockData = (data: AiProviderBlockData) => cloneJson(data)

export const cloneCredentialBlockData = (data: CredentialBlockData) => cloneJson(data)
