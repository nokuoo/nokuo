# Nokuo — 本地优先的开发者密钥保险库

Nokuo 是一款桌面应用，用来按项目管理 API 密钥、SSH 凭据、数据库连接、环境变量和部署配置。无需账号即可创建和使用本地加密库（Vault）。需要跨设备时，可选择本地文件夹、Nokuo 账号同步或自备 S3 兼容对象存储；开启同步后，远端保存的是加密副本和必要元数据。

[官网](https://www.nokuo.xyz/zh-CN) · [下载安装包](https://www.nokuo.xyz/zh-CN/download) · [帮助文档](https://www.nokuo.xyz/zh-CN/docs) · [历史版本](https://github.com/nokuoo/nokuo/releases)

本仓库是 Nokuo 的桌面客户端，不包含官方账号、计费或托管同步的服务端代码。

![欢迎页](docs/screenshots/desktop-welcome.png)

## 功能

- 本地 Vault：主密码加密，恢复密钥离线保存。
- 开发者工作台：结构化管理数据库、Redis、对象存储、Web 服务、账号、证书、环境变量等资源。
- 导入与识别：支持粘贴识别、结构化导入、审阅后写入。
- 可选同步：支持本地文件夹、Nokuo 账号同步和自备 S3 兼容对象存储。每个 Vault 同时使用一种同步方式。
- 隐私默认关闭：匿名诊断默认关闭，创建 Vault 时可选择开启诊断；桌面端当前不开放产品统计开关。

## 截图

![工作台](docs/screenshots/desktop-dev-workspace.png)

![存储设置](docs/screenshots/desktop-settings-storage.png)

![同步就绪](docs/screenshots/desktop-settings-sync-ready.png)

![恢复远端列表](docs/screenshots/desktop-restore-vault-remote-list.png)

![导入审阅](docs/screenshots/desktop-import-step3-review.png)

![粘贴识别结果](docs/screenshots/desktop-paste-result.png)

![导出环境变量](docs/screenshots/desktop-export-env.png)

## 安装

在[官网下载页](https://www.nokuo.xyz/zh-CN/download)选择 Windows、macOS（Apple Silicon / Intel）或 Linux 安装包。

Tauri updater 已接入。普通本地构建只生成手动安装包；正式自动更新包需要签名密钥和 HTTPS updater endpoint，详见 [docs/release.md](docs/release.md)。

常见产物位置：

- Windows: `src-tauri/target/release/bundle/nsis/`
- macOS: `src-tauri/target/release/bundle/dmg/`
- Linux: `src-tauri/target/release/bundle/`

## 开发

环境要求：

- Node.js 24.14.0，参考 `.nvmrc`
- pnpm 9.15.9
- Rust stable
- Tauri 2 所需平台依赖

编辑器（`@nokuo/editor`）是独立公开仓库，通过 Git 子目录以 HTTPS 安装并固定到具体提交，无需任何 SSH 密钥。项目根目录的 `.npmrc` 只保存构建配置，账号凭据应放在用户级配置中。

本地埋点配置：

- 复制 `.env.example` 到 `.env.local`
- 在 `.env.local` 里设置 `VITE_ANALYTICS_BASE_URL`
- 不填这个值时，本地 dev 不会上报埋点

```bash
pnpm install
pnpm dev
pnpm tauri:dev
```

构建 Web 资源：

```bash
pnpm build:web
```

运行单元测试：

```bash
pnpm test:unit
```

桌面端打包：

```bash
pnpm tauri:build
```

正式自动更新构建：

```bash
NOKUO_UPDATER_PUBKEY="..." NOKUO_UPDATER_ENDPOINTS="https://updates.nokuo.com/{{target}}/{{arch}}/{{current_version}}" pnpm tauri:build:updater
```

CI/CD 发版由 `.github/workflows/release.yml` 自动完成，构建结果会同时进入 R2 和 GitHub Release。手动打包仍然使用 `pnpm tauri:build`。

## 同步

Nokuo 支持三种同步方式，请在「设置 → 同步」选择其中一种：

- 本地同步目录：把 Vault 放在 iCloud、OneDrive、Syncthing、NAS 同步目录等位置。
- 账号同步：登录后由 Nokuo 托管加密副本，无需自备存储。换设备恢复后仍用 Vault 主密码解锁。
- S3 兼容对象存储：支持 AWS S3、Cloudflare R2、阿里云 OSS、MinIO 等兼容服务。

同步只上传加密后的 Vault 文件和必要元数据，不上传明文文档、主密码、恢复密钥或对象存储密钥。详细配置见 [docs/self-hosted-sync.md](docs/self-hosted-sync.md)。

## 安全

Nokuo 的安全边界是客户端本地加密。远端对象存储、同步工具和官方服务不应被视为可信明文存储。请阅读：

- [SECURITY.md](SECURITY.md)
- [PRIVACY.md](PRIVACY.md)
- [docs/tech/05-安全白皮书.md](docs/tech/05-安全白皮书.md)

## 文档入口

- [项目说明](docs/项目说明.md)
- [自托管同步](docs/self-hosted-sync.md)
- [Release 流程](docs/release.md)
- [本地 TODO](docs/TODO.md)
- [贡献指南](CONTRIBUTING.md)

## 许可证和商标

客户端代码使用 `GPL-3.0-only`。源码许可证不授予 Nokuo 名称、Logo、图标、签名证书、官方更新通道、官方域名或官方托管服务的使用权。商标规则见 [TRADEMARK.md](TRADEMARK.md)。
