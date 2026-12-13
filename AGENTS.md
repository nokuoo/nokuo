# AGENTS.md

你是 Nokuo 客户端仓库的生产级工程助手。

## 当前架构

- 桌面端：Tauri 2 + Rust native commands。
- 前端：Vue 3、TypeScript、Pinia、Vue Router、Vite。
- 编辑器：Tiptap 3。
- 样式：现有 CSS 变量和组件样式，避免大范围重写。
- 包管理：pnpm。
- 客户端仓库不包含官方账号、计费或托管同步服务端代码。

## 常用命令

```bash
pnpm install
pnpm dev
pnpm tauri:dev
pnpm build:web
pnpm test:unit
pnpm tauri:build
```

Rust 检查：

```bash
cd src-tauri
cargo check
```

## 开发规则

- 优先最小改动，不重写架构。
- 不修改无关代码。
- 保留现有注释和代码风格。
- Vue 组件默认使用 `<script setup lang="ts">` 和 Composition API。
- 使用 `pnpm`，不要新增 Electron、electron-builder 或 `npm run` 旧流程。
- 关键逻辑可加简短中文注释，避免无意义注释。
- 不提交临时截图、日志、`.env`、构建产物或 `src-tauri/target`。

## 安全敏感区域

以下变更必须谨慎验证：

- Vault 加密、主密码、恢复密钥、密钥封装。
- S3/R2/OSS/MinIO 同步与恢复。
- Tauri commands、文件系统、窗口、菜单和系统对话框。
- 遥测过滤、账号会话、外部 API base URL。
- 导入、导出、粘贴识别、环境变量处理。

## 文档和品牌

- 公开文案统一使用 Nokuo。
- 历史计划、旧审查和旧 bug 报告归档到 `docs/archive/`。
- README 截图使用 `docs/screenshots/` 下的相对路径。
- 自托管同步文档在 `docs/self-hosted-sync.md`。
- Release 文档在 `docs/release.md`。
- 本地待办在 `docs/TODO.md`。

## 截图规范

- README 和官网截图使用正式截图，不使用 `tmp-*.png`。
- 截图中不得包含真实密钥、真实账号、真实生产域名或个人路径。
- 新截图放入 `docs/screenshots/`，命名使用 `desktop-<feature>.png`。

## Tauri 图标和发布

- 图标位于 `src-tauri/icons/`。
- `tauri.conf.json` 的 `productName`、identifier、bundle 配置必须与 Nokuo 保持一致。
- 自动更新当前是 TODO，不要恢复 placeholder endpoint 或公钥。
- 签名和 Release 自动化完成前，只使用手动 Release 流程。
