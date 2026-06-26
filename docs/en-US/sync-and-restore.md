# Sync and Restore

[中文](../zh-CN/sync-and-restore.md)

Nokuo sync is built around encrypted Vault files.

## Local sync folder

You can place the Vault inside a folder managed by tools such as:

- iCloud Drive
- OneDrive
- Syncthing
- Feiniu sync
- NAS sync

In this mode, Nokuo reads and writes the local Vault folder. Your sync tool copies encrypted Vault files between devices.

![Local sync ready](../assets/desktop-settings-sync-ready.png)

## S3-compatible object storage

Object-storage sync is for users who need smoother sync, restore, and history workflows.

Compatible storage includes:

- Amazon S3
- Cloudflare R2
- Aliyun OSS
- MinIO
- Other S3-compatible services

The sync target stores encrypted Vault files, not plaintext materials.

![Object storage settings](../assets/desktop-settings-storage.png)

## Restore

For device replacement or reinstall:

1. Open the restore flow.
2. Choose a local restore folder.
3. Configure the remote storage settings.
4. Select the remote Vault.
5. Unlock the restored Vault with the master password.

Use the recovery key only when the master password is lost.

![Restore Vault](../assets/desktop-restore-vault.png)

![Remote Vault list](../assets/desktop-restore-vault-remote-list.png)

## Provider notes

The core field set is the same across providers:

- `endpoint`: object-storage service address
- `region`: region name, or `auto` for providers that support it
- `access key` and `secret key`: storage credentials
- `bucket`: target bucket name

Cloudflare D1 is not S3-compatible object storage and does not belong in this sync flow.
