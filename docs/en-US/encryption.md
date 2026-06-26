# Encryption

[中文](../zh-CN/encryption.md)

Nokuo's core rule is simple: sensitive data should become ciphertext before it leaves your device.

What you put in Nokuo is not ordinary notes. It can include API keys, database passwords, SSH private keys, cloud credentials, CI tokens, and project configs. A single leak can mean a dumped production database, a compromised server, a drained cloud bill, or a modified code repository.

## Boundary principles

- **Local-first encryption**: sensitive content is encrypted inside the local Vault before sync or restore.
- **No plaintext on the service**: the service does not store plaintext Vault content and does not participate in decryption.
- **Only you hold unlock material**: the master password and recovery key are held by you.
- **Unrecoverability is part of the boundary**: if both the master password and recovery key are lost, plaintext content cannot be restored.

![Create Vault](../assets/desktop-create-vault.png)

## Encryption order

Nokuo's default order is local encryption first, then sync or backup:

1. Create or open a local Vault.
2. The master password derives a master key locally with Argon2id.
3. The Vault manifest is encrypted with the master key.
4. Each resource is encrypted with its own resource key.
5. Each resource key is wrapped by the master key.
6. Sync and backup process encrypted Vault files.

## Algorithms

| Purpose | Algorithm | Notes |
| --- | --- | --- |
| Key derivation | Argon2id | The master password derives the master key through Argon2id to resist brute force attacks. |
| Content encryption | XChaCha20-Poly1305 | AEAD stream cipher with an authentication tag and a 192-bit nonce. |

## Key model

- **Master key**: derived from the master password; wraps resource keys.
- **Resource key**: every resource has its own independent key.
- **Key wrapping**: resource keys are encrypted by the master key and stored in the Vault manifest.

This model gives each resource its own boundary. Updating one resource does not require rewriting every resource, and a single-resource issue should not expand to the whole Vault.

## Zero-knowledge boundary

The Nokuo service does not store:

- Plaintext master password or plaintext master key
- Plaintext resource keys
- Plaintext configs, keys, connection strings, or content

The service may manage accounts, login sessions, licenses, and required metadata, but it does not decrypt Vault content.

## Recovery key

The recovery key is used only when the master password is lost. It is not an ordinary login password and should not live beside the Vault.

Recommendations:

- Store the recovery key offline.
- Keep it separate from the master password.
- Do not paste it into chat tools, cloud notes, or GitHub Issues.
- Periodically confirm where your Vault directory and recovery material are stored.

![Save recovery key](../assets/desktop-create-vault-recovery.png)

## What happens during sync

Whether you use a local sync folder or object storage such as S3, R2, OSS, or MinIO, sync only handles encrypted Vault files.

The sync tool or object-storage provider only copies ciphertext. See [Sync and Restore](sync-and-restore.md) for the full flow.

