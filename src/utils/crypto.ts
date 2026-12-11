import _sodium from 'libsodium-wrappers-sumo';

// KDF 参数来自 vault.json（可能来自共享同步目录），恶意值可让解锁耗尽内存/长时间挂起。
// 钳制到带宽：正常默认是 ops=3、mem=64MiB（见 defaultVaultConfig）。
export const MAX_KDF_OPSLIMIT = 10
export const MIN_KDF_MEMLIMIT_BYTES = 8 * 1024 * 1024
export const MAX_KDF_MEMLIMIT_BYTES = 256 * 1024 * 1024

export const clampKdfParams = (opslimit: number, memlimit: number) => ({
  opslimit: Math.min(Math.max(Math.floor(Number.isFinite(opslimit) ? opslimit : 1), 1), MAX_KDF_OPSLIMIT),
  memlimit: Math.min(
    Math.max(Math.floor(Number.isFinite(memlimit) ? memlimit : MIN_KDF_MEMLIMIT_BYTES), MIN_KDF_MEMLIMIT_BYTES),
    MAX_KDF_MEMLIMIT_BYTES,
  ),
})

export interface EncryptedData {
  ciphertext: string;
  nonce: string;
  salt?: string; // If key derivation happened
  hint?: string; // Password hint
}

export class CryptoService {
  private sodium: typeof _sodium | null = null;
  private readyPromise: Promise<void>;

  constructor() {
    this.readyPromise = _sodium.ready.then(() => {
      this.sodium = _sodium;
    });
  }

  /**
   * Ensure sodium is loaded
   */
  async init() {
    await this.readyPromise;
    if (!this.sodium) throw new Error('Libsodium failed to load');
  }

  /**
   * Derive a key from a password using Argon2id
   * @param password User password
   * @param salt Optional salt (hex string). If not provided, a new one is generated.
   * @returns Object containing the derived key (Uint8Array) and the salt used (hex string)
   */
  async deriveKey(
    password: string,
    salt?: string,
    params?: { opslimit?: number; memlimit?: number }
  ): Promise<{ key: Uint8Array; salt: string }> {
    await this.init();
    const sodium = this.sodium!;

    const saltBytes = salt 
      ? sodium.from_hex(salt) 
      : sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);

    // Using Argon2id (default in libsodium for pwhash)
    const clamped = clampKdfParams(
      typeof params?.opslimit === 'number' ? params.opslimit : sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE,
      typeof params?.memlimit === 'number' ? params.memlimit : sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE,
    );
    const key = sodium.crypto_pwhash(
      sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES,
      password,
      saltBytes,
      clamped.opslimit,
      clamped.memlimit,
      sodium.crypto_pwhash_ALG_ARGON2ID13
    );

    return {
      key,
      salt: sodium.to_hex(saltBytes)
    };
  }

  /**
   * Derive a sub-key from a master key using BLAKE2b (HKDF-like)
   * @param masterKey The root key (Uint8Array)
   * @param contextId A unique identifier for the context (e.g. block ID)
   * @returns Uint8Array (32 bytes key)
   */
  async deriveSubKey(masterKey: Uint8Array, contextId: string): Promise<Uint8Array> {
    await this.init();
    const sodium = this.sodium!;
    
    // Use crypto_generichash (BLAKE2b) to derive a key
    // We use the masterKey as the key for the hash, and contextId as data
    const subKey = sodium.crypto_generichash(
      sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES,
      contextId,
      masterKey
    );
    
    return subKey;
  }

  /**
   * Calculate a hash of the key for verification purposes
   * @param key The key to hash
   * @returns Hex string of the hash
   */
  async hashKey(key: Uint8Array): Promise<string> {
    await this.init();
    const sodium = this.sodium!;
    // Hash the key to store as a verification token (never store the key itself)
    const hash = sodium.crypto_generichash(
      32, 
      key
    );
    return sodium.to_hex(hash);
  }

  /**
   * Encrypt data using XChaCha20-Poly1305
   * @param plainText Content to encrypt
   * @param key Key derived from password or a random key (must be 32 bytes)
   * @returns EncryptedData object (ciphertext and nonce in hex)
   */
  async encrypt(plainText: string, key: Uint8Array): Promise<EncryptedData> {
    await this.init();
    const sodium = this.sodium!;

    // Generate random nonce (24 bytes for XChaCha20)
    const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
    
    const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plainText,
      null, // ad (additional data)
      null, // nsec (not used)
      nonce,
      key
    );

    return {
      ciphertext: sodium.to_hex(ciphertext),
      nonce: sodium.to_hex(nonce)
    };
  }

  /**
   * Decrypt data using XChaCha20-Poly1305
   * @param encryptedData Object containing ciphertext and nonce (hex strings)
   * @param key Key (Uint8Array)
   * @returns Decrypted plaintext string
   */
  async decrypt(encryptedData: EncryptedData, key: Uint8Array): Promise<string> {
    await this.init();
    const sodium = this.sodium!;

    const nonce = sodium.from_hex(encryptedData.nonce);
    const ciphertext = sodium.from_hex(encryptedData.ciphertext);

    const decrypted = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null, // nsec
      ciphertext,
      null, // ad
      nonce,
      key
    );

    return sodium.to_string(decrypted);
  }

  /**
   * Generate a random key (useful for data encryption keys)
   */
  async generateKey(): Promise<Uint8Array> {
    await this.init();
    return this.sodium!.crypto_aead_xchacha20poly1305_ietf_keygen();
  }

  async encryptBytes(plain: Uint8Array, key: Uint8Array): Promise<Uint8Array> {
    await this.init();
    const sodium = this.sodium!;
    const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
    const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plain,
      null,
      null,
      nonce,
      key
    );

    const out = new Uint8Array(1 + nonce.length + ciphertext.length);
    out[0] = 1;
    out.set(nonce, 1);
    out.set(ciphertext, 1 + nonce.length);
    return out;
  }

  async decryptBytes(blob: Uint8Array, key: Uint8Array): Promise<Uint8Array> {
    await this.init();
    const sodium = this.sodium!;
    if (!blob || blob.length < 1 + sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES) {
      throw new Error('Invalid ciphertext blob');
    }
    if (blob[0] !== 1) {
      throw new Error('Unsupported ciphertext version');
    }

    const nonceLen = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
    const nonce = blob.slice(1, 1 + nonceLen);
    const ciphertext = blob.slice(1 + nonceLen);
    const decrypted = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      ciphertext,
      null,
      nonce,
      key
    );
    return decrypted;
  }
}

export const cryptoService = new CryptoService();
