# Security and Storage

## Where data lives

Nokuo's primary data lives in the local Vault directory you choose.

The service does not host your plaintext workspace. It only keeps account, session, license, and required service metadata.

## Encryption flow

Nokuo follows this model:

1. Create or open a local Vault.
2. Derive local key material from the master password.
3. Encrypt resources before sync or restore.
4. Sync and backup only encrypted Vault files.

## What you must keep safe

- Master password: unlocks the Vault locally.
- Recovery key: last-resort recovery path.
- Vault directory: your primary encrypted data directory.
- Sync credentials: if you use S3, R2, OSS, MinIO, or another compatible service.

If both the master password and recovery key are lost, Nokuo cannot restore plaintext content.

