# Getting Started

[中文](../zh-CN/getting-started.md)

This guide follows the first-run path from download to an unlocked local Vault.

## 1. Download the desktop app

Download the build that matches your operating system:

- Windows: `Nokuo_0.1.0_x64-setup.exe`
- Linux: `Nokuo_0.1.0_amd64.deb`
- macOS: coming soon

![Desktop welcome page](../assets/desktop-welcome.png)

## 2. Create a Vault

Choose an empty local folder as the Vault root. Nokuo stores encrypted Vault data in this folder.

The Vault can be a normal local folder or a folder managed by a sync tool such as iCloud Drive, OneDrive, Syncthing, Feiniu, or NAS sync.

![Create Vault directory](../assets/desktop-create-vault.png)

## 3. Set a master password

The master password unlocks your Vault locally. Nokuo cannot recover plaintext content or your master password for you.

![Set master password](../assets/desktop-create-vault-password.png)

## 4. Save the recovery key

Save the recovery key somewhere offline and separate from your Vault. It is the last-resort way to regain access if the master password is lost.

![Save recovery key](../assets/desktop-create-vault-recovery.png)

## 5. Start organizing resources

Start by gathering your common projects, accounts, databases, API keys, SSH keys, configs, and notes into one workspace.

![Nokuo workspace](../assets/desktop-dev-workspace.png)

## Next steps

- Read [Security and Storage](security-and-storage.md).
- Read [Encryption](encryption.md).
- Read [Sync and Restore](sync-and-restore.md).
- Read [Developer Workflow](developer-workflow.md).
- Read [Comparison](comparison.md).
- Open an issue if something does not work as expected.
