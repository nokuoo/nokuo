# Nokuo

Nokuo 是一个本地优先、端到端加密的开发者资源工作台，用于管理笔记、代码片段、服务凭证、环境变量、部署配置和团队协作资料。客户端仓库只包含桌面端和本地能力，官方账号、计费和托管同步服务不在本仓库内。

![欢迎页](docs/screenshots/desktop-welcome.png)

## 功能

- 本地 Vault：主密码加密，恢复密钥离线保存。
- 开发者工作台：结构化管理数据库、Redis、对象存储、Web 服务、账号、证书、环境变量等资源。
- 导入与识别：支持粘贴识别、结构化导入、审阅后写入。
- 自托管同步：支持本地同步目录和 S3 兼容对象存储，远端只保存密文。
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

编辑器通过 Git 子目录安装，固定到具体提交。当前使用私有 Gitea 地址，因此本地安装需要有权访问 `wangjie/nokuo-editor` 的 SSH 密钥，GitHub Actions 需要 `NOKUO_EDITOR_GIT_SSH_KEY` Secret。

**开源后**：编辑器仓库公开时，执行 `node scripts/switch-editor-to-public.mjs https://github.com/<org>/nokuo-editor.git` 切换到 HTTPS 地址，并移除 CI 中的 SSH 配置步骤。详见 `docs/open-source-checklist.md`。项目根目录的 `.npmrc` 只保存构建配置，账号凭据应放在用户级配置中。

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

Nokuo 支持两类自托管同步：

- 本地同步目录：把 Vault 放在 iCloud、OneDrive、Syncthing、NAS 同步目录等位置。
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
