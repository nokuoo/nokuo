# Release 流程

当前状态：手动打包和手动发布都可用，Tauri updater 已接入。CI/CD 已可自动构建、同步到 R2，并发布 GitHub Release assets。正式自动更新包必须使用签名密钥和 HTTPS updater endpoint 构建。

## 1. 发布前检查

1. 确认版本号一致：
   - `package.json`
   - `src-tauri/tauri.conf.json`
   - `src-tauri/Cargo.toml`
2. 确认更新配置只在正式构建时注入：
   - 普通本地构建保留 `src-tauri/tauri.conf.json` 里的空 `plugins.updater.pubkey` 占位，不写入正式 endpoint 或公钥。
   - 正式更新构建使用 `pnpm tauri:build:updater` 注入 endpoint 和公钥。
3. 清理临时文件：
   - `tmp-*.png`
   - `tmp-*.env`
   - `dev-browser.*.log`
4. 先跑基础校验：

```bash
pnpm install
pnpm test:unit
pnpm build:web
```

Rust 侧再跑一次：

```bash
cd src-tauri
cargo check
```

## 2. 本地打包

本地打包只负责产出可安装包，不负责生成 updater artifact，也不要求你配置正式签名私钥。

### Windows

```bash
pnpm tauri:build
```

常见产物：

```text
src-tauri/target/release/bundle/nsis/*.exe
src-tauri/target/release/bundle/msi/*.msi
```

### macOS

```bash
pnpm tauri:build
```

常见产物：

```text
src-tauri/target/release/bundle/dmg/*.dmg
src-tauri/target/release/bundle/macos/*.app
```

### Linux

```bash
pnpm tauri:build
```

常见产物：

```text
src-tauri/target/release/bundle/appimage/*.AppImage
src-tauri/target/release/bundle/deb/*.deb
src-tauri/target/release/bundle/rpm/*.rpm
```

不同平台的系统依赖会影响构建结果。正式发版前建议在 CI 里固定构建环境。
Linux 打包还需要 `xdg-utils`，否则 AppImage 这一步可能会因为找不到 `xdg-open` 失败。

## 3. Updater 签名密钥

首次发布前生成 updater 密钥对：

```bash
pnpm tauri signer generate -w ~/.tauri/nokuo-updater.key
```

生成后会得到：

```text
~/.tauri/nokuo-updater.key      # 私钥，必须保密
~/.tauri/nokuo-updater.key.pub  # 公钥，可用于客户端校验更新包签名
```

私钥不要提交到仓库。CI 中使用这些环境变量：

```bash
TAURI_SIGNING_PRIVATE_KEY="私钥内容或私钥文件路径"
TAURI_SIGNING_PRIVATE_KEY_PASSWORD="私钥密码"
NOKUO_UPDATER_PUBKEY="公钥内容"
NOKUO_UPDATER_ENDPOINTS="https://api.nokuo.xyz/updates/{{target}}/{{arch}}/{{current_version}}"
```

`NOKUO_UPDATER_ENDPOINTS` 支持多个 HTTPS endpoint，用英文逗号分隔。不要使用 `example.com`、`localhost` 或 `127.0.0.1` 作为正式 endpoint。

### 多应用发布

Analytics Worker 现在支持 `nokuo` 与 `devstackpro` 两个应用，发布脚本通过 `APP_ID`（或 `--app`）区分：

```bash
# 默认 nokuo
pnpm release:publish --version 1.0.13
# DevStack Pro
APP_ID=devstackpro pnpm release:publish --version 0.1.1
```

- R2 前缀：`apps/{app}/releases/v{version}/...`。
- 更新接口：`https://api.nokuo.xyz/apps/{app}/updates/{{target}}/{{arch}}/{{current_version}}`。
- 旧的 `/updates/...` 与 `/releases/...` 前缀继续按 `nokuo` 工作。
- 两个应用应使用各自独立的 updater 密钥对，不要共用私钥。

## 4. 正式发布打包

正式自动更新包使用：

```bash
NOKUO_UPDATER_PUBKEY="$(cat ~/.tauri/nokuo-updater.key.pub)" \
NOKUO_UPDATER_ENDPOINTS="https://api.nokuo.xyz/updates/{{target}}/{{arch}}/{{current_version}}" \
TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/nokuo-updater.key)" \
TAURI_SIGNING_PRIVATE_KEY_PASSWORD="replace-with-secret" \
pnpm tauri:build:updater
```

