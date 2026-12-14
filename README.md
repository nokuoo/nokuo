# Nokuo

**配环境、切项目，不用再去聊天记录里翻配置。**

[English](README.en-US.md) · [官网与在线体验](https://www.nokuo.xyz/zh-CN#workspace-demo) · [下载最新版](https://github.com/nokuoo/nokuo/releases/latest) · [官网下载页](https://www.nokuo.xyz/zh-CN/download) · [帮助文档](https://www.nokuo.xyz/zh-CN/docs)

Nokuo 是一款开源、本地优先的开发者配置与密钥工作台。把数据库连接、SSH 凭据、API Key、域名、环境变量和部署配置按项目加密收进本机：粘贴连接串自动拆出字段，开发和部署时按字段复制或一键导出 `.env`——无需注册账号，开箱即用。

> 本仓库是 Nokuo 的桌面客户端源码（`GPL-3.0-only`），不包含官方账号、计费或托管同步的服务端代码。

![Nokuo 桌面工作台](docs/screenshots/desktop-dev-workspace.png)

## 为什么选择 Nokuo

普通密码管家适合保存网站登录账号，但开发配置通常散落在聊天记录、旧项目 `.env`、备忘录和云控制台里，需要更贴合开发工作流的结构：

- **按项目结构化管理**：为数据库、Redis、SSH 服务器、API Key、对象存储、域名、证书和环境变量提供专用字段，区分开发 / 测试 / 生产环境，个人账号与项目配置分离。
- **粘贴即识别 & 批量导入**：直接粘贴数据库连接串或导入 `.env`、JSON、YAML、SSH Config，自动拆出主机、端口、账号与密钥，核对后入库。
- **存一次，到处直接用**：单字段或完整连接串一键复制；按项目预览并一键导出 `.env` 或 Docker Compose 环境变量片段；桌面端可直接从服务器配置拉起 SSH 终端。
- **零门槛本地加密**：无需注册即可创建本地加密库（Vault）。主密码经 Argon2id 派生密钥，内容采用 XChaCha20-Poly1305 加密，登录 Refresh Token 存入系统钥匙串（OS Keychain），支持离线恢复密钥。
- **三种同步方式自选 + 团队共享**：支持纯离线、本地同步目录（iCloud / OneDrive / Syncthing / NAS）、自备 S3 兼容存储（Cloudflare R2 / 阿里云 OSS / MinIO）或 Nokuo 账号云同步；支持独立加密团队空间。
- **可选的脱敏 AI 助手**：默认关闭，不强依赖任何模型。开启后支持接入本机 Ollama / LM Studio 或自定义远程模型，在工作台按 `⌘ J` / `Ctrl J` 用 `@配置` 生成带占位符的 `.env` / Docker 模板与交接说明（默认脱敏，可开启发送前逐次确认）。

## 界面预览

可直接前往 **[官网首页在线体验真实桌面端界面](https://www.nokuo.xyz/zh-CN#workspace-demo)**（纯内存示例数据，无需安装），或查看下方界面截图：

| AI 助手（`@配置` 脱敏生成模板） | 粘贴识别 |
| --- | --- |
| ![AI 助手](docs/screenshots/desktop-ai-assistant.png) | ![粘贴识别](docs/screenshots/desktop-paste-result.png) |

| 设置与 AI / 同步配置 | 工作台总览 |
| --- | --- |
| ![设置界面](docs/screenshots/desktop-settings-sync-ready.png) | ![工作台总览](docs/screenshots/desktop-dev-workspace.png) |

## 下载与安装

在 [GitHub Releases](https://github.com/nokuoo/nokuo/releases/latest) 或 [官网下载页](https://www.nokuo.xyz/zh-CN/download) 获取最新安装包：

- **macOS**：Apple Silicon (`aarch64`) / Intel (`x64`) `.dmg`
- **Windows**：`x64` 安装包 (`.exe`)
- **Linux**：`amd64` `.deb` / AppImage

## 安全模型与同步边界

Nokuo 的安全边界是客户端本地加密。远端对象存储、云盘同步工具和官方服务都不应被视为可信明文存储：

- 主密码与恢复密钥仅在本地使用，服务端无法恢复 Vault 内容。
- 开启账号同步或 S3 同步时，远端仅保存加密后的 Vault 副本与必要同步元数据（详见 [docs/self-hosted-sync.md](docs/self-hosted-sync.md)）。
- 隐私诊断默认关闭。

更多细节请阅读 [SECURITY.md](SECURITY.md)、[PRIVACY.md](PRIVACY.md) 与 [安全白皮书](docs/tech/05-安全白皮书.md)。

## 本地开发与构建

环境要求：Node.js 24（见 `.nvmrc`）、pnpm 9.15+、Rust stable 及 Tauri 2 对应平台依赖。

```bash
pnpm install
pnpm dev              # 启动前端开发服务
pnpm dev:browser      # 纯浏览器内存预览模式
pnpm tauri:dev        # 启动 Tauri 桌面端开发模式
pnpm test:unit        # 运行前端单元测试
pnpm build:web        # 类型检查并构建 Web 静态产物
pnpm tauri:build      # 打包桌面端安装包
```

> 编辑器依赖 `@nokuo/editor` 为独立公开仓库，通过 HTTPS 固定提交安装，无需任何 SSH 密钥。本地开发默认不上报任何埋点（如需自测埋点，可复制 `.env.example` 为 `.env.local` 并配置 `VITE_ANALYTICS_BASE_URL`）。发版与自动更新配置见 [docs/release.md](docs/release.md)。

## 许可证与商标

客户端源码采用 `GPL-3.0-only` 许可证。源码许可证不授予 Nokuo 名称、Logo、图标、签名证书、官方更新通道、官方域名或官方托管服务的使用权，详见 [TRADEMARK.md](TRADEMARK.md)。

问题反馈与建议请提交 [GitHub Issues](https://github.com/nokuoo/nokuo/issues)，或联系 `support@nokuo.xyz`。
