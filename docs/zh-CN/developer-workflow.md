# 开发者工作流

[English](../en-US/developer-workflow.md)

Nokuo 面向开发者每天重复的节奏：找到资源，只复制当前需要的字段，粘贴到终端或编辑器，然后重新锁定 Vault。

## 结构化录入

每类资源都有自己的字段模型：

- API Key：key、secret、有效期、权限范围
- 数据库：host、port、database、username、password、SSL 模式
- SSH：私钥、主机、端口、用户名
- 代码片段：语言、标签、内容

这避免了“一个安全笔记里塞一大段文本”的问题。

![结构化预览](../assets/desktop-preview-drawer.png)

## 批量导入

Nokuo 可以帮助你把已有材料迁移到结构化 Vault 中。

常见导入来源包括：

- 工作区包
- 官方 CSV/XLSX 模板
- 密码库 CSV
- `.env`、JSON、YAML 和 SSH config 文件
- 粘贴的配置片段

![导入来源选择](../assets/desktop-import-step1-sources.png)

导入前可以审阅解析结果和重复项。

![导入审阅](../assets/desktop-import-step3-review.png)

## 复制单个资源

每张配置卡都有复制菜单。选择当前任务需要的输出格式，然后只复制对应内容。

常见格式：

- 数据库连接串
- `.env` 片段
- JSON
- YAML
- SSH config
- SSH 命令
- 纯文本

![复制菜单](../assets/desktop-config-copy-menu.png)

## 导出项目环境变量

项目级导出会聚合当前项目里的资源，并输出 `.env` 或 Docker Compose environment 块。

![导出环境变量](../assets/desktop-export-env.png)

## 日常节奏

1. 用主密码解锁本地 Vault。
2. 按项目、类型、字段或标签搜索。
3. 复制需要的字段，或导出项目环境变量。
4. 粘贴到终端、编辑器、CI 配置或本地工具。
5. 使用完后锁定 Vault。

## 相关文档

- [支持的内容](supported-content.md)
- [加密说明](encryption.md)
- [同步与恢复](sync-and-restore.md)
