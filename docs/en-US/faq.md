# FAQ

[中文](../zh-CN/faq.md)

## Is Nokuo a web app or a desktop app?

Nokuo is primarily a desktop app. The website and GitHub repository provide downloads, documentation, issues, and release notes.

![Nokuo desktop workspace](../assets/desktop-dev-workspace.png)

## Does Nokuo store plaintext content on the server?

No. Nokuo's main data lives in your local Vault. Sync and restore work with encrypted Vault files.

## What encryption does Nokuo use?

The master password derives the master key through Argon2id, and content is encrypted with XChaCha20-Poly1305. See [Encryption](encryption.md) for the full model.

## Can I use local sync instead of S3?

Yes. iCloud Drive, OneDrive, Syncthing, Feiniu, NAS sync, and similar tools can be used as local-sync folders.

## Can I use Cloudflare R2, Aliyun OSS, or MinIO?

Yes. Object-storage sync is designed around S3-compatible APIs.

## Where should I report bugs?

Use GitHub Issues and include your operating system, app version, and reproduction steps.

## What should I avoid putting in an issue?

Do not paste secrets, API keys, database credentials, private keys, recovery keys, screenshots containing real credentials, or private Vault content. Redact sensitive values before sharing logs or screenshots.

## How is Nokuo different from a password manager?

Password managers usually center on login records. Nokuo is organized around developer resources and project workflows: structured fields, bulk import, copy-by-field, project-level export, encrypted local Vault storage, and sync/restore flows.

See [Comparison](comparison.md) for the full positioning.

## How is Nokuo different from a notes app?

Notes apps are good for knowledge, but they are not usually designed around sensitive credential workflows. Nokuo is built for encrypted storage and controlled use of keys, configs, SSH credentials, database details, and other developer resources.
