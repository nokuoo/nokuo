# CLAUDE.md

本文件给仓库内代码助手提供 Nokuo 客户端开发约束。

## 项目定位

Nokuo 是本地优先、端到端加密的开发者资源工作台。客户端负责桌面 UI、本地 Vault、加密、导入导出、自托管同步和 Tauri 原生能力。官方账号、计费和托管同步服务不放在本客户端仓库。

## 技术栈

- Tauri 2
- Vue 3 + TypeScript
- Pinia
- Vue Router
- Tiptap 3
- Vite
- Rust stable
- pnpm

## 命令

```bash
pnpm install
pnpm dev
pnpm tauri:dev
pnpm build:web
pnpm test:unit
pnpm tauri:build
```

Rust：

```bash
cd src-tauri
cargo check
```

## 修改原则

- 默认做最小可验证改动。
- 不引入 Electron 主流程、electron-builder 或旧 npm 命令。
- 不把 `server/`、账号服务、计费服务重新放回客户端仓库。
- 不提交 `tmp-*.png`、`tmp-*.env`、`dev-browser.*.log`、`src-tauri/target`。
- 公开文案使用 Nokuo 品牌。
- 保留兼容读取旧本地 key 的逻辑，但新写入使用 `nokuo-*`。

## 安全注意

重点审查：

- 加密、恢复密钥、主密码验证。
- 对象存储同步、远端恢复、冲突处理。
- Tauri 文件系统命令和 native host API。
- 遥测是否默认关闭、是否过滤敏感字段。
- 导入、导出和粘贴识别是否泄漏密钥。

## 文档入口

- `README.md`
- `docs/项目说明.md`
- `docs/self-hosted-sync.md`
- `docs/release.md`
- `docs/TODO.md`
- `docs/tech/05-安全白皮书.md`

## 截图和图标

- README 图片放在 `docs/screenshots/`。
- 截图不得包含真实秘密。
- Tauri 图标放在 `src-tauri/icons/`。
- 修改图标或 bundle 配置后，至少运行 `pnpm build:web` 和 `cargo check`。
