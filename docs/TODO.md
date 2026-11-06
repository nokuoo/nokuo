# Nokuo 本地 TODO

本文件记录开源发布后仍需补齐但本轮不实现的事项。

## 自动更新后续完善

- 在正式域名上部署 updater endpoint。
- 在密码库或 CI Secret 中保管 updater signing key。
- 为 Windows/macOS/Linux 自动发布对应的更新清单。
- 增加失败重试、渠道选择和用户确认流程。

## 安装包签名

- Windows 代码签名证书。
- macOS Developer ID、notarization 和 stapling。
- Linux AppImage/deb/rpm 的校验与签名策略。
- CI 中保护签名密钥，避免在 PR 构建暴露。

## Release 自动化

- GitHub Actions 跨平台构建已接入，后续重点是稳定性和维护成本。
- tag、版本号、Tauri 配置、Cargo 版本保持一致。
- 发布前自动跑 `pnpm build:web`、`pnpm test:unit`、`cargo check`。

## 官方同步服务

- 官方账号、计费和托管同步服务独立仓库维护。
- 明确 Free/Plus/Team 权益和服务条款。
- 设计服务端只保存密文对象、权限和必要计费状态的边界。
- 发布客户端对 `VITE_ACCOUNT_API_BASE_URL` 的正式配置说明。

## 文档和官网

- 把 Release 下载入口和 checksum 展示到官网。
- 补充完整安装截图和故障排查。
- 后续定期清理 `docs/archive/` 中已无价值的历史计划。
