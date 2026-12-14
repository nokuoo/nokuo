# Nokuo

**Set up any project, without digging through chat history.**

[简体中文](README.md) · [Website & Live Demo](https://www.nokuo.xyz/en-US#workspace-demo) · [Latest Release](https://github.com/nokuoo/nokuo/releases/latest) · [Downloads](https://www.nokuo.xyz/en-US/download) · [Docs](https://www.nokuo.xyz/en-US/docs)

Nokuo is an open-source, local-first desktop vault for developer configs and secrets. Keep database URLs, SSH credentials, API keys, domains, and environment variables encrypted by project on your machine. Paste a connection string to auto-fill fields, copy single values or full URLs, and export `.env` files in one click — no account required.

> This repository contains the desktop client (`GPL-3.0-only`). Hosted account, billing, and sync backend services live outside this repository.

![Nokuo desktop workspace](docs/screenshots/desktop-dev-workspace.png)

## Why Nokuo

Password managers are built for website logins. Developer configs usually end up scattered across chat history, old `.env` files, notes, and cloud consoles. Nokuo is built around project-level engineering workflows:

- **Structured by project**: Dedicated fields for databases, Redis, SSH servers, API keys, object storage, domains, certificates, and environment variables, separated from personal logins.
- **Paste to auto-fill & bulk import**: Paste connection strings or import `.env`, JSON, YAML, and SSH Config files. Review detected fields before saving.
- **Store once, use everywhere**: Copy individual fields or full connection URLs, export project `.env` or Docker Compose environment blocks, and launch an SSH terminal straight from a server entry.
- **Local-first encryption**: No account required to create a local Vault. Keys are derived locally with Argon2id and encrypted with XChaCha20-Poly1305; refresh tokens are stored in the OS keychain, with offline recovery keys.
- **Sync on your terms + Team spaces**: Stay fully offline, sync via a local folder (iCloud / OneDrive / Syncthing / NAS), connect your own S3-compatible bucket (Cloudflare R2 / Alibaba Cloud OSS / MinIO), or use Nokuo account sync and encrypted team workspaces.
- **Optional redacted AI assistant**: Off by default. Connect local Ollama / LM Studio or your own remote provider, press `⌘ J` / `Ctrl J`, and mention `@config` to draft placeholder `.env` / Docker templates and handoff checklists.

## Live Preview & Screenshots

Try the real desktop UI directly in your browser on the **[official website](https://www.nokuo.xyz/en-US#workspace-demo)** (in-memory sample data, no install required):

| AI Assistant (`@config` redacted templates) | Paste Recognition |
| --- | --- |
| ![AI Assistant](docs/screenshots/desktop-ai-assistant.png) | ![Paste recognition](docs/screenshots/desktop-paste-result.png) |

| Settings & Sync | Workspace Overview |
| --- | --- |
| ![Settings](docs/screenshots/desktop-settings-sync-ready.png) | ![Workspace Overview](docs/screenshots/desktop-dev-workspace.png) |

## Download

Get the latest installers from [GitHub Releases](https://github.com/nokuoo/nokuo/releases/latest) or the [download page](https://www.nokuo.xyz/en-US/download):

- **macOS**: Apple Silicon (`aarch64`) / Intel (`x64`) `.dmg`
- **Windows**: `x64` installer (`.exe`)
- **Linux**: `amd64` `.deb` / AppImage

## Development

Requires Node.js 24 (see `.nvmrc`), pnpm 9.15+, Rust stable, and Tauri 2 system dependencies.

```bash
pnpm install
pnpm dev              # Frontend dev server
pnpm dev:browser      # Browser-only memory preview
pnpm tauri:dev        # Tauri desktop dev mode
pnpm test:unit        # Run unit tests
pnpm build:web        # Typecheck and build web assets
pnpm tauri:build      # Build desktop installers
```

## Security, License & Contact

- Security & Privacy: [SECURITY.md](SECURITY.md) · [PRIVACY.md](PRIVACY.md) · [Self-hosted Sync](docs/self-hosted-sync.md)
- License: `GPL-3.0-only` (see [TRADEMARK.md](TRADEMARK.md) for brand and official distribution terms)
- Issues & Feedback: [GitHub Issues](https://github.com/nokuoo/nokuo/issues) · `support@nokuo.xyz` · [@NokuoApp](https://x.com/NokuoApp)