Windows PowerShell：

```powershell
$env:NOKUO_UPDATER_PUBKEY = Get-Content "$HOME\.tauri\nokuo-updater.key.pub" -Raw
$env:NOKUO_UPDATER_ENDPOINTS = "https://api.nokuo.xyz/updates/{{target}}/{{arch}}/{{current_version}}"
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$HOME\.tauri\nokuo-updater.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "replace-with-secret"
pnpm tauri:build:updater
```

该命令会：

- 校验 updater 公钥和 endpoint 不为空。
- 拒绝 `example.com`、`localhost`、`127.0.0.1`。
- 生成临时 Tauri 配置，不把正式 endpoint 或公钥写回仓库。
- 开启 `bundle.createUpdaterArtifacts=true`。
- 默认沿用仓库里的 `bundle.targets`，GitHub 发版会同时产出可安装包和 updater artifact；如果要临时缩小范围，可以设置 `NOKUO_RELEASE_BUNDLE_TARGETS`。
- 设置 `VITE_ENABLE_AUTO_UPDATE_CHECK=true`，正式包启动后可静默检查更新。

## 5. 完整手动发布流程

当 GitHub Actions 额度不足、需要自己在本地或多台机器上打包时，按下面顺序执行。手动发布和 GitHub Actions 使用同一套变量名，只是本地从 `.env.release.local` 读取，GitHub 从 Secrets 读取。

补充说明：

- `.env.local`：给本地日常开发用，Vite 本地开发会读取这里的 `VITE_*` 变量。
- `.env.release.local`：给本地手动发布和 `pnpm tauri:build:updater` 用，发布脚本会自动读取这里的变量。
- `VITE_ANALYTICS_BASE_URL`：桌面端匿名诊断的构建时注入地址。正式包要能上报诊断数据，除了用户在设置里开启诊断外，还必须在构建时提供这个变量。
- `VITE_APP_VERSION`：不需要手动维护，正式构建会自动从仓库 `package.json` 的版本号注入。

### 5.1 准备本地发布环境变量

复制模板：

```bash
cp .env.release.example .env.release.local
```

编辑 `.env.release.local`，至少填写这些值：

```env
NOKUO_UPDATER_PUBKEY=
NOKUO_UPDATER_ENDPOINTS=https://api.nokuo.xyz/updates/{{target}}/{{arch}}/{{current_version}}
TAURI_SIGNING_PRIVATE_KEY=
TAURI_SIGNING_PRIVATE_KEY_PASSWORD=

NOKUO_R2_ACCOUNT_ID=
NOKUO_R2_BUCKET=
NOKUO_R2_ACCESS_KEY_ID=
NOKUO_R2_SECRET_ACCESS_KEY=
NOKUO_DOWNLOAD_BASE_URL=https://api.nokuo.xyz/download

NOKUO_ANALYTICS_API_BASE_URL=https://api.nokuo.xyz
NOKUO_ANALYTICS_ADMIN_TOKEN=
```

`.env.release.local` 已被 `.gitignore` 忽略，不能提交。脚本会自动读取 `.env.release.local` 和 `.env.release`，不需要写 `export`。如果系统环境变量已经存在，脚本不会覆盖它，所以 GitHub Actions 中的 Secrets 仍然优先。

如果你要让本地执行的 `pnpm tauri:build:updater` 也带上匿名诊断上报地址，可以直接在 `.env.release.local` 里增加：

```env
VITE_ANALYTICS_BASE_URL=https://api.nokuo.xyz
```

这会被 `scripts/lib/load-release-env.mjs` 读入，并在打包时传给 `pnpm tauri build`。如果你只想影响本地开发，不影响发布脚本，则把它写到 `.env.local`。

应用版本不需要在这里单独设置，前端构建会自动从 `package.json` 读取版本号并注入到 `app_version`。

### 5.2 按平台分别打包

Tauri 正式安装包需要在对应系统上构建。每个平台都执行：

```bash
pnpm install --frozen-lockfile
pnpm tauri:build:updater
```

常见产物：

