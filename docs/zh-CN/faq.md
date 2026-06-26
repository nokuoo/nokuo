# 常见问题

[English](../en-US/faq.md)

## Nokuo 是网页应用还是桌面应用？

Nokuo 主要是桌面应用。网站和 GitHub 仓库提供下载、文档、Issue 和 Release 说明。

![Nokuo 桌面工作台](../assets/desktop-dev-workspace.png)

## Nokuo 会把明文内容保存在服务端吗？

不会。Nokuo 的主要数据在你的本地 Vault 中。同步和恢复处理的是加密后的 Vault 文件。

## Nokuo 使用什么加密方式？

主密码通过 Argon2id 派生主密钥，内容使用 XChaCha20-Poly1305 加密。完整说明见 [加密说明](encryption.md)。

## 可以不用 S3，只用本地同步工具吗？

可以。iCloud Drive、OneDrive、Syncthing、飞牛同步、NAS 同步等工具都可以作为本地同步目录。

## 可以使用 Cloudflare R2、阿里云 OSS 或 MinIO 吗？

可以。对象存储同步按 S3 兼容 API 设计。

## 在哪里反馈 Bug？

使用 GitHub Issues，并提供操作系统、应用版本和复现步骤。

## Issue 里不能放什么？

不要粘贴密钥、API Key、数据库凭据、私钥、恢复密钥、包含真实凭据的截图或私有 Vault 内容。共享日志和截图前请先脱敏。

## Nokuo 和密码管家有什么区别？

密码管家通常围绕登录记录设计。Nokuo 围绕开发者资源和项目工作流设计：结构化字段、批量导入、按字段复制、按项目导出、本地加密 Vault 存储，以及同步/恢复流程。

完整对比见 [工具对比](comparison.md)。

## Nokuo 和笔记应用有什么区别？

笔记应用适合知识记录，但通常不是围绕敏感凭据工作流设计。Nokuo 面向密钥、配置、SSH 凭据、数据库信息和其他开发者资源的加密存储与受控使用。
