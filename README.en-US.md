# Nokuo

[中文](README.zh-CN.md)

Nokuo is a local-first encrypted desktop workspace for developer resources: passwords, database connection strings, SSH keys, API keys, project configs, code snippets, runbooks, and technical notes.

It is built for the work that usually gets scattered across `.env` files, chat history, old projects, shell snippets, cloud consoles, and "secure note" text boxes. Nokuo keeps these resources in one structured Vault, then lets you search, preview, copy by field, import, export, sync, and restore them.

![Nokuo desktop workspace](docs/assets/desktop-dev-workspace.png)

## Downloads

Latest release: `v0.1.0`

| Platform | Package | Download |
| --- | --- | --- |
| Windows | x64 installer | [Nokuo_0.1.0_x64-setup.exe](https://download.nokuo.xyz/releases/Nokuo_0.1.0_x64-setup.exe) |
| Linux | amd64 deb | [Nokuo_0.1.0_amd64.deb](https://download.nokuo.xyz/releases/Nokuo_0.1.0_amd64.deb) |
| macOS | App bundle | Coming soon |

Release installers should be downloaded from GitHub Releases or the links above. Installers are not committed to this repository.

## Why Nokuo

Password managers are excellent for logins, but developer resources often need more structure than a title and a text box. Nokuo is designed around project-level workflows:

- Structured fields for databases, SSH, API keys, configs, snippets, and notes
- Bulk import from `.env`, JSON, YAML, SSH config, CSV/XLSX templates, and pasted config
- Copy-by-field for connection strings, SSH config, `.env` fragments, JSON, YAML, and plain text
- Project-level export for `.env` and Docker Compose usage
- Local-first encrypted Vault storage
- Sync through local sync folders or S3-compatible object storage

![Structured resource preview](docs/assets/desktop-preview-drawer.png)

## What Nokuo Stores

- Passwords, recovery codes, and login notes
- Database URLs, connection strings, and SQL snippets
- SSH private keys, hosts, usernames, and ports
- API keys, tokens, and service credentials
- Project configs, environment variables, and runbooks
- Code snippets and developer workflow notes

## Security Model

Nokuo is designed around local-first storage and clear security boundaries:

- Your primary data lives in a local Vault folder.
- The Vault is encrypted before sync or restore.
- The master password derives local key material through Argon2id.
- Content is encrypted with XChaCha20-Poly1305.
- The service does not store plaintext Vault content.
- The master password is used locally and cannot be recovered by the service.
- The recovery key is the last-resort recovery mechanism.

![Create a Vault](docs/assets/desktop-create-vault.png)

Read more in [Encryption](docs/en-US/encryption.md) and [Security and Storage](docs/en-US/security-and-storage.md).

## Documentation

- [English docs index](docs/en-US/README.md)
- [Getting Started](docs/en-US/getting-started.md)
- [Installation](docs/en-US/installation.md)
- [Supported Content](docs/en-US/supported-content.md)
- [Developer Workflow](docs/en-US/developer-workflow.md)
- [Encryption](docs/en-US/encryption.md)
- [Security and Storage](docs/en-US/security-and-storage.md)
- [Sync and Restore](docs/en-US/sync-and-restore.md)
- [Comparison](docs/en-US/comparison.md)
- [Release and Feedback](docs/en-US/release-and-feedback.md)
- [FAQ](docs/en-US/faq.md)

## Repository Contents

- [Security Policy](SECURITY.md): vulnerability reporting.
- [Contributing](CONTRIBUTING.md): issue, documentation, and contribution guidance.
- [Support](SUPPORT.md): support channels.
- [Changelog](CHANGELOG.md): version history.
- [Release notes](releases/v0.1.0/RELEASE_NOTES.md): v0.1.0 release notes.

## Feedback

Use GitHub Issues for bugs, feature requests, and documentation feedback.

Contact:

- Email: support@nokuo.xyz
- X: [@NokuoApp](https://x.com/NokuoApp)
