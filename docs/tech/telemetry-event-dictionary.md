# Nokuo Desktop 遥测事件字典

> 本文档列出桌面端所有会上报到 analytics worker 的事件、触发点、字段和隐私边界。
> 新增埋点前请查阅本文档，避免传入敏感字段。

---

## 架构概览

```
Desktop (Pinia store)  →  POST /track  →  Cloudflare Worker  →  D1 (SQLite)
                                                                   ↓
                                                          Cron 每日聚合
                                                                   ↓
                                                          Admin Dashboard
```

- **客户端**：`src/stores/telemetry.ts`，Pinia store，事件先入 localStorage 队列，每 30s / 页面隐藏 / 卸载时 flush。
- **Worker**：`melon-monorepo/apps/analytics-worker/`，校验白名单 → 写入 `app_events` 表。
- **聚合**：Cron `5 0 * * *`（每日 00:05 UTC），写入 `daily_metrics`，清理 90 天前原始数据。

---

## 顶层字段（每条事件必带/选带）

| 字段 | 必填 | 类型 | 最大长度 | 说明 |
|---|---|---|---|---|
| `install_id_hash` | 是 | string | 128 | 本地随机 UUID 的 SHA-256 哈希，不读取机器码 |
| `session_id` | 否 | string | 80 | 每次 init 生成的会话 UUID |
| `event_name` | 是 | string | 80 | 事件名，必须在 Worker 白名单内 |
| `event_category` | 否 | string | 32 | `diagnostic` 或 `product` |
| `app_version` | 是 | string | 32 | `VITE_APP_VERSION` 或 `dev` |
| `app_channel` | 否 | string | 32 | 默认 `stable` |
| `platform` | 是 | string | 32 | `desktop` 或 `browser` |
| `os_version` | 否 | string | 80 | Tauri `@tauri-apps/plugin-os` 获取 |
| `arch` | 否 | string | 32 | Tauri `@tauri-apps/plugin-os` 获取 |
| `locale` | 否 | string | 32 | `navigator.language` |
| `error_code` | 否 | string | 80 | 错误码，仅 error 类事件使用 |
| `duration_ms` | 否 | number | - | 耗时毫秒，≥0 整数 |
| `payload` | 否 | object | - | 仅允许 3 个 key（见下方） |

### payload 白名单

Worker 端 `ALLOWED_PAYLOAD_KEYS` 仅放行以下 3 个字段，其余一律丢弃：

| Key | 类型 | 说明 |
|---|---|---|
| `sync_provider` | string | 同步提供商标识（s3/r2/minio 等） |
| `file_count_range` | string | 文件数量区间段 |
| `result` | string | 操作结果（success/failed） |

### 敏感字段黑名单

以下字段在客户端 `SENSITIVE_KEYS` 和 Worker `BLOCKED_PAYLOAD_KEYS` 双重拦截，**永远不会上报**：

```
content, title, path, vaultpath, vaultid, filename, bucket,
email, teamname, accesskey, secret, secretkey, secretaccesskey,
message, file_path, file_name, document_title, vault_content,
api_key, access_key, secret_key, token, password
```

---

## 事件白名单（Worker ALLOWED_EVENTS，共 21 个）

| 事件名 | 说明 |
|---|---|
| `app_start` | 应用启动 |
| `app_exit` | 应用退出 |
| `vault_create` | 创建 Vault |
| `vault_open` | 打开 Vault |
| `vault_lock` | 锁定 Vault |
| `vault_unlock` | 解锁 Vault |
| `sync_start` | 开始同步 |
| `sync_success` | 同步成功 |
| `sync_failed` | 同步失败 |
| `restore_start` | 开始恢复 |
| `restore_success` | 恢复成功 |
| `restore_failed` | 恢复失败 |
| `export_start` | 开始导出 |
| `export_success` | 导出成功 |
| `export_failed` | 导出失败 |
| `update_check` | 检查更新 |
| `update_available` | 有可用更新 |
| `update_download_start` | 开始下载更新 |
| `update_download_success` | 更新下载成功 |
| `error` | 通用错误（非白名单事件自动归入此名） |
| `crash` | 崩溃 |

---

## 当前实际上报的事件

### 1. `app_start` — 应用启动

| 属性 | 值 |
|---|---|
| **触发点** | `src/stores/telemetry.ts` → `init()` |
| **category** | `diagnostic` |
| **event_name** | `app_start` |
| **error_code** | — |
| **payload** | `{}`（`runtime`/`os_version`/`arch` 不在 payload 白名单中，但 `os_version`/`arch` 作为顶层字段上报） |

### 2. `sync_success` — 同步成功

| 属性 | 值 |
|---|---|
| **触发点** | `src/components/features/settings/SettingsView.vue` → `handleFullUpload()` / `handleFullDownload()` |
| **category** | `diagnostic` |
| **event_name** | `sync_success` |
| **error_code** | — |
| **payload** | `{ sync_provider: string, result: 'success' }` |

### 3. `sync_failed` — 同步失败

