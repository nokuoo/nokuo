# 支持的内容

[English](../en-US/supported-content.md)

Nokuo 用于需要结构化和加密保存的敏感开发者资源。

## API 凭据

- API Key 和 Secret
- Access Token 和 Refresh Token
- OAuth Client ID 和 Secret
- Webhook URL 和签名 Secret
- Service Account Key

## 密码和账号

- 网站账号
- 应用和邮箱账号
- 恢复码和备用码

## 数据库

- 连接串和 DSN
- Host、端口、数据库名、用户名、密码和 SSL 模式
- Prisma datasource 片段
- Redis 和消息队列 URL

## SSH 和服务器

- SSH 私钥
- 主机、端口、用户名和登录备注
- 跳板机信息
- known_hosts 指纹

## 云和基础设施

- AWS Access Key
- Cloudflare R2 凭据
- 阿里云 OSS 凭据
- Azure 连接串
- Kubernetes 配置
- Terraform 和 IaC state 访问详情

## CI/CD

- GitHub Actions Secret
- GitLab CI Variable
- 包发布 Token
- Docker Registry 凭据

## 代码和文档

- 可复用代码片段
- Runbook 和命令模板
- SQL 查询模板
- 正则和配置片段
- 项目文档和上下文笔记

## 环境配置

- `.env` 片段
- Docker Compose environment 块
- YAML、TOML、INI 和 JSON 配置片段

![结构化资源预览](../assets/desktop-preview-drawer.png)

## 后续规划

TOTP 种子生成和加密钱包助记词保护计划在后续版本支持。

## 相关文档

- [开发者工作流](developer-workflow.md)
- [加密说明](encryption.md)
- [工具对比](comparison.md)
