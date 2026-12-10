# 自托管同步

Nokuo 的同步围绕加密后的 Vault 文件展开。每个 Vault 在同一时间只用一种同步方式，在「设置 → 同步」里单选切换：本地文件夹同步（你自己的同步工具搬运目录）、账号同步（登录后由账号服务器托管，无需自备存储），或自备 S3 兼容对象存储。同步只传输密文对象和必要元数据，不上传明文文档、主密码、恢复密钥或对象存储密钥。

## 本地文件夹同步

适合已经在用文件同步服务的个人用户。可选方案包括 iCloud、OneDrive、Syncthing、飞牛同步、NAS 同步目录等。跨设备复制文件这件事由这些工具负责，Nokuo 只负责发现本机文件夹的变化并重读（「本机监听」开关），以及在空闲后补检。

使用方式：

1. 创建 Vault 时选择同步目录里的一个文件夹作为 Vault 根目录（或把已建好的整个 Vault 目录移动进去后从 Welcome「打开已有 Vault」指向它）。
2. 在设置 → 同步中选择「本地文件夹同步」，确认本机监听已开启。
3. 让外部同步工具负责把 Vault 目录复制到其他设备。
4. 在其他设备选择同一份同步后的 Vault 并输入主密码。

注意：文件夹同步是后写覆盖先写。同一篇文档请不要在两台设备上离线同时编辑；也不要让多个同步工具同时搬运同一目录。

![同步就绪](screenshots/desktop-settings-sync-ready.png)

## S3 兼容对象存储

对象存储同步适合需要跨设备恢复、远端列表和历史版本基础能力的用户。Nokuo 支持 S3 兼容服务，包括 AWS S3、Cloudflare R2、阿里云 OSS、MinIO 等。

![存储设置](screenshots/desktop-settings-storage.png)

核心字段：

| 字段 | 说明 |
| --- | --- |
| `endpoint` | 对象存储服务地址。R2、OSS、MinIO 等通常需要自定义 endpoint。 |
| `region` | 区域名。部分兼容服务可填写 `auto`。 |
| `accessKeyId` | 访问凭证 ID。建议使用最小权限账号。 |
| `secretAccessKey` | 访问凭证密钥。只保存在本地，不作为遥测上传。 |
| `bucket` | 目标桶名。 |

在设置 → 同步中选择「自备对象存储」后填写并测试连接，点击开启即全量上传当前 Vault，之后每次保存自动同步。密钥只保存在本机（用 Vault 主密码派生的子密钥加密），锁定状态下填写会在解锁后落盘。

常见平台：

| 平台 | `region` | `endpoint` |
| --- | --- | --- |
| AWS S3 | `us-east-1`、`ap-southeast-1` 等 | `https://s3.amazonaws.com` 或 `https://s3.<region>.amazonaws.com` |
| Cloudflare R2 | `auto` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| 阿里云 OSS | `cn-beijing`、`cn-hangzhou` 等 | `https://oss-<region>.aliyuncs.com` |
| MinIO | 按服务配置，常用 `auto` | `https://<your-minio-host>` |
| 自建兼容服务 | 按服务配置 | 服务提供的 S3 兼容地址 |

注意：D1、MySQL、PostgreSQL 这类数据库不是 S3 兼容对象存储，不能直接用于这条同步链路。

## 账号同步（托管）

适合不想维护对象存储配置的用户。在设置 → 同步中选中「账号同步」并登录后开启，本库的加密文件改经账号服务器同步。

- 服务端在自身存储（默认服务器本地文件目录 `BLOB_STORAGE_PATH`，可配置为服务端 S3/MinIO 桶）保存密文对象，路径形如 `teams/<teamId>/vaults/<vaultId>/...`。
- 开启账号同步后，本库只走账号服务器通道，不再双写自备 S3。
- 账号密码仅用于登录鉴权；Vault 主密码不变，新设备恢复后仍需输入主密码（或恢复密钥）解锁。

新设备接入：Welcome「从云端恢复」→ 选择「账号云」→ 登录同一账号 → 挑选你的 Vault → 选择本地目标目录恢复 → 输入主密码解锁。

## 切换同步方式

在设置 → 同步中点选目标方式即可，切换都有确认提示：

- 切到账号同步：先登录再绑定。若另一台设备已绑同库，会自动与云端合并；已有的自备 S3 副本不会迁移。
- 切到自备对象存储：先填好连接配置并测试通过。若当前是账号同步，会先解绑账号再全量上传到你的桶；账号云端副本保留但不再更新。
- 切到本地文件夹同步：停用云端上传（解绑账号或关停 S3 同步），改由你自己的同步工具接管；云端副本保留但不再更新，本机文件完整无损。

## 恢复流程

1. 打开恢复页（Welcome「从云端恢复」），选择本地恢复目录。
2. 选择来源：账号云（登录后加载账号下的 Vault 列表）或自备 S3（填写 endpoint、region、access key、secret key 和 bucket）。
3. 自备 S3 还需测试连接并加载远端 Vault 列表。
4. 选择要恢复的 Vault，确认覆盖提示后开始恢复（先暂存下载完整文件再替换目标目录）。
5. 恢复完成后输入主密码解锁。
6. 忘记主密码时才使用恢复密钥重置。

![远端 Vault 列表](screenshots/desktop-restore-vault-remote-list.png)

## 密文边界

远端对象结构通常类似：

```text
vaults/<vaultId>/vault.json
vaults/<vaultId>/manifest.enc
vaults/<vaultId>/docs/d_<docId>.enc
vaults/<vaultId>/assets/...
```

其中 `manifest.enc`、文档和资源文件都是加密内容。对象存储服务可以看到对象 key、大小、时间戳和访问日志，但不应能读取文档明文。

## 最小权限建议

- 为 Nokuo 单独创建 bucket。
- 使用专用 access key，不复用管理员账号。
- 限制权限到目标 bucket 的读写和列举。
- 开启对象存储侧版本控制或生命周期策略前，先确认成本。
- 不要把 access key、secret key、恢复密钥写入截图、Issue 或日志。
