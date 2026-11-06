# Privacy Policy

Nokuo is designed as a local-first, end-to-end encrypted desktop application. This policy explains what data is stored locally, what may be sent over the network, and what official services may process.

## Local Data

Nokuo may store the following on your device:

- Encrypted Vault files and metadata.
- Local UI preferences and language settings.
- S3-compatible storage configuration.
- Optional encrypted local sync state.
- Account session tokens if you sign in to an external official service.

## Encryption Boundary

Nokuo uses a local Vault model. Remote sync uploads encrypted Vault objects and required metadata. It does not upload plaintext document content, master passwords, recovery keys, object storage secrets, or local filesystem paths as telemetry.

## Sync Providers

When sync is enabled, Nokuo may upload encrypted Vault objects to providers you configure, such as AWS S3, Cloudflare R2, Aliyun OSS, MinIO, NAS sync tools, iCloud, OneDrive, Syncthing, or similar services. These providers are controlled by their own terms and privacy policies.

## Official Services

Official account, billing, and hosted sync services are not implemented in this client repository. If you configure `VITE_ACCOUNT_API_BASE_URL` or use an official hosted service in the future, the external service may process account, subscription, team, and service metadata needed to operate that service.

Payment card details should be handled by the payment provider and should not be stored directly by Nokuo.

## Telemetry

Anonymous diagnostics are off by default. Product analytics are not exposed as a user-facing control in the current desktop client.

During Vault creation, you may choose to enable anonymous diagnostics. You can later change privacy settings in the app. Diagnostics are limited to operational information such as app version, platform, error category, and sync failure type.

Nokuo does not intentionally collect:

- Document content, titles, or filenames.
- Vault paths or local directory structures.
- S3 endpoints, bucket names, access keys, secret keys, or recovery keys.
- Email addresses, team names, or account identifiers in anonymous mode.

## Exports

Nokuo may support explicit export features. Exported files may contain plaintext. Treat exported files as sensitive and store them securely.

## Children

Nokuo is not intended for children. Do not use official account or hosted services if you are not legally permitted to do so in your jurisdiction.

## Changes

This policy may change as official hosted services, release automation, and telemetry controls mature. Material changes should be documented in the repository and release notes.