```text
Windows: src-tauri/target/release/bundle/nsis/*.exe
Windows: src-tauri/target/release/bundle/nsis/*.exe.sig
Linux:   src-tauri/target/release/bundle/appimage/*.AppImage
Linux:   src-tauri/target/release/bundle/appimage/*.AppImage.sig
macOS:   src-tauri/target/release/bundle/macos/*.app.tar.gz
macOS:   src-tauri/target/release/bundle/macos/*.app.tar.gz.sig
```

如果只发布某个平台，也可以只收集该平台产物；Worker 会按 `platform + arch + channel` 更新对应记录，不会影响其他平台。但正式发版建议一次收齐所有平台。

### 5.3 收集所有平台产物

在发布机器上创建统一目录：

```bash
rm -rf release-artifacts
mkdir -p release-artifacts/windows release-artifacts/linux release-artifacts/macos-aarch64 release-artifacts/macos-x86_64
```

把各平台安装包和对应 `.sig` 复制进来。目录名或文件名需要能看出平台和架构，例如：

```text
release-artifacts/windows/Nokuo_1.0.6_x64-setup.exe
release-artifacts/windows/Nokuo_1.0.6_x64-setup.exe.sig
release-artifacts/linux/Nokuo_1.0.6_amd64.AppImage
release-artifacts/linux/Nokuo_1.0.6_amd64.AppImage.sig
release-artifacts/macos-aarch64/Nokuo_1.0.6_aarch64.app.tar.gz
release-artifacts/macos-aarch64/Nokuo_1.0.6_aarch64.app.tar.gz.sig
release-artifacts/macos-x86_64/Nokuo_1.0.6_x64.app.tar.gz
release-artifacts/macos-x86_64/Nokuo_1.0.6_x64.app.tar.gz.sig
```

`publish-worker-release-metadata.mjs` 会根据路径和文件名识别平台、架构，并要求安装包旁边有同名 `.sig`。

### 5.4 上传产物到 R2

如果要自动收集本机 `src-tauri/target/release/bundle` 里的产物，并一次完成 R2 上传和 Worker 更新数据发布，执行编排脚本：

```bash
pnpm release:publish -- --source release-artifacts --version 1.0.6
```

这个命令会先把安装包和同名 `.sig` 复制到 `release-artifacts`，再上传 R2，最后写 Worker。如果 R2 上传失败，会直接停止，不会写入更新记录。

如果 `release-artifacts` 已经由 GitHub Actions 或手动整理好，可以跳过自动收集：

```bash
pnpm release:publish -- --source release-artifacts --version 1.0.6 --no-collect
```

如果只想整理产物、不上传，可以先执行：

```bash
pnpm release:publish -- --source release-artifacts --version 1.0.6 --collect-only
```

也可以分开执行下面两步，便于失败后单独重跑某一步。

```bash
node scripts/publish-release-assets.mjs --source release-artifacts --version 1.0.6
```

这个脚本会把文件上传到：

```text
releases/v1.0.6/...
```

同时生成并上传 `SHA256SUMS.txt`，并删除同版本前缀下多余的旧文件。
删除范围只会落在当前上传到的顶层目录里，比如 `linux/` 或 `windows/`，不会把别的平台产物一起删掉。

### 5.5 写入 Worker 更新数据

R2 上传成功后再写 Worker：

```bash
node scripts/publish-worker-release-metadata.mjs --source release-artifacts --version 1.0.6
```

这个脚本会把每个平台的版本号、统计跳转下载地址、签名、checksum 和文件大小写入 Analytics Worker 的 `/admin/releases`，最终落到 D1。桌面端检查更新时读取的就是这些记录，实际下载会先经过 `/download/<platform>/<arch>/<version>?source=updater` 统计，再 302 到 R2 文件。

### 5.6 验证更新接口

发布后验证旧版本能看到新版本：

```bash
curl https://api.nokuo.xyz/updates/windows/x86_64/1.0.0
curl https://api.nokuo.xyz/updates/linux/x86_64/1.0.0
curl https://api.nokuo.xyz/updates/darwin/x86_64/1.0.0
curl https://api.nokuo.xyz/updates/darwin/aarch64/1.0.0
```

返回 JSON 中应包含新版本号、下载地址和 signature。如果没有可用更新，会返回 `204 No Content`。

