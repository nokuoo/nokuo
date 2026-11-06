import { describe, expect, it } from 'vitest'

import { cloneAiProviderBlockData, cloneServiceBlockData } from '../block-clone'
import { cloneCredentialBlockData } from '../block-clone'
import { createDefaultAiProviderBlock } from '@/types/aiProviderBlock'
import { createDefaultCredentialBlock } from '@/types/credentialBlock'
import { createDefaultServiceBlock } from '@/types/serviceBlock'

describe('block clone helpers', () => {
  it('clones service block data without sharing nested references', () => {
    const original = createDefaultServiceBlock()
    original.meta.name = 'Original'
    original.fields.push({
      id: 'field-1',
      kind: 'text',
      label: 'Field',
      value: 'value',
    })

    const cloned = cloneServiceBlockData(original)
    cloned.meta.name = 'Changed'
    cloned.fields[0].value = 'updated'

    expect(original.meta.name).toBe('Original')
    expect(original.fields[0].value).toBe('value')
    expect(cloned).not.toBe(original)
    expect(cloned.fields).not.toBe(original.fields)
  })

  it('clones ai provider block data without sharing nested references', () => {
    const original = createDefaultAiProviderBlock()
    original.meta.name = 'Original'
    original.config.models.push({
      id: 'model-1',
      name: 'gpt-4',
      enabled: true,
    })

    const cloned = cloneAiProviderBlockData(original)
    cloned.meta.name = 'Changed'
    cloned.config.models[0].name = 'gpt-4.1'

    expect(original.meta.name).toBe('Original')
    expect(original.config.models[0].name).toBe('gpt-4')
    expect(cloned).not.toBe(original)
    expect(cloned.config.models).not.toBe(original.config.models)
  })

  it('clones credential block data without sharing nested references', () => {
    const original = createDefaultCredentialBlock()
    original.meta.title = 'Original'
    original.secrets.push({
      id: 'secret-1',
      kind: 'password',
      label: 'Secret',
      encrypted: {
        algorithm: 'XChaCha20-Poly1305',
        nonce: 'nonce',
        ciphertext: 'ciphertext',
      },
      security: {
        masked: false,
        copyable: true,
      },
    })

    const cloned = cloneCredentialBlockData(original)
    cloned.meta.title = 'Changed'
    cloned.secrets[0].label = 'Updated'

    expect(original.meta.title).toBe('Original')
    expect(original.secrets[0].label).toBe('Secret')
    expect(cloned).not.toBe(original)
    expect(cloned.secrets).not.toBe(original.secrets)
  })
})
