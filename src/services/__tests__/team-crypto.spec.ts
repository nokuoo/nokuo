import { describe, expect, it } from 'vitest'
import { teamCryptoService } from '../team-crypto-service'
import {
  formatRecoveryCode,
  generateRecoveryMaterial,
  openRecoveryEnvelope,
  parseRecoverySeed,
  recoveryPublicKeysFromSeed,
  signRecoveryChallenge,
} from '../team-recovery-service'

const fakeMasterKey = () => new Uint8Array(32).fill(9)

describe('team member key derivation', () => {
  it('derives the same keypair for the same account, team and personal vault key', async () => {
    const first = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-1')
    const second = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-1')
    expect(second.publicKey).toBe(first.publicKey)
    expect(second.keyFingerprint).toBe(first.keyFingerprint)
  })

  it('derives different keypairs for different teams and produces a grouped fingerprint', async () => {
    const first = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-1')
    const other = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-2')
    expect(other.publicKey).not.toBe(first.publicKey)
    expect(first.keyFingerprint).toMatch(/^[0-9A-F]{4}( - [0-9A-F]{4})+$/)
  })
})

describe('team key envelopes', () => {
  it('seals the team master key to a member public key and opens it with the member private key', async () => {
    const member = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-1')
    const teamKey = await teamCryptoService.generateTeamMasterKey()
    const envelope = await teamCryptoService.sealTeamKey(teamKey, member.publicKey)
    const opened = await teamCryptoService.openTeamKeyEnvelope(member.privateKey, envelope)
    expect(Array.from(opened)).toEqual(Array.from(teamKey))
  })

  it('fails to open an envelope with the wrong member private key', async () => {
    const member = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-1')
    const stranger = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-2', 'team-1')
    const envelope = await teamCryptoService.sealTeamKey(await teamCryptoService.generateTeamMasterKey(), member.publicKey)
    await expect(teamCryptoService.openTeamKeyEnvelope(stranger.privateKey, envelope)).rejects.toThrow()
  })

  it('rejects unsupported envelope algorithms and truncated payloads', async () => {
    const member = await teamCryptoService.createMemberKeyPair(fakeMasterKey(), 'account-1', 'team-1')
    const envelope = await teamCryptoService.sealTeamKey(await teamCryptoService.generateTeamMasterKey(), member.publicKey)
    await expect(teamCryptoService.openTeamKeyEnvelope(member.privateKey, { ...envelope, algorithm: 'unknown-v0' })).rejects.toThrow()
    await expect(teamCryptoService.openTeamKeyEnvelope(member.privateKey, { ...envelope, ciphertext: 'AAAA' })).rejects.toThrow()
  })
})

describe('team record encryption', () => {
  const context = {
    teamId: 'team-1',
    vaultId: 'shared-1',
    recordId: 'record-1',
    kind: 'config' as const,
    projectId: 'project-1',
    revision: 2,
    keyVersion: 1,
  }

  it('round-trips a record and never stores plaintext fields in the ciphertext', async () => {
    const teamKey = await teamCryptoService.generateTeamMasterKey()
    const encrypted = await teamCryptoService.encryptRecord(teamKey, context, { name: '生产 MySQL', password: 's3cret' })
    expect(encrypted.ciphertext).not.toContain('s3cret')
    const decrypted = await teamCryptoService.decryptRecord<{ name: string; password: string }>(teamKey, context, encrypted)
    expect(decrypted).toEqual({ name: '生产 MySQL', password: 's3cret' })
  })

  it('binds ciphertext to record context through AAD', async () => {
    const teamKey = await teamCryptoService.generateTeamMasterKey()
    const encrypted = await teamCryptoService.encryptRecord(teamKey, context, { value: 1 })
    await expect(teamCryptoService.decryptRecord(teamKey, { ...context, recordId: 'record-2' }, encrypted)).rejects.toThrow()
    await expect(teamCryptoService.decryptRecord(teamKey, { ...context, revision: 3 }, encrypted)).rejects.toThrow()
    await expect(teamCryptoService.decryptRecord(teamKey, { ...context, projectId: null }, encrypted)).rejects.toThrow()
  })
})

describe('recovery challenge signature interop', () => {
  it('signs with libsodium and verifies with Node crypto Ed25519 (server algorithm)', async () => {
    const { createPublicKey, verify } = await import('node:crypto')
    const seed = crypto.getRandomValues(new Uint8Array(32))
    const keys = await recoveryPublicKeysFromSeed(seed)
    const nonce = 'test-nonce-for-challenge'
    const signatureB64 = await signRecoveryChallenge(seed, nonce)

    const rawPublicKey = Buffer.from(keys.signPublicKey, 'base64')
    expect(rawPublicKey.length).toBe(32)
    const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), rawPublicKey])
    const publicKey = createPublicKey({ key: der, format: 'der', type: 'spki' })
    expect(verify(null, Buffer.from(nonce, 'utf8'), publicKey, Buffer.from(signatureB64, 'base64'))).toBe(true)
    expect(verify(null, Buffer.from('other-nonce', 'utf8'), publicKey, Buffer.from(signatureB64, 'base64'))).toBe(false)
  })
})

describe('team recovery code', () => {
  it('generates a formatted code that opens the recovery envelope', async () => {
    const teamKey = await teamCryptoService.generateTeamMasterKey()
    const material = await generateRecoveryMaterial(teamKey)
    expect(material.code).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4})*(-[A-Z2-7]{3})?(\n[A-Z2-7]{4}(-[A-Z2-7]{4})*(-[A-Z2-7]{3})?)*$/)
    const opened = await openRecoveryEnvelope(material.code, material.envelope)
    expect(Array.from(opened.teamMasterKey)).toEqual(Array.from(teamKey))
  })

  it('rejects a corrupted recovery code by checksum', async () => {
    const seed = crypto.getRandomValues(new Uint8Array(32))
    const { parseRecoverySeed: parse } = await import('../team-recovery-service')
    const good = formatRecoveryCode('A'.repeat(10))
    void good
    // 用真实生成物验证：篡改最后一个字符应被校验和拒绝
    const teamKey = await teamCryptoService.generateTeamMasterKey()
    const material = await generateRecoveryMaterial(teamKey)
    const tampered = material.code.replace(/A|B|C|D|E|F|G|H/, (char) => (char === 'A' ? 'B' : 'A'))
    await expect(parse(tampered)).rejects.toThrow()
    await expect(parseRecoverySeed(material.code)).resolves.toEqual(expect.any(Uint8Array))
    void seed
  })
})
