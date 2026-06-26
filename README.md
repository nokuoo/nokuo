# Nokuo

Nokuo is a local-first encrypted desktop workspace for developer resources.

It helps you keep passwords, database connection strings, SSH keys, API keys, code snippets, project configs, and technical notes in one structured Vault. Daily work happens in the desktop app; your main data stays in a local Vault directory that you choose.

## Downloads

Latest release: `v0.1.0`

| Platform | Package | Download |
| --- | --- | --- |
| Windows | x64 installer | [Nokuo_0.1.0_x64-setup.exe](https://download.nokuo.xyz/releases/Nokuo_0.1.0_x64-setup.exe) |
| Linux | amd64 deb | [Nokuo_0.1.0_amd64.deb](https://download.nokuo.xyz/releases/Nokuo_0.1.0_amd64.deb) |
| macOS | App bundle | Coming soon |

## What Nokuo Stores

- Passwords, recovery codes, and login notes
- Database URLs, connection strings, and SQL snippets
- SSH private keys, hosts, usernames, and ports
- API keys, tokens, and service credentials
- Project configs, environment variables, and runbooks
- Code snippets and developer workflow notes

## Security Model

Nokuo is designed around local-first storage:

- Your primary data lives in a local Vault folder.
- The Vault is encrypted before sync or restore.
- The service does not store plaintext Vault content.
- The master password is used locally and cannot be recovered by the service.
- The recovery key is the last-resort recovery mechanism.

Read more in [Security and Storage](docs/security-and-storage.md).

## Documentation

- [Getting Started](docs/getting-started.md)
- [Installation](docs/installation.md)
- [Security and Storage](docs/security-and-storage.md)
- [Sync and Restore](docs/sync-and-restore.md)
- [FAQ](docs/faq.md)

## Feedback

Use GitHub Issues for bugs, feature requests, and documentation feedback.

Contact:

- Email: support@nokuo.xyz
- X: [@NokuoApp](https://x.com/NokuoApp)

