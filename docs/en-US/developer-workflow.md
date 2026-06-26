# Developer Workflow

[中文](../zh-CN/developer-workflow.md)

Nokuo is designed for the loop developers repeat every day: find a resource, copy only the field needed, paste it into a terminal or editor, then lock the Vault again.

## Structured entry

Each resource type has its own field model:

- API key: key, secret, expiration, scopes
- Database: host, port, database, username, password, SSL mode
- SSH: private key, host, port, username
- Code snippet: language, tags, content

This avoids the "one secure note with a blob of text" problem.

![Structured preview](../assets/desktop-preview-drawer.png)

## Bulk import

Nokuo can help move existing material into a structured Vault.

Common import sources include:

- Workspace packages
- Official CSV/XLSX templates
- Password vault CSV files
- `.env`, JSON, YAML, and SSH config files
- Pasted config snippets

![Import source selection](../assets/desktop-import-step1-sources.png)

Before importing, review parsed entries and duplicates.

![Import review](../assets/desktop-import-step3-review.png)

## Copy single resources

Each config card has a copy menu. Pick the output format and copy only the shape needed for the current task.

Common formats:

- Database connection string
- `.env` fragment
- JSON
- YAML
- SSH config
- SSH command
- Plain text

![Copy menu](../assets/desktop-config-copy-menu.png)

## Export project environment

Project-level export aggregates resources from the current project and outputs `.env` or Docker Compose environment blocks.

![Export environment](../assets/desktop-export-env.png)

## Daily rhythm

1. Unlock the local Vault with the master password.
2. Search by project, type, field, or tag.
3. Copy the needed field or export a project environment.
4. Paste into the terminal, editor, CI config, or local tool.
5. Lock the Vault when finished.

## Related docs

- [Supported Content](supported-content.md)
- [Encryption](encryption.md)
- [Sync and Restore](sync-and-restore.md)
