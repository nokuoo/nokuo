# Nokuo

语言 / Language: **简体中文** | [English](README.en-US.md)

Nokuo 是一个本地优先的加密桌面工作台，用来管理开发者资源：密码、数据库连接串、SSH 密钥、API Key、项目配置、代码片段、Runbook 和技术笔记。

它面向那些经常散落在 `.env`、聊天记录、旧项目、Shell 片段、云控制台和“安全笔记”里的内容。Nokuo 把这些资源收拢到一个结构化 Vault 中，并支持搜索、预览、按字段复制、导入、导出、同步和恢复。

![Nokuo 桌面工作台](docs/assets/desktop-dev-workspace.png)

## 下载

当前版本：`v0.1.0`

| 平台 | 安装包 | 下载 |
| --- | --- | --- |
| Windows | x64 安装包 | [Nokuo_0.1.0_x64-setup.exe](https://download.nokuo.xyz/releases/Nokuo_0.1.0_x64-setup.exe) |
| Linux | amd64 deb | [Nokuo_0.1.0_amd64.deb](https://download.nokuo.xyz/releases/Nokuo_0.1.0_amd64.deb) |
| macOS | 应用包 | 待开放 |

安装包应该通过 GitHub Releases 或上面的下载链接获取，不提交到仓库历史里。

## 为什么是 Nokuo

密码管家很适合管理登录账号，但开发者资源通常需要比“标题 + 文本框”更多的结构。Nokuo 围绕项目级工作流设计：

- 数据库、SSH、API Key、配置、代码片段和笔记都有结构化字段
- 支持从 `.env`、JSON、YAML、SSH config、CSV/XLSX 模板和粘贴内容批量导入
- 支持按字段复制连接串、SSH config、`.env` 片段、JSON、YAML 和纯文本
- 支持按项目导出 `.env` 和 Docker Compose 环境变量块
- 本地优先的加密 Vault 存储
- 支持本地同步目录和 S3 兼容对象存储同步

![结构化资源预览](docs/assets/desktop-preview-drawer.png)

## 能装什么

- 密码、恢复码和登录备注
- 数据库 URL、连接串和 SQL 片段
- SSH 私钥、主机、用户名和端口
- API Key、Token 和服务凭据
- 项目配置、环境变量和 Runbook
- 代码片段和开发工作流笔记

## 安全模型

Nokuo 围绕本地优先存储和清晰安全边界设计：

- 主要数据放在你选择的本地 Vault 文件夹中。
- Vault 在同步或恢复前先加密。
- 主密码通过 Argon2id 派生本地密钥材料。
- 内容使用 XChaCha20-Poly1305 加密。
- 服务端不保存明文 Vault 内容。
- 主密码只在本地使用，服务端不能替你恢复。
- 恢复密钥是最后的找回手段。

![创建 Vault](docs/assets/desktop-create-vault.png)

更多说明见 [加密说明](docs/zh-CN/encryption.md) 和 [安全与数据储存](docs/zh-CN/security-and-storage.md)。

## 文档

- [中文文档索引](docs/zh-CN/README.md)
- [快速开始](docs/zh-CN/getting-started.md)
- [安装](docs/zh-CN/installation.md)
- [支持的内容](docs/zh-CN/supported-content.md)
- [开发者工作流](docs/zh-CN/developer-workflow.md)
- [加密说明](docs/zh-CN/encryption.md)
- [安全与数据储存](docs/zh-CN/security-and-storage.md)
- [同步与恢复](docs/zh-CN/sync-and-restore.md)
- [工具对比](docs/zh-CN/comparison.md)
- [发布与反馈](docs/zh-CN/release-and-feedback.md)
- [常见问题](docs/zh-CN/faq.md)

## GitHub 仓库内容

- [Security Policy](SECURITY.md)：安全问题披露方式。
- [Contributing](CONTRIBUTING.md)：Issue、文档和贡献说明。
- [Support](SUPPORT.md)：支持渠道。
- [Changelog](CHANGELOG.md)：版本变更记录。
- [Release notes](releases/v0.1.0/RELEASE_NOTES.md)：v0.1.0 发布说明。

## 反馈

Bug、功能建议和文档反馈请使用 GitHub Issues。

联系方式：

- Email: support@nokuo.xyz
- X: [@NokuoApp](https://x.com/NokuoApp)