### 5.7 可选：发布 GitHub Release

如果还要同步 GitHub Release，可以手动创建：

```bash
gh release create v1.0.6 $(find release-artifacts -type f | sort) \
  --repo nokuoo/nokuo \
  --title "Nokuo v1.0.6" \
  --generate-notes
```

如果要同时发私有仓库，把 `--repo` 换成 `nokuoo/nokuo-privite` 再执行一次。

## 6. 产物检查

### Hash 校验

Windows PowerShell：

```powershell
Get-FileHash .\src-tauri\target\release\bundle\nsis\Nokuo_*.exe -Algorithm SHA256
```

macOS/Linux：

```bash
shasum -a 256 src-tauri/target/release/bundle/**/*
```

把 SHA256 写入 GitHub Release 描述，或者单独上传 `SHA256SUMS.txt`。

### Updater 产物

正式更新包需要同时准备：

- 对应平台的安装包
- updater artifact
- `.sig`
- 远端更新清单或动态接口返回值

如果这次不发 updater artifacts，就明确标注用户需要手动下载安装包升级。

## 7. GitHub Release 发布

这部分保留给手动兜底或历史参考。

1. 确认 tag 名称与版本一致，例如 `v1.0.0`。
2. Release 标题使用 `Nokuo v1.0.0`。
3. 上传对应平台安装包。
4. 上传 updater artifacts，包括对应平台的更新包和 `.sig`、`latest.json` 等 Tauri 生成文件。
   - macOS 的 `.app.tar.gz` 可以用于自动更新；`.dmg` 是常规安装包。
   - Linux 的 `.AppImage` 可以直接运行并作为 updater payload；`.deb` 和 `.rpm` 是常规安装包。
   - Windows 这里同时保留 `.exe` 和 `.msi`。
5. 附上 SHA256 校验值。
6. 标注官方账号、计费、托管同步服务不在客户端仓库。
7. 确认 README 图片和文档链接在 GitHub 上可打开。

## 8. Updater Endpoint

Tauri updater endpoint 必须返回 JSON，并包含新版本下载地址和签名。典型结构：

```json
{
  "version": "1.0.1",
  "notes": "Release notes",
  "pub_date": "2026-06-23T00:00:00Z",
  "url": "https://api.nokuo.xyz/download/windows/x86_64/1.0.1?source=updater",
  "signature": "base64-signature"
}
```

如果没有可用更新，endpoint 可以返回 `204 No Content`。服务端应根据 `{{target}}`、`{{arch}}`、`{{current_version}}` 判断是否需要更新。

## 9. CI/CD 方案

推荐分成两条流水线：

1. `CI`：给 pull request 和 `main` 分支推送用，只做校验，不发版。
2. `Release Desktop`：给 tag `v*` 或手动触发用，按平台矩阵构建 updater 包。

对应 GitHub Actions 已放在 `.github/workflows/`：

- `ci.yml`：`pnpm install --frozen-lockfile`、`pnpm test:unit`、`pnpm build:web`、`cargo check`
- `release.yml`：`pnpm tauri:build:updater`，随后把同一批产物同步到 R2 并上传 GitHub Release assets

桌面端匿名埋点只有在构建时注入 `VITE_ANALYTICS_BASE_URL` 后才会真正上报到 analytics worker。当前 release workflow 已固定注入 `https://api.nokuo.xyz`，否则客户端会直接跳过上报，D1 自然不会有数据。

Release workflow 需要这些仓库 secret：

- `NOKUO_UPDATER_PUBKEY`
- `NOKUO_UPDATER_ENDPOINTS`
- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- `NOKUO_R2_ACCOUNT_ID`
- `NOKUO_R2_BUCKET`
- `NOKUO_R2_ACCESS_KEY_ID`
- `NOKUO_R2_SECRET_ACCESS_KEY`
- `NOKUO_PUBLIC_REPO_TOKEN`

R2 会保存正式下载安装包和 updater 相关文件，GitHub Release 则作为面向用户的下载入口和历史记录。后台发布页仍然保留，用来补录版本说明、对象路径和签名信息。
`NOKUO_PUBLIC_REPO_TOKEN` 用于把同一份 release 同步到 `nokuoo/nokuo`，方便公开仓库展示下载入口和发布历史。
