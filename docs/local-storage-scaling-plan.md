# 本地存储扩展性改造计划

> 目标：在不改变「文档内容 = 加密文件、同步 = S3 对象」这两个前提的情况下，
> 让单次保存的成本与文档总量解耦，并止住本地状态文件的无界增长。
>
> 适用范围：仅本地存储与本地状态。账号/托管同步是后续独立议题，不在本计划内。
>
> **状态（2026-11-13）**：Phase 1 / 2 / 3 已实施，Phase 0（基准测量）未单独进行。
> 实施中有几处偏离原计划，已在对应小节注明。

## 1. 结论先行

现在这套设计在**几百篇文档**规模下完全够用，不需要改动。

到**几千篇**时会出现三类问题，按严重程度排序：

1. `localSyncState` 会把用户编辑过的**每一篇文档的明文正文**长期保存在本地状态文件里，且每次入队都整体重新加密、重写。
2. 一次保存会触发**最多 5 次全量 manifest 加密 + 2 次全量 manifest 上传 S3**。
3. `manifest.enc` 是单块 JSON，任何一次保存都要序列化/加密/写入/上传整个库的元数据。

建议**先不做 SQLite**。原因见 §6：当前同步走 S3 对象存储，manifest 是一个可整体上传的密文对象；
换成 `.db` 会直接破坏这条链路，需要另造一套行级同步协议。拆文件比换数据库更贴合现状。

## 2. 瓶颈明细

### 2.1 localSyncState 无界增长（最严重）

`src/services/vault-remote-sync-service.ts:663` 把 `baseContent` 写进 `docs` 记录：

```ts
localState.docs[operation.docId] = {
  ...previousDocState,
  baseContent: previousDocState?.baseContent ?? item.baseContent,  // 这里
  ...
}
```

- `baseContent` 是文档的**完整明文**。用户编辑过的每篇文档都会永久留一份在这里。
- `docs` 记录只在「远端已不存在该文档」时清理（`remote-sync:933-940`、`remote-sync:1044-1048`）。
  本地 `purgeDocument`（`vault-storage-service.ts:428`）删了 manifest 条目，却不会删 `localState.docs`，
  所以纯本地删除、或仓库从未开启过 S3 同步时，`baseContent` 只增不减。
- `src/services/vault-remote-sync-service.ts:173` 的 `persistLocalSyncState` 每次都把**整个**
  `localSyncState`（含全部 `docs.baseContent` + outbox 里 `content`/`baseContent`/`base64Data`）
  重新加密、base64，然后 `host.storage.setValue` 整体写入。
- 这份数据落在 `nokuo-state.json`（`src-tauri/src/storage.rs:127`），而 `store_get_value` / `store_set_value`
  每次都会 `load_store_state` **读取并解析整个文件**（`storage.rs:45`）。

后果：1,000 篇文档 × 平均 5 KB ≈ 5 MB 明文 → 约 6.7 MB 密文 base64，
每次保存都要重新加密这个量级的数据，并重写整个 `nokuo-state.json`。

### 2.2 单次保存的放大链

一次 `writeDocumentContent`（`vault-storage-service.ts:299`）实际发生：

| 步骤 | 位置 | 成本 |
|---|---|---|
| 读当前正文（为了算 baseContent） | `:310` | 1 次全文件读取 + 解密 |
| `saveManifest` 写盘 | `:329` → `:214` | 序列化 + 加密 + 原子写 **整个 manifest** |
| `enqueueUpload` | `:332` | 全量 `localSyncState` 加密 + 重写 |
| `enqueueManifest` | `:344` | 又一次全量 `localSyncState` 加密 + 重写 |
| flush `upload` 操作 | `remote-sync:536` | 上传正文 |
| flush `sync-manifest` 操作 | `remote-sync:570-572` | `saveManifest` 再写盘 **+ 重新 `serializeManifest` + 上传 S3** |
| flush 收尾发布 | `remote-sync:600-602` | `saveManifest` 再写盘 **+ 重新 `serializeManifest` + 再上传 S3** |

即：**5 次全量 manifest 加密、3 次整体写盘、2 次整体上传 S3**，只为了改一篇文档的 6 个字段。

### 2.3 单块 manifest

`serializeManifest`（`vault-storage-service.ts:110`）对整个 `state.manifest` 做 `JSON.stringify` + 加密。
manifest 里同时装着两类生命周期完全不同的数据：

