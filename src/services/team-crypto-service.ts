import _sodium from 'libsodium-wrappers-sumo'
import type { TeamKeyEnvelopeInput, TeamRecordEnvelope, TeamRecordKind } from '@/types/team-workspace'

export const TEAM_ENVELOPE_ALGORITHM = 'crypto_box_easy+ephemeral-v1'
export const TEAM_CRYPTO_PROTOCOL_VERSION = 1

export interface TeamRecordCryptoContext {
  teamId: string
  vaultId: string
  recordId: string
  kind: TeamRecordKind
  projectId: string | null
  revision: number
  keyVersion: number
}

export interface MemberKeyPair {
  publicKey: string
  privateKey: Uint8Array
  keyFingerprint: string
}

class TeamCryptoServiceImpl {
  private sodium: typeof _sodium | null = null
  private readyPromise: Promise<void>

  constructor() {
    this.readyPromise = _sodium.ready.then(() => {
      this.sodium = _sodium
    })
  }

  async init() {
    await this.readyPromise
    if (!this.sodium) throw new Error('Libsodium failed to load')
  }

  private get sodiumInstance() {
    if (!this.sodium) throw new Error('Libsodium failed to load')
    return this.sodium
  }

  toBase64(bytes: Uint8Array): string {
    return this.sodiumInstance.to_base64(bytes, this.sodiumInstance.base64_variants.ORIGINAL)
  }

  fromBase64(value: string): Uint8Array {
    return this.sodiumInstance.from_base64(value, this.sodiumInstance.base64_variants.ORIGINAL)
  }

  private generichash(context: string, key: Uint8Array, outLength = 32): Uint8Array {
    const sodium = this.sodiumInstance
    return sodium.crypto_generichash(outLength, context, key)
  }

  /** 从个人 Vault Master Key 确定性派生成员密钥种子（同账号同 Vault 多设备一致） */
  async deriveMemberSeed(masterKey: Uint8Array, accountId: string, teamId: string): Promise<Uint8Array> {
    await this.init()
    return this.generichash(`nokuo-team-member-v1|${accountId}|${teamId}`, masterKey)
  }

  keyPairFromSeed(seed: Uint8Array): { publicKey: Uint8Array; privateKey: Uint8Array } {
    const sodium = this.sodiumInstance
    const pair = sodium.crypto_box_seed_keypair(seed)
    return { publicKey: pair.publicKey, privateKey: pair.privateKey }
  }

  signKeyPairFromSeed(seed: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array } {
    const sodium = this.sodiumInstance
    const pair = sodium.crypto_sign_seed_keypair(seed) as unknown as {
      publicKey: Uint8Array
      privateKey: Uint8Array
    }
    // libsodium-wrappers-sumo 0.7.x 运行时返回 privateKey（类型声明为 secretKey）
    return { publicKey: pair.publicKey, secretKey: pair.privateKey }
  }

  fingerprintOfPublicKey(publicKey: Uint8Array): string {
    const sodium = this.sodiumInstance
    const hash = sodium.crypto_generichash(12, publicKey)
    const hex = sodium.to_hex(hash).toUpperCase()
    return hex.match(/.{1,4}/g)?.join(' - ') ?? hex
  }

  async createMemberKeyPair(masterKey: Uint8Array, accountId: string, teamId: string): Promise<MemberKeyPair> {
    await this.init()
    const seed = await this.deriveMemberSeed(masterKey, accountId, teamId)
    const pair = this.keyPairFromSeed(seed)
    return {
      publicKey: this.toBase64(pair.publicKey),
      privateKey: pair.privateKey,
      keyFingerprint: this.fingerprintOfPublicKey(pair.publicKey),
    }
  }

  async generateTeamMasterKey(): Promise<Uint8Array> {
    await this.init()
    return this.sodiumInstance.randombytes_buf(32)
  }

