# Nokuo 发布、更新与用户统计审计

审计日期：2026-11-18
范围：`nokuo-nokuo_desktop`、`nokuo-melon-monorepo/apps/analytics-worker`、`nokuo-melon-monorepo/apps/web` 的 Analytics Admin。
参考实施目标：自动发布、R2 分发、客户端更新、安装实例统计、开源发布。

## 一、结论

现有系统已经具备完整的主链路：Tauri updater、签名构建、GitHub Actions 多平台构建、R2 上传、Worker 版本/下载/统计 API、管理后台和多应用支持。

距离目标的主要缺口不是“从零搭”，而是：
1. 版本清单、下载回退、历史保留和发布校验还不完整。
2. 统计模型仍以“事件表”为主，缺少 installations / activity / update 事件以及 DAU/WAU/MAU/留存口径。
3. Nokuo 客户端的隐私开关与每日活跃去重需要补齐；DevStack Pro 尚无统计客户端。
4. 开源前需要处理私有依赖和许可证/秘密信息问题。

## 二、现有能力

### 2.1 自动构建与发布

- `.github/workflows/release.yml`
  - 支持手动输入版本或推送 `v*` tag。
  - 矩阵构建：Ubuntu 22.04、Windows、macOS Intel、macOS ARM。
  - 使用 `build-tauri-updater.mjs` 生成临时 Tauri 配置，注入 updater 公钥/endpoint 并开启 `createUpdaterArtifacts`。
  - 使用 `TAURI_SIGNING_PRIVATE_KEY` 生成 `.sig`。
  - 上传 GitHub Release，并通过 `NOKUO_PUBLIC_REPO_TOKEN` 同步到公开仓库 `nokuoo/nokuo`。
  - 上传 R2 并写入 Worker 发布元数据。
- `.github/workflows/ci.yml`
  - 前端单元测试、Web 构建、Rust `cargo check`。
- `scripts/`
  - `build-tauri-updater.mjs`
  - `publish-release-assets.mjs`（R2 上传 + SHA256SUMS.txt）
  - `publish-worker-release-metadata.mjs`（写 Worker）
  - `publish-release.mjs`（本地收集 + 串联上传）
- R2 前缀：`apps/{app}/releases/v{version}/...`
- 当前版本号来源：`package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`，暂无自动 bump 脚本。

### 2.2 客户端更新

- `src-tauri/Cargo.toml`、`src-tauri/src/main.rs` 接入 `tauri-plugin-updater` 和 `tauri-plugin-process`。
- `tauri.conf.json` 保留空 pubkey，普通构建不注入正式更新源。
- `src/services/update-service.ts`：检查、版本/说明展示、下载进度、安装、重启、endpoint/签名错误提示。
- 标题栏更新按钮 + 设置页 `UpdateSetting.vue`。
- 发布构建通过 `VITE_ENABLE_AUTO_UPDATE_CHECK=true` 开启启动静默检查。

### 2.3 Worker 与 D1

- 路由：`/apps/{app}/updates/...`、`/apps/{app}/download/...`、`/apps/{app}/track`，旧路径默认 `nokuo`。
- `0004_multi_app.sql` 已为 `releases`、`release_versions`、`download_events`、`app_events`、`daily_metrics` 增加 `app` 维度。
- 当前表：`releases`、`release_versions`、`download_events`、`app_events`、`daily_metrics`、`admin_tokens`、`admin_accounts`、`release_audit_logs`、`acme_*`（与更新无关）。
- 下载路由优先读 `releases`，兼容旧 `release_versions`；记录 `download_events` 后 302 到 R2。
- 管理 API 支持 `app` 过滤；后台可切换 Nokuo / DevStack Pro。

### 2.4 客户端统计

- `src/stores/telemetry.ts`
  - 本地生成随机 installationId，上报前 SHA-256 哈希为 `install_id_hash`。
  - 诊断事件与产品分析事件分开，默认均关闭。
  - 本地队列、分批上报、visibility/beforeunload beacon、失败重试。
  - 事件白名单与 payload 脱敏。
- `TelemetrySetting.vue`
  - 提供诊断开关、匿名 ID 展示/重置。
  - **产品分析开关已存在 store，但设置页未暴露。**
- 仅上报 `app_start` 等事件，没有客户端每日活跃去重；DAU 目前由服务端对当天 `app_start` 去重计算。

## 三、与实施方案的差距