- **树**：`nodes`、`expandedFolders`、`assets`，只在用户增删/拖动/展开时变化。
- **文档条目**：`docs[docId]`（`docKeyEnc`、`revision`、`revisionId`、`parentRevisionId`、`contentHash`、
  `lastWriterDeviceId`、`deleted`），**每次保存正文都会变**。

两者混在一个对象里，导致最热的写路径承担了最冷数据的成本。

### 2.4 次要项

- `updateIndex`（`:447`）在展开文件夹时也会全量写盘 + 全量上传。展开动作很频繁，这里应该只写本地、不触发 S3。
- `canPublishCurrentManifest`（`remote-sync:225`）每次 flush 收尾遍历全部文档，O(n)。
- 已删除条目只有 `purgeDocument` 才移除，墓碑会一直留在 manifest 里。
- `writeDocumentContent` 每次保存前都重读一遍当前正文（`:310`），可以缓存。

## 3. 目标与非目标

**目标**

- 保存一篇文档的成本为 O(1)：不随库内文档总数变化。
- `localSyncState` 体积只与「未同步/未解决的变更」相关，与库总量无关。
- 同步仍走现有 S3 对象布局，不要求用户迁移 vault。
- 保持向后兼容：旧 vault 能直接打开并自动升级。

**非目标**

- 不改成账号同步协议。
- 不改成 SQLite（见 §6 决策点）。
- 不改加密算法、密钥层级、`vault.json` 格式。

## 4. 分阶段计划

### Phase 0：先量出来（0.5 天）

没有数字不动结构。加一个仅 dev 生效的诊断，落在现有 logger 里：

```ts
// src/services/storage-metrics.ts
export interface StorageMetrics {
  docCount: number
  manifestPlainBytes: number
  manifestCipherBytes: number
  serializeMs: number
  localSyncStateBytes: number
  localSyncStateDocsWithBaseContent: number
  outboxBytes: number
}
```

- 每次 `serializeManifest` 和 `persistLocalSyncState` 记录耗时与字节数。
- 设置页「存储」区块展示当前库的文档数 / manifest 大小 / 本地同步状态大小。
- 加一个脚本化基准：生成 N ∈ {100, 1000, 5000, 10000} 篇文档的合成 vault，
  测 `writeDocumentContent` 的 p50/p95。

产出：一张基线表，作为后续每阶段的对照。

### Phase 1：止血（不改文件格式，1–2 天）

这一阶段不碰磁盘布局，风险最低，能拿掉 80% 的浪费。

**1.1 序列化缓存 + 脏标记（已实施）**

```ts
let manifestVersion = 0
let cachedManifestBase64: string | null = null

export const mutateManifest = <T>(fn: () => T): T => {
  const result = fn()
  manifestVersion += 1
  cachedManifestBase64 = null
  return result
}

const serializeManifest = async () => {
  if (cachedManifestBase64) return cachedManifestBase64
  const plain = encoder.encode(JSON.stringify(state.manifest))
  cachedManifestBase64 = bytesToBase64(await cryptoService.encryptBytes(plain, state.masterKey!))
  return cachedManifestBase64
}
```

- 把所有对 `state.manifest` 的写操作收口到 `mutateManifest`（约 10 处：`ensureDocumentEntry`、
  `writeDocumentContent`、`deleteDocument`、`restoreDocument`、`purgeDocument`、`updateIndex`、
  merge 回写等）。
- `saveManifest` 返回它写下的 base64，调用方直接复用，不再二次 `serializeManifest`。
- 效果：同步 flush 里的重复加密（5 次 → 1 次）直接消失。

**1.2 写盘合并与脏检查（已实施，偏离原计划）**

原计划是 300ms debounce 落盘。实施时改成**版本号 + 并发合并**，原因是 debounce 会改变
`saveManifest()` 的语义（调用方 await 返回后不再保证已落盘），而同步流程和测试都依赖这一点。

- 每个 mutation 走 `markManifestDirty()` 递增 `manifestVersion`。
- `saveManifest()` 只在 `persistedManifestVersion !== manifestVersion` 时写盘；
  并发调用共享同一次写入，写完后重新检查版本，避免漏写。
- 效果相同：一次保存只加密、写盘各一次，且不引入崩溃丢失窗口。
- 对外暴露的 `store.saveManifest()` 会保守地先标记为脏，兼容直接改 `state.manifest` 的调用方。

