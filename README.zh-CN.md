# Nokuo

**配环境、切项目，不用再去聊天记录里翻配置。**

[English](README.en-US.md) · [官网与在线体验](https://www.nokuo.xyz/zh-CN#workspace-demo) · [下载最新版](https://github.com/nokuoo/nokuo/releases/latest) · [官网下载页](https://www.nokuo.xyz/zh-CN/download) · [帮助文档](https://www.nokuo.xyz/zh-CN/docs)

Nokuo 是一款开源、本地优先的开发者配置与密钥工作台，用来按项目管理数据库连接、SSH 凭据、API Key、域名、环境变量和部署配置。无需注册账号即可在本机创建加密 Vault；粘贴连接串自动拆字段，开发和部署时按字段复制或一键导出 `.env`。

![Nokuo 桌面工作台](docs/screenshots/desktop-dev-workspace.png)

## 核心特性

- **按项目结构化存储**：数据库、Redis、SSH、API Key、对象存储、域名与环境变量均有专用字段，支持开发 / 测试 / 生产环境标记。
- **粘贴即识别 & 批量导入**：粘贴连接串或导入 `.env`、JSON、YAML、SSH Config，自动解析字段并在审阅后入库。
- **贴合开发工作流**：单字段 / 完整连接串一键复制；按项目导出 `.env` 或 Docker Compose 环境变量块；从服务器配置直接打开内置 SSH 终端。
- **本机加密，安全边界清晰**：Argon2id 密钥派生 + XChaCha20-Poly1305 加密；系统钥匙串（OS Keychain）保存登录凭据；支持离线恢复密钥。
- **三种同步方式 + 团队空间**：纯离线、本地同步目录（iCloud / OneDrive / Syncthing / NAS）、自备 S3（Cloudflare R2 / 阿里云 OSS / MinIO）或 Nokuo 账号同步；支持独立加密团队共享空间。
- **可选的脱敏 AI 助手**：默认关闭。支持接入本机 Ollama / LM Studio 或自定义远程模型，按 `⌘ J` / `Ctrl J` 引用 `@配置` 生成带占位符的部署模板与交接清单。

## 下载

在 [GitHub Releases](https://github.com/nokuoo/nokuo/releases/latest) 或 [官网下载页](https://www.nokuo.xyz/zh-CN/download) 下载最新版（支持 macOS Apple Silicon / Intel、Windows x64、Linux amd64）。

也可以直接在 [官网首页](https://www.nokuo.xyz/zh-CN#workspace-demo) 免安装体验真实桌面端交互预览。

## 文档与安全

- [在线文档](https://www.nokuo.xyz/zh-CN/docs) · [安全与同步](https://www.nokuo.xyz/zh-CN/docs/security-and-storage) · [AI 助手指南](https://www.nokuo.xyz/zh-CN/docs/ai)
- [Security Policy](SECURITY.md) · [Privacy](PRIVACY.md) · [Contributing](CONTRIBUTING.md) · [Support](SUPPORT.md) · [Changelog](CHANGELOG.md)

## 反馈与联系

- Issues: [GitHub Issues](https://github.com/nokuoo/nokuo/issues)
- Email: `support@nokuo.xyz`
- X: [@NokuoApp](https://x.com/NokuoApp)
