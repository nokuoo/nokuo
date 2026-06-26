# 快速开始

[English](../en-US/getting-started.md)

这篇文档覆盖从下载到首次进入本地 Vault 的完整路径。

## 1. 下载桌面应用

下载与你系统匹配的版本：

- Windows: `Nokuo_0.1.0_x64-setup.exe`
- Linux: `Nokuo_0.1.0_amd64.deb`
- macOS: 待开放

![桌面端欢迎页](../assets/desktop-welcome.png)

## 2. 创建 Vault

选择一个空的本地文件夹作为 Vault 根目录。Nokuo 会把加密后的 Vault 数据写入这个文件夹。

Vault 可以是普通本地文件夹，也可以放在 iCloud Drive、OneDrive、Syncthing、飞牛同步或 NAS 同步目录中。

![创建 Vault 目录](../assets/desktop-create-vault.png)

## 3. 设置主密码

主密码用于本地解锁 Vault。Nokuo 不能替你恢复明文内容，也不能替你找回主密码。

![设置主密码](../assets/desktop-create-vault-password.png)

## 4. 保存恢复密钥

请把恢复密钥保存在离线位置，并与 Vault 分开保存。它是主密码丢失后的最后找回手段。

![保存恢复密钥](../assets/desktop-create-vault-recovery.png)

## 5. 开始整理资源

先把常用项目、账号、数据库、API Key、SSH 密钥、配置和笔记收拢到一个工作台里。

![Nokuo 工作台](../assets/desktop-dev-workspace.png)

## 下一步

- 阅读 [安全与数据储存](security-and-storage.md)。
- 阅读 [加密说明](encryption.md)。
- 阅读 [同步与恢复](sync-and-restore.md)。
- 阅读 [开发者工作流](developer-workflow.md)。
- 阅读 [工具对比](comparison.md)。
- 如果遇到问题，请提交 GitHub Issue。