**1.3 localSyncState 瘦身（已实施）**

- 成功上传后，把该文档的 `baseContent` 置空，只保留 `baseContentHash`：
  此时 base 就等于当前本地正文，需要时可从磁盘读回。
- 只为 dirty / 冲突 / outbox 中的文档保留 `baseContent`。
- 清理既无 outbox 条目、又已同步的 `docs` 记录（`canPublishCurrentManifest` 已有
  `lastSyncedRevision` 兜底逻辑）。
- 效果：`localSyncState` 从 O(全部编辑过的文档) 降到 O(待同步文档)。

**1.4 把 localSyncState 移出 nokuo-state.json（已实施，简化了原计划）**

- 新增 `host.storage.getBlobValue` / `setBlobValue`，Rust 侧落在
  `app_data/state-blobs/{key}.json`，每个 key 一个独立文件。
- 旧的通用 store 数据在首次读取后自动迁移并清空（`store_set_value(key, null)` 现在会删除条目）。
- 原计划里的「Rust 内存缓存」取消了：同步状态移出后，`nokuo-state.json`
  只剩 S3 配置、locale、vaultPath 等小键，整文件解析的开销可以忽略。

**1.5 展开文件夹不触发远端同步（已实施）**

- `updateIndex` 增加参数区分「结构性变更」（增删/移动）与「仅展开状态」。
- 后者只写本地 manifest，`queueRemote: false`。

**验收**：5,000 篇文档时，一次保存 manifest 加密 1 次、写盘 1 次（debounce 窗口内可合并为 0 次）、
本地同步状态写入体积与待同步文档数成正比。

### Phase 2：拆 manifest（已实施）

Phase 1 之后如果 5,000 篇仍然超预算，再做这一步。

**2.1 目标布局**

```
vault.json
manifest.enc                 # version/schemaVersion/deviceId/nodes/expandedFolders/assets
meta/index.enc               # docs 条目的汇总快照，仅本地使用（快速解锁）
meta/pending.json            # 索引尚未包含的 docId 列表（仅本地，明文）
meta/d_{docId}.enc           # 单篇文档的元数据条目
docs/d_{docId}.enc           # 正文（不变）
```

保存正文时只写 `meta/d_{docId}.enc` —— O(1)，与库总量无关。

**2.2 权衡（实际实现）**

- 解锁只读 `meta/index.enc` 一个文件。
- 单篇元数据变更时写 `meta/d_{id}.enc` + 把 docId 追加进 `meta/pending.json`；
  索引写入延后 250ms 合并执行。崩溃时索引可能落后，但解锁会回放 `pending.json`
  指向的单篇文件，因此不会丢条目。
- 保存路径 O(1)：一次正文保存只写 1 个单篇元数据文件；索引在 flush 边界重写。
- 迁移：`loadManifest` 检测到旧布局时，一次性拆出 `meta/`、写 `schemaVersion: 3` 的树 manifest；
  旧 manifest 打上时间戳备份到 `backups/`。

**2.3 墓碑清理**

- 新增 `compactManifest()`：`deletedAt` 超过 N 天（默认 30）的条目在用户确认后物理清理。
- 在设置页「存储」区块提供手动入口，并显示可回收体积。

**验收**：10,000 篇文档时，保存单篇正文的 p95 延迟与 100 篇时相差 < 2×。

### Phase 3：S3 侧对齐（已实施）

- 新增 `sync-doc-meta`：每次保存上传对应的 `meta/d_{docId}.enc`（几百字节）。
- 远端冲突检测改为直接读 `meta/d_{docId}.enc`；缺失时回退到 `meta/index.enc`，
  再回退到 `manifest.enc` 里的旧结构，因此能同时兼容新旧远端。
- 全量恢复沿用对象列表 + `.restore-tmp` 暂存；`meta` 已加入替换目标。

**远端布局（已统一为拆分布局）**

- 远端 `manifest.enc` 只存树（`schemaVersion: 3`）。
- 远端 `meta/d_{docId}.enc`：每次保存后上传，冲突检测只读它。
- 远端 `meta/index.enc`：flush 结束时上传（有变更才传），pull 靠它拿到完整文档列表。
- 发布顺序固定为「索引 → manifest」：远端 manifest 一旦切成 v3，读取方就必须能拿到索引。

**数据迁移**

