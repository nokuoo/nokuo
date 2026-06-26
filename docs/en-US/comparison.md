# Comparison

[中文](../zh-CN/comparison.md)

Nokuo is a local encrypted workspace for developer resources. It is not a general-purpose password manager or a general notes app.

## One-line difference

Nokuo does not just store keys, databases, SSH credentials, code, and configs. It is designed around structured entry, bulk import, copy-by-field, project-level export, and encrypted sync.

![Structured resource preview](../assets/desktop-preview-drawer.png)

## Compared with password managers

1Password, Proton Pass, Bitwarden, and similar tools are mature password managers. They work well for website logins and ordinary passwords.

Developer resources have different shape:

- Database credentials need host, port, database, username, password, and SSL mode.
- SSH credentials need private key, username, host, port, and config output.
- API keys often need key, secret, scope, expiration, and service name.
- Project configs need project-level grouping and `.env` or Docker Compose export.

Password managers usually put these into a "secure note" text box. Nokuo turns them into searchable, copyable, exportable structured fields.

## Compared with notes apps

Notion, Obsidian, and similar tools are good for knowledge work, but they are not designed around the lifecycle of sensitive credentials.

- Cloud notes require accepting the platform-side trust boundary.
- Local Markdown is usually plaintext on disk by default.
- Copy, export, sync, and restore are not necessarily designed around key safety.

Nokuo's default path is local encryption first, then ciphertext-only sync.

## When Nokuo fits

- You switch between databases, SSH credentials, API keys, and configs across projects.
- You want to pull `.env`, shell snippets, config files, and connection strings out of chat history.
- You want project-level environment export.
- You want local-first storage with your own sync or object-storage option.
- You accept that losing both the master password and recovery key means plaintext cannot be restored.

## When it may not fit

- You only need browser autofill for ordinary website passwords.
- You need enterprise SSO, approval workflows, and audit reports.
- You do not want to manage a master password and recovery key.
- You expect the service to restore plaintext after all recovery material is lost.

