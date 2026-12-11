# Contributing to Nokuo

Thank you for helping improve Nokuo. This is a production desktop app with local encryption, Vault storage, sync, and developer workspace workflows, so changes should be small, reviewable, and safe.

## Development

```bash
pnpm install
pnpm dev
pnpm tauri:dev
pnpm build:web
pnpm test:unit
```

### Editor dependency

`@nokuo/editor` 目前通过 Git 子目录安装。开源前它使用私有 SSH 地址，公开构建会失败。仓库公开后，维护者应执行：

```bash
node scripts/switch-editor-to-public.mjs https://github.com/<org>/nokuo-editor.git
pnpm install
```

并移除 CI 中的 `Configure editor repository access` 步骤。详见 `docs/open-source-checklist.md`。

Use `pnpm` consistently. Do not add `npm run` or Electron workflow instructions; the current desktop shell is Tauri 2.

## Change Rules

- Prefer minimal, focused changes.
- Do not rewrite architecture without explicit approval.
- Preserve existing style and comments.
- Add Chinese comments only where they clarify non-obvious business or security logic.
- Avoid committing temporary screenshots, logs, local env files, build output, or `src-tauri/target`.
- Treat encryption, sync, restore, account, telemetry, and Tauri command changes as security-sensitive.

## Verification

Pick the smallest meaningful check for the change:

- `pnpm test:unit` for store/service/component behavior.
- `pnpm build:web` for TypeScript and Vite build validation.
- `cargo check` inside `src-tauri` for Rust-side changes when full packaging is not needed.
- `pnpm tauri:build` before release packaging when the local platform supports it.

## Documentation

Public docs should use the Nokuo brand. Historical plans and old reviews belong under `docs/archive/`. Official account, billing, and hosted sync services should be described as external to the client repository until their own service repository is published.