不需要手动迁移：远端正文对象（`docs/*`）完全不动。升级后第一次 flush 会
把本地迁移出的 `meta/index.enc` 和树形 `manifest.enc` 覆盖上传，远端布局随之切换。
未重新保存过的旧文档没有单篇元数据文件，冲突检测会自动回退到索引条目。

前提：所有设备都要升级到包含本改动的版本——旧版本只读 `manifest.enc`，
在远端切成树形之后会看不到文档条目。

## 5. 验收标准

| 指标 | 目标 |
|---|---|
| 单篇保存 p95（10,000 篇） | < 30 ms |
| 单篇保存的 manifest 全量加密次数 | 1（Phase 1 后 ≤ 2） |
| 单次保存写入的本地文件 | 正文 + 单篇元数据（O(1)） |
| 单次 flush 的 S3 流量 | 正文 + 单篇元数据 + 一次文档索引（有变更才传）；树 manifest 仅在结构变化时上传 |
| `localSyncState` 体积 | 与待同步文档数成正比 |
| 旧 vault 打开 | 自动升级，无用户操作 |
| 崩溃安全 | 任意时刻 kill 进程不丢已确认保存 |

## 6. 决策点：为什么不在这轮上 SQLite

SQLite 能解决「结构化元数据 O(n) 重写」，但它和当前同步方式冲突：

- 现在同步的原子单位是**一个密文对象**（`manifest.enc`）。换 `.db` 之后，要么整体上传（体积更大、
  冲突粒度更粗），要么在应用层自建行级变更追踪 —— 而这正是现在 `revisionId` + `contentHash` +
  `outbox` 在做的事。
- 端到端加密要求服务端看不懂内容；一个本地 `.db` 无法被远端增量理解，
  最后仍要落回「导出为可同步的对象」这条路。

因此：**本地要快就拆文件，远端要同步就保持对象**。等账号同步真的上线、服务端有自己的数据库之后，
本地是否换 SQLite 只影响本地，那时再评估也不会与同步协议冲突。

## 7. 风险

- **写盘去抖 + 崩溃**：如果 debounce 窗口内进程被杀，未落盘的元数据会丢。
  缓解：所有「用户可感知的完成」操作（关闭文档、切换文档、锁库）强制 flush；
  正文本身始终立即写盘，只有元数据延迟。
- **脏标记遗漏**：漏标一处就会写出过期 manifest。缓解：在 dev 构建下对
  `state.manifest` 加只读 Proxy，检测未走 `mutateManifest` 的写入并告警。
- **布局迁移**：v2 → v3 必须可回滚。旧文件移入 `backups/`，不删除。
- **旧客户端**：远端 manifest 已切换为纯树结构，旧版本客户端会看不到文档条目。
  升级需要所有设备一起完成；如果做不到，可以临时改回 `serializeRemoteManifest()`
  （v2 结构，带 docs），代价是每次 flush 都要上传一次完整文档索引。
- **索引落后于单篇文件**：刷新间隔 250ms 内崩溃时，`meta/index.enc` 会落后；
  解锁通过 `meta/pending.json` 回放补齐，回放完立即重写索引。
- **S3 对象数量**：Phase 2 后元数据对象数 = 文档数。自托管 MinIO 无压力，
  但部分 S3 兼容服务按请求计费，需要在上线前确认。

## 8. 冒烟结果（2026-11-13）

在真实 Tauri 应用 + 真实文件系统上跑过（独立 bundle identifier，未触碰用户数据）：

- 新建 vault、写入 2 篇文档、更新树索引：通过
- 落盘布局：`manifest.enc` 373B（纯树）、`meta/d_*.enc` 141B/篇、`meta/index.enc` 1.2K、
  `docs/*.enc` 642B/篇；`meta/pending.json` 在 flush 后已清除
- 锁定 → 解锁：文档条目、展开状态、正文全部恢复
- 新增的 `store_get_blob_value` / `store_set_blob_value`：写入、读取、删除均通过

未覆盖：S3 同步与远端恢复（冒烟环境没有 S3 配置，需要手动验证）。

## 9. 建议的执行顺序

1. Phase 0 测量 → 用真实库确认是否真的到了需要改的规模。
2. Phase 1 全量做完（风险低、收益高），重新测量。
3. 若 5,000 篇仍超预算，执行 Phase 2。
4. Phase 3 与 Phase 2 一起设计，避免元数据拆分后 S3 侧返工。
