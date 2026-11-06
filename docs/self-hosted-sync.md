# 自托管同步

Nokuo 的同步围绕加密后的 Vault 文件展开。你可以选择本地同步目录，也可以使用 S3 兼容对象存储。同步只传输密文对象和必要元数据，不上传明文文档、主密码、恢复密钥或对象存储密钥。

## 本地同步目录

适合已经有稳定同步工具的个人用户。可选方案包括 iCloud、OneDrive、Syncthing、飞牛同步、NAS 同步目录等。

使用方式：

1. 创建 Vault 时选择一个稳定的本地目录。
2. 在设置中确认本地同步状态已就绪。
3. 让外部同步工具负责把 Vault 目录复制到其他设备。
4. 在其他设备选择同一份同步后的 Vault 并输入主密码。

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
| `uploadPath` | 图片上传路径，可选。 |
| `publicUrl` | 图片公开访问地址，可选。 |
| `syncEnabled` | 是否把该 S3 配置用于 Vault 云同步。 |

常见平台：

| 平台 | `region` | `endpoint` |
| --- | --- | --- |
| AWS S3 | `us-east-1`、`ap-southeast-1` 等 | `https://s3.amazonaws.com` 或 `https://s3.<region>.amazonaws.com` |
| Cloudflare R2 | `auto` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| 阿里云 OSS | `cn-beijing`、`cn-hangzhou` 等 | `https://oss-<region>.aliyuncs.com` |
| MinIO | 按服务配置，常用 `auto` | `https://<your-minio-host>` |
| 自建兼容服务 | 按服务配置 | 服务提供的 S3 兼容地址 |

注意：D1、MySQL、PostgreSQL 这类数据库不是 S3 兼容对象存储，不能直接用于这条同步链路。

## 恢复流程

1. 打开恢复页，选择本地恢复目录。
2. 填写对象存储 endpoint、region、access key、secret key 和 bucket。
3. 测试连接并加载远端 Vault 列表。
4. 选择要恢复的 Vault。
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