| 属性 | 值 |
|---|---|
| **触发点** | `src/components/features/settings/SettingsView.vue` → `handleFullUpload()` / `handleFullDownload()` catch |
| **category** | `diagnostic` |
| **event_name** | `sync_failed` |
| **error_code** | — |
| **payload** | `{}`（`phase`/`message` 均被过滤） |

### 4. `restore_success` — 恢复成功

| 属性 | 值 |
|---|---|
| **触发点** | `src/views/RestoreVault.vue` → `handleRestore()` |
| **category** | `diagnostic` |
| **event_name** | `restore_success` |
| **error_code** | — |
| **payload** | `{ sync_provider: string, result: 'success' }` |

### 5. `restore_failed` — 恢复失败

| 属性 | 值 |
|---|---|
| **触发点** | `src/views/RestoreVault.vue` → `handleRestore()` catch |
| **category** | `diagnostic` |
| **event_name** | `restore_failed` |
| **error_code** | — |
| **payload** | `{ sync_provider: string }`（`message` 被过滤） |

### 6~11. 归入 `error` 的事件

以下事件名不在 Worker 白名单中，客户端 `normalizeEventForWorker` 会自动将其改写为 `event_name: 'error'`，原始事件名放入 `error_code` 字段。

| 原始事件名 | 触发点 | error_code | payload |
|---|---|---|---|
| `storage_connection_test_failed` | `RestoreVault.vue:330`、`SettingsView.vue:707` | `storage_connection_test_failed` | `{ sync_provider }` |
| `restore_remote_list_failed` | `RestoreVault.vue:357` | `restore_remote_list_failed` | `{ sync_provider }` |
| `storage_bucket_discovery_failed` | `use-s3-provider-config.ts:358` | `storage_bucket_discovery_failed` | `{ sync_provider }` |
| `vault_load_failed` | `vault.ts:483` | `manifest_load_failed` / `decrypt_failed` / `unsupported_manifest_version` / `unsupported_vault_config_version` / `permission_denied` / `not_found` | `{ result: 'failed' }` |
| `vault_unlock_failed` | `vault.ts:619,626,849` | `wrong_password` / `decrypt_failed` / `recovery_key_failed` / `unlock_failed` | `{ result: 'failed' }` |
| `account_service_unavailable` | `account.ts:111` | `account_service_unavailable` | `{}` |

---

## vault 错误码映射

`vault.ts` 中 `telemetryErrorCode()` 根据 error message 映射错误码：

| 匹配条件 | error_code |
|---|---|
| `ciphertext cannot be decrypted` | `decrypt_failed` |
| `unsupported manifest version` | `unsupported_manifest_version` |
| `unsupported vault config version` | `unsupported_vault_config_version` |
| 包含 `permission` | `permission_denied` |
| 包含 `not found` | `not_found` |
| 以上均不匹配 | 传入的 fallback 值 |

---

## 新增埋点检查清单

添加新事件时，按以下步骤操作：

1. **确认事件名在白名单内**：客户端 `WORKER_ALLOWED_EVENTS` 和 Worker `ALLOWED_EVENTS` 必须同时包含该事件名。不在白名单的事件会被归入 `error`。
2. **只传白名单 payload 字段**：`sync_provider` / `file_count_range` / `result`。其他字段会被 Worker 丢弃。
3. **绝不传敏感字段**：检查上方敏感字段黑名单。特别注意 `message`、`path`、`title`、`bucket` 等。
4. **使用 `result` 表示成功/失败**：值为 `success` 或 `failed`。
5. **使用 `error_code` 表示具体错误**：传顶层 `error_code` 属性（第二个参数传 `error_code` key），不要放在 payload 里。
6. **更新本文档**。
7. **确认 admin 后台能展示**：如果新事件需要在 overview 卡片展示，需同步修改 Worker `admin.ts` 和前端 `analytics-admin/page.tsx`。

---

## Admin Dashboard 当前展示口径

| 指标 | API 端点 | SQL 口径 |
|---|---|---|
| 今日下载 | `/admin/overview` | `COUNT(*) FROM download_events WHERE today` |
| 今日启动 | `/admin/overview` | `COUNT(*) FROM app_events WHERE event_name='app_start' AND today` |
| 今日活跃设备 (DAU) | `/admin/overview` | `COUNT(DISTINCT install_id_hash) FROM app_events WHERE today` |
| 同步成功 | `/admin/overview` | `COUNT(*) WHERE event_name='sync_success' AND today` |
| 同步失败 | `/admin/overview` | `COUNT(*) WHERE event_name='sync_failed' AND today` |
| 错误事件 | `/admin/overview` | `COUNT(*) WHERE event_name IN ('error','crash') AND today` |
| 功能事件排行 | `/admin/events` | `GROUP BY event_name ORDER BY count DESC LIMIT 50` |
| 错误码排行 | `/admin/errors` | `GROUP BY COALESCE(error_code, event_name) WHERE event_name IN ('error','crash') OR error_code IS NOT NULL` |

> **注意**：`restore_success` / `restore_failed` 当前仅在事件排行（`/admin/events`）中可见，overview 卡片未单独展示。如需在首页展示恢复指标，需同步修改 Worker `admin.ts` 和前端页面。
