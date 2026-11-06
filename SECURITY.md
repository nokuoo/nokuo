# Security Policy

Nokuo is a local-first, end-to-end encrypted desktop Vault and developer workspace. Security reports are high priority because the app handles encrypted notes, Vault metadata, recovery material, sync configuration, and developer resource records.

## Supported Versions

Security fixes target the current main branch until formal release channels are established. Tauri updater is wired, but only builds produced with the official updater signing key and endpoint can receive automatic updates.

## Reporting

Do not open public issues for exploitable vulnerabilities. Report privately with:

- Affected version or commit.
- Operating system.
- Reproduction steps.
- Impact and affected data boundary.
- Any proof-of-concept code, logs, or screenshots that do not expose real secrets.

## Sensitive Areas

Treat changes in these areas as security-sensitive:

- Vault encryption, password verification, recovery key, and key wrapping.
- S3/R2/OSS/MinIO sync and restore paths.
- Team Vault key envelopes and permission checks.
- Import, export, paste recognition, and environment variable handling.
- Telemetry filtering and account service calls.
- Tauri commands, filesystem access, dialogs, and native menu actions.

## Design Principles

Nokuo follows these principles:

- Local plaintext stays on the user device.
- Remote sync stores encrypted Vault objects only.
- Master passwords and recovery keys are never sent to official or third-party services.
- Anonymous diagnostics are off by default and must be explicitly enabled.
- Product analytics are not exposed as a user-facing control in the current desktop client.
- Official account and billing services are outside this client repository.

## Disclosure

After a fix is available, a concise advisory may be published with affected versions, impact, mitigation, and credit when appropriate.
