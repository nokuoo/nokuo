# 同步与恢复

[English](../en-US/sync-and-restore.md)

Nokuo 的同步围绕加密后的 Vault 文件展开。

## 本地同步目录

你可以把 Vault 放在这些工具管理的目录中：

- iCloud Drive
- OneDrive
- Syncthing
- 飞牛同步
- NAS 同步

在这个模式下，Nokuo 只读写本地 Vault 文件夹。同步工具负责在设备之间复制加密后的 Vault 文件。

![本地同步已就绪](../assets/desktop-settings-sync-ready.png)

## S3 兼容对象存储

对象存储同步适合需要更顺手同步、恢复和历史版本流程的用户。

兼容存储包括：

- Amazon S3
- Cloudflare R2
- 阿里云 OSS
- MinIO
- 其他 S3 兼容服务

同步目标保存的是加密后的 Vault 文件，不是明文资料。

![对象存储设置](../assets/desktop-settings-storage.png)

## 恢复

换设备或重装时：

1. 打开恢复流程。
2. 选择本地恢复目录。
3. 配置远程存储设置。
4. 选择远端 Vault。
5. 使用主密码解锁恢复后的 Vault。

只有在忘记主密码时才使用恢复密钥。

![恢复 Vault](../assets/desktop-restore-vault.png)

![远端 Vault 列表](../assets/desktop-restore-vault-remote-list.png)

## 存储服务配置说明

各平台的核心字段相同：

- `endpoint`：对象存储服务地址
- `region`：区域名，支持时可填 `auto`
- `access key` 和 `secret key`：存储凭据
- `bucket`：目标桶名

Cloudflare D1 不是 S3 兼容对象存储，不属于这条同步流程。

