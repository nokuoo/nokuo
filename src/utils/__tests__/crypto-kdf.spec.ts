import { describe, expect, it } from 'vitest'
import { UnsupportedVaultKdfError } from '@/services/vault-types'
import { cryptoService } from '../crypto'

// Fixed synthetic envelopes produced by the original Argon2id/XChaCha20 code.
const masterKey = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8='
const password = {
  secret: 'legacy test password',
  salt: '000102030405060708090a0b0c0d0e0f',
  nonce: '000102030405060708090a0b0c0d0e0f1011121314151617',
}
const recovery = {
  secret: 'VAULT-1111-2222-3333-4444',
  salt: '101112131415161718191a1b1c1d1e1f',
  nonce: '101112131415161718191a1b1c1d1e1f2021222324252627',
}

describe('Vault key derivation', () => {
  it.each([
    [3, 64, 'ULzON2rftdtcxhc7vCkbeQ2aCXZ7WDpXwAPkPbMNRacy/Fc1kr+hRuWZSUN1Kwiue6JTijv4M/vZykFH', 'YPStYpoo2ViW3bLljUgFKxEtdG7Cq7uHbGc60O4xQanfhSQcEpSxsDK8JDDfGkFlyjOGpnXHaPdICYt5'],
    [2, 4, 'v99383TsEhsIZkX7aAwGD8FSNZsX5KRmPJrHfAtZTqe6FoZwOpqqR7HEn+b7/GYt9TQ9s9rUvAIelW4p', 'juG8UL7pJVB9BNKJQ5lSWh9GTPhKpbsxPmi9jYcVwJoN2QNr1Qd88FYODgO2pUDzR3/NRZ97+Ee3St4S'],
  ])('opens old password and recovery envelopes with ops=%i and memory=%i MiB', async (opslimit, memoryMiB, passwordCipher, recoveryCipher) => {
    const params = { opslimit, memlimit: memoryMiB * 1024 * 1024 }
    for (const [fixture, ciphertext] of [[password, passwordCipher], [recovery, recoveryCipher]] as const) {
      const { key } = await cryptoService.deriveKey(fixture.secret, fixture.salt, params)
      await expect(cryptoService.decrypt({
        nonce: fixture.nonce,
        ciphertext: Buffer.from(ciphertext, 'base64').toString('hex'),
      }, key)).resolves.toBe(masterKey)
    }
  })

  it.each([
    { opslimit: 11, memlimit: 64 * 1024 * 1024 },
    { opslimit: 3, memlimit: 257 * 1024 * 1024 },
    { opslimit: 0, memlimit: 64 * 1024 * 1024 },
    { opslimit: 3, memlimit: 1 },
    { opslimit: 3.5, memlimit: 64 * 1024 * 1024 },
    { opslimit: 3, memlimit: Number.POSITIVE_INFINITY },
  ])('rejects invalid parameters without changing them (%o)', async (params) => {
    await expect(cryptoService.deriveKey(password.secret, password.salt, params)).rejects.toBeInstanceOf(UnsupportedVaultKdfError)
  })
})