| 方案要求 | 现状 | 差距 |
| --- | --- | --- |
| 版本 API `/api/v1/releases/...` | 现有 Tauri updater `/apps/{app}/updates/...` | 不建议替换；可新增只读版本 API |
| 版本 JSON + assets 映射 | 现有 flat updater manifest | 缺少 `release.json` / asset 列表 |
| SHA256SUMS + 签名 | R2 有 SHA256SUMS.txt；每个安装包有 .sig | 无 SHA256SUMS.sig；发布流程未强制校验文件数量/大小 |
| R2 目录 `releases/v...` | 现为 `apps/{app}/releases/v...` | 多应用需要保留 app 前缀，可文档化 |
| 下载 HEAD / Range / 备用源 | 302 到 R2；R2 自身支持 Range；无 HEAD、无 GitHub 回退 | 需要增加 HEAD、备用源和失败回退 |
| 历史版本保留策略 | 仅清理同一版本内的陈旧文件 | 无“最近 N 个版本 / Stable / Dry Run”策略 |
| 安装实例表 | 只有 `app_events` 中的 `install_id_hash` | 缺 `installations`、`activity_events`、`update_events` |
| DAU / WAU / MAU | 只有“今日活跃设备” | 缺 WAU、MAU、趋势、留存 |
| 下载完成 / 更新完成 | 只有下载请求与 updater 事件 | 下载完成依赖客户端回报；升级成功率未统计 |
| 隐私开关 | 诊断开关有；产品分析开关无 UI | 需要补齐产品分析开关与隐私说明 |
| 每日活跃去重 | 无客户端日去重 | 服务端可去重，但方案要求客户端每天最多一次 |
| 管理后台 | Nokuo 专属 sync 指标 + 通用下载/事件 | 缺 DAU/WAU/MAU、留存、版本升级进度 |
| 开源 | 公开 Release 镜像 + GPL-3.0 LICENSE | `@nokuo/editor` 为私有 SSH 依赖；monorepo 是否开源需确认 |

## 四、需要修改的文件

### 发布与分发

- `.github/workflows/release.yml`：增加发布前完整性校验、SHA256SUMS.sig（如采用）、失败重试、release.json。
- `scripts/publish-release-assets.mjs`：上传后读回校验、记录资产清单。
- `scripts/publish-worker-release-metadata.mjs`：生成/上传 `release.json`，补充备用源 URL。
- `apps/analytics-worker/src/routes/download.ts`：HEAD、备用源、错误码。
- `apps/analytics-worker/src/routes/releases.ts`：可选新增只读 `/api/v1/releases`，保留现有 updater。
- 新增 `scripts/cleanup-releases.mjs`：保留策略 + Dry Run + 日志。

### 统计

- `apps/analytics-worker/migrations/0005_analytics_instances.sql`：`installations`、`activity_events`、`update_events`（或明确复用 `app_events` 的方案）。
- `apps/analytics-worker/src/routes/track.ts`：install_id 校验、每日去重、update 事件。
- `apps/analytics-worker/src/routes/admin.ts`：DAU/WAU/MAU、安装实例、留存、版本升级。
- `apps/analytics-worker/src/jobs/aggregate.ts`：新增安装/活跃/留存指标。
- `apps/web/src/app/[lang]/analytics-admin/page.tsx`：指标卡、趋势、留存与版本升级区块。
- `nokuo-nokuo_desktop/src/stores/telemetry.ts`：产品分析开关、每日活跃去重、app_installed/app_updated。
- `nokuo-nokuo_desktop/src/components/features/settings/TelemetrySetting.vue`：暴露产品分析开关。
- `nokuo-nokuo_desktop/src/services/update-service.ts`：update_checked / update_completed 统计事件接入。

## 五、开源前必须处理

1. `@nokuo/editor` 目前通过 `git+ssh://git@fn.codingguy.cn...` 引入；公开构建会失败。需要开源该包、发布到 npm，或改为 monorepo/源码 vendor。
2. 确认 `nokuo-melon-monorepo` 的许可证与 Worker 代码可公开。
3. 继续把密钥放在 GitHub Secrets；`.env.release.local` 不进入仓库。
4. 检查公开 Release 镜像 token（`NOKUO_PUBLIC_REPO_TOKEN`）权限范围。
5. 增加 SECURITY.md、贡献指南和发布说明模板。

## 六、建议实施顺序

1. **发布加固**：release.json、完整性校验、HEAD/备用源、保留策略。
2. **统计模型**：installations/activity/update 表，DAU/WAU/MAU/留存 API 与后台。
3. **客户端统计**：产品分析开关、每日活跃去重、更新事件；DevStack Pro 同步接入。
4. **开源整理**：私有依赖、许可证、秘密扫描、CI 公开构建。


## 七、开源范围（2026-11-18 确定）

只开源桌面端 `nokuo-nokuo_desktop` 与 `nokuo-editor`；`nokuo-melon-monorepo` 的官网、服务端、Analytics Worker 与 D1/R2 基础设施保持私有。

因此本文中涉及 `apps/analytics-worker` 与 `apps/web` 的改造清单属于内部记录，不随桌面端仓库公开。桌面端仓库只保留客户端统计上报、更新检查与公开的 `api.nokuo.xyz` 地址。
