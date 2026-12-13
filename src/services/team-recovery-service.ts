import _sodium from 'libsodium-wrappers-sumo'
import { teamCryptoService } from '@/services/team-crypto-service'
import type { TeamKeyEnvelopeInput } from '@/types/team-workspace'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const RECOVERY_SEED_BYTES = 32
const CHECKSUM_BYTES = 2

const sha256 = async (data: Uint8Array): Promise<Uint8Array> => {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource)
  return new Uint8Array(digest)
}

const concatBytes = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const contextBytes = (context: string): Uint8Array => new TextEncoder().encode(context)

const base32Encode = (bytes: Uint8Array): string => {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

const base32Decode = (input: string): Uint8Array => {
  let bits = 0
  let value = 0
  const output: number[] = []
  for (const char of input) {
    const index = BASE32_ALPHABET.indexOf(char)
    if (index === -1) throw new Error('Invalid recovery code character')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(output)
}

const checksumOf = async (seed: Uint8Array): Promise<Uint8Array> =>
  (await sha256(concatBytes(contextBytes('nokuo-team-recovery-checksum-v1|'), seed))).slice(0, CHECKSUM_BYTES)

export const formatRecoveryCode = (raw: string): string => {
  const groups = raw.match(/.{1,4}/g) ?? []
  const lines: string[] = []
  for (let i = 0; i < groups.length; i += 6) {
    lines.push(groups.slice(i, i + 6).join('-'))
  }
  return lines.join('\n')
}

export const parseRecoverySeed = async (code: string): Promise<Uint8Array> => {
  const normalized = code.replace(/[^A-Za-z2-7]/g, '').toUpperCase()
  const decoded = base32Decode(normalized)
  const expectedLength = RECOVERY_SEED_BYTES + CHECKSUM_BYTES
  if (decoded.length !== expectedLength) {
    throw new Error('Invalid team recovery code')
  }
  const seed = decoded.slice(0, RECOVERY_SEED_BYTES)
  const checksum = decoded.slice(RECOVERY_SEED_BYTES)
  const expected = await checksumOf(seed)
  if (checksum[0] !== expected[0] || checksum[1] !== expected[1]) {
    throw new Error('Team recovery code checksum mismatch')
  }
  return seed
}

const deriveBoxSeed = async (seed: Uint8Array): Promise<Uint8Array> =>
  sha256(concatBytes(contextBytes('nokuo-team-recovery-box-v1|'), seed))

const deriveSignSeed = async (seed: Uint8Array): Promise<Uint8Array> =>
  sha256(concatBytes(contextBytes('nokuo-team-recovery-sign-v1|'), seed))

export interface RecoveryKeyMaterial {
  seed: Uint8Array
  code: string
  boxPublicKey: string
  signPublicKey: string
  envelope: TeamKeyEnvelopeInput
}

export const recoveryPublicKeysFromSeed = async (seed: Uint8Array) => {
  await teamCryptoService.init()
  const boxPair = teamCryptoService.keyPairFromSeed(await deriveBoxSeed(seed))
  const signPair = teamCryptoService.signKeyPairFromSeed(await deriveSignSeed(seed))
  return {
    boxPublicKey: teamCryptoService.toBase64(boxPair.publicKey),
    signPublicKey: teamCryptoService.toBase64(signPair.publicKey),
    boxPrivateKey: boxPair.privateKey,
    signSecretKey: signPair.secretKey,
  }
}

export const generateRecoveryMaterial = async (teamMasterKey: Uint8Array): Promise<RecoveryKeyMaterial> => {
  await teamCryptoService.init()
  const seed = crypto.getRandomValues(new Uint8Array(RECOVERY_SEED_BYTES))
  const keys = await recoveryPublicKeysFromSeed(seed)
  try {
    const checksum = await checksumOf(seed)
    const code = formatRecoveryCode(base32Encode(concatBytes(seed, checksum)))
    const envelope = await teamCryptoService.sealTeamKey(teamMasterKey, keys.boxPublicKey)
    return {
      seed,
      code,
      boxPublicKey: keys.boxPublicKey,
      signPublicKey: keys.signPublicKey,
      envelope,
    }
  } finally {
    keys.boxPrivateKey.fill(0)
    keys.signSecretKey.fill(0)
  }
}

export const openRecoveryEnvelope = async (
  code: string,
  envelope: TeamKeyEnvelopeInput,
): Promise<{ teamMasterKey: Uint8Array; seed: Uint8Array }> => {
  const seed = await parseRecoverySeed(code)
  const keys = await recoveryPublicKeysFromSeed(seed)
  try {
    const teamMasterKey = await teamCryptoService.openTeamKeyEnvelope(keys.boxPrivateKey, envelope)
    return { teamMasterKey, seed }
  } catch (error) {
    seed.fill(0)
    throw error
  } finally {
    keys.boxPrivateKey.fill(0)
    keys.signSecretKey.fill(0)
  }
}

export const signRecoveryChallenge = async (seed: Uint8Array, nonce: string): Promise<string> => {
  await _sodium.ready
  const keys = await recoveryPublicKeysFromSeed(seed)
  try {
    const signature = _sodium.crypto_sign_detached(nonce, keys.signSecretKey)
    return teamCryptoService.toBase64(signature)
  } finally {
    keys.boxPrivateKey.fill(0)
    keys.signSecretKey.fill(0)
  }
}

export const teamRecoveryService = {
  generateRecoveryMaterial,
  openRecoveryEnvelope,
  signRecoveryChallenge,
  parseRecoverySeed,
  recoveryPublicKeysFromSeed,
  formatRecoveryCode,
}