  /** 公钥信封：临时密钥对 + crypto_box_easy，密文前缀为临时公钥 */
  async sealTeamKey(teamMasterKey: Uint8Array, recipientPublicKeyB64: string): Promise<TeamKeyEnvelopeInput> {
    await this.init()
    const sodium = this.sodiumInstance
    const recipientPublicKey = this.fromBase64(recipientPublicKeyB64)
    const ephemeral = sodium.crypto_box_keypair()
    try {
      const nonce = sodium.randombytes_buf(sodium.crypto_box_NONCEBYTES)
      const boxed = sodium.crypto_box_easy(teamMasterKey, nonce, recipientPublicKey, ephemeral.privateKey)
      const payload = new Uint8Array(ephemeral.publicKey.length + boxed.length)
      payload.set(ephemeral.publicKey, 0)
      payload.set(boxed, ephemeral.publicKey.length)
      return {
        algorithm: TEAM_ENVELOPE_ALGORITHM,
        ciphertext: this.toBase64(payload),
        nonce: this.toBase64(nonce),
      }
    } finally {
      ephemeral.privateKey.fill(0)
    }
  }

  async openTeamKeyEnvelope(memberPrivateKey: Uint8Array, envelope: TeamKeyEnvelopeInput): Promise<Uint8Array> {
    await this.init()
    const sodium = this.sodiumInstance
    if (envelope.algorithm !== TEAM_ENVELOPE_ALGORITHM) {
      throw new Error(`Unsupported team key envelope algorithm: ${envelope.algorithm}`)
    }
    const payload = this.fromBase64(envelope.ciphertext)
    if (payload.length <= sodium.crypto_box_PUBLICKEYBYTES) {
      throw new Error('Invalid team key envelope payload')
    }
    const ephemeralPublicKey = payload.slice(0, sodium.crypto_box_PUBLICKEYBYTES)
    const boxed = payload.slice(sodium.crypto_box_PUBLICKEYBYTES)
    const nonce = this.fromBase64(envelope.nonce)
    return sodium.crypto_box_open_easy(boxed, nonce, ephemeralPublicKey, memberPrivateKey)
  }

  recordContext(ctx: TeamRecordCryptoContext): string {
    return [
      'nokuo-team-record-v1',
      `v${TEAM_CRYPTO_PROTOCOL_VERSION}`,
      ctx.teamId,
      ctx.vaultId,
      ctx.recordId,
      ctx.kind,
      ctx.projectId ?? '',
      String(ctx.revision),
      String(ctx.keyVersion),
    ].join('|')
  }

  private recordSubKey(teamMasterKey: Uint8Array, ctx: TeamRecordCryptoContext): Uint8Array {
    return this.generichash(this.recordContext(ctx), teamMasterKey)
  }

  async encryptRecord<T>(teamMasterKey: Uint8Array, ctx: TeamRecordCryptoContext, plaintext: T): Promise<TeamRecordEnvelope> {
    await this.init()
    const sodium = this.sodiumInstance
    const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES)
    const subKey = this.recordSubKey(teamMasterKey, ctx)
    try {
      const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        JSON.stringify(plaintext),
        this.recordContext(ctx),
        null,
        nonce,
        subKey,
      )
      return { nonce: this.toBase64(nonce), ciphertext: this.toBase64(ciphertext) }
    } finally {
      subKey.fill(0)
    }
  }

  async decryptRecord<T>(teamMasterKey: Uint8Array, ctx: TeamRecordCryptoContext, envelope: TeamRecordEnvelope): Promise<T> {
    await this.init()
    const sodium = this.sodiumInstance
    const subKey = this.recordSubKey(teamMasterKey, ctx)
    try {
      const decrypted = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        this.fromBase64(envelope.ciphertext),
        this.recordContext(ctx),
        this.fromBase64(envelope.nonce),
        subKey,
      )
      return JSON.parse(sodium.to_string(decrypted)) as T
    } finally {
      subKey.fill(0)
    }
  }
}

export const teamCryptoService = new TeamCryptoServiceImpl()
export type TeamCryptoService = TeamCryptoServiceImpl
