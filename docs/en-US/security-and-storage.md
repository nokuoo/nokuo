# Security and Storage

[中文](../zh-CN/security-and-storage.md)

Nokuo is meant for sensitive developer resources, not ordinary notes. API keys can spend money, database passwords can expose production data, SSH keys can open servers, and cloud credentials can change infrastructure. The security model is built around a local Vault and encrypted sync.

## Where data lives

Nokuo's primary data lives in the local Vault directory you choose.

The service does not host your plaintext workspace. It only keeps account, session, license, and required service metadata.

## Encryption flow

Nokuo follows this model:

1. Create or open a local Vault.
2. Derive local key material from the master password.
3. Encrypt each resource before sync or restore.
4. Sync and backup only encrypted Vault files.

![Create Vault](../assets/desktop-create-vault.png)

## Boundary summary

Nokuo does not store:

- Plaintext master passwords
- Plaintext Vault content
- Plaintext resource keys
- Plaintext database passwords, SSH keys, API keys, or config values

Nokuo may store account, session, license, and required service metadata for account and release access.

## What you must keep safe

- Master password: unlocks the Vault locally.
- Recovery key: last-resort recovery path.
- Vault directory: your primary encrypted data directory.
- Sync credentials: if you use S3, R2, OSS, MinIO, or another compatible service.

If both the master password and recovery key are lost, Nokuo cannot restore plaintext content.

![Recovery key flow](../assets/desktop-create-vault-recovery.png)
