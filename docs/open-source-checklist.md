# 开源准备清单

目标：让 Nokuo 桌面端、`nokuo-editor` 与 Analytics Worker 可以公开构建、发布和贡献。

## 一、当前阻塞项

### 1. `@nokuo/editor` 仍是私有 SSH 依赖

`package.json`：

```json
"@nokuo/editor": "git+ssh://git@fn.codingguy.cn:222/wangjie/nokuo-editor.git#b5b9f63...&path:/packages/editor"
```

公开仓库没有 SSH 私钥，`pnpm install` 会直接失败。

处理顺序：

1. 公开 `nokuo-editor` 仓库（GPL-3.0-only，已带 LICENSE / NOTICE / TRADEMARK）。
2. 执行切换脚本，保留当前 commit：

```bash
node scripts/switch-editor-to-public.mjs https://github.com/<org>/nokuo-editor.git
pnpm install
```

3. 删除 `.github/workflows/ci.yml` 与 `release.yml` 中的：
   - `Configure editor repository access` 步骤；
   - `NOKUO_EDITOR_GIT_SSH_KEY` Secret；
   - `scripts/setup-editor-ssh.sh`。
4. 本地已有 `node_modules` 的贡献者需要删除后重新 `pnpm install`。

已决定：**保持 `nokuo-editor` 独立仓库，不并入桌面端 monorepo**。按上面的顺序切换为公开 HTTPS 依赖即可。

如果以后希望第三方也能单独使用编辑器，可以再发布到 npm（`pnpm publish`），依赖改为 `"@nokuo/editor": "^0.1.0"`。

### 2. 开源范围（已确定）

**只开源桌面端**。官网 `apps/web`、服务端 `apps/server`、Analytics Worker 与 D1/R2 基础设施**不公开**。

影响：

- 桌面端仓库不能包含 `nokuo-melon-monorepo` 的任何子模块或相对路径引用；
- 匿名统计只保留客户端上报代码，Worker 地址通过构建变量注入，仓库中不出现内部实现；
- `docs/release-and-analytics-audit.md` 中涉及 Worker 源码路径的描述应视为内部文档，公开前移到私有仓库或删除；
- 客户端仍然依赖 `api.nokuo.xyz`，这是公开的对外服务地址，可以保留。

### 3. 秘密与凭据

- 发布流程依赖的密钥必须只存在于 GitHub Secrets：
  `TAURI_SIGNING_PRIVATE_KEY`、`NOKUO_UPDATER_PUBKEY`、`NOKUO_R2_*`、`NOKUO_ANALYTICS_ADMIN_TOKEN`、`NOKUO_PUBLIC_REPO_TOKEN`。
- `.env.release.local`、`.env.release`、`.env.local` 均已在 `.gitignore`。
- 已扫描当前工作区：未发现真实私钥或 token；测试文件中的 PEM 均为占位文本。
- 公开前建议再跑一次 `gitleaks detect --no-git` 或 GitHub Secret Scanning。

### 4. 许可证与文档

- 桌面端已有 `LICENSE`（GPL-3.0）、`NOTICE`、`TRADEMARK.md`。
- `nokuo-editor` 已有同样三份文件。
- 待补：
  - 根目录 `README.md` 中的构建步骤需去掉私有 SSH 前置条件；
  - `SECURITY.md` 中的漏洞报告渠道确认可公开；
  - 增加 `CONTRIBUTING.md` 的依赖安装说明。

## 二、公开后的 CI 调整

`.github/workflows/ci.yml`：

- 删除 editor SSH 配置步骤；
- 保留 `pnpm test:unit`、`pnpm build:web`、`cargo check`；
- 建议增加 `pnpm typecheck`。

`.github/workflows/release.yml`：

- 删除 editor SSH 配置步骤；
- 保留双平台构建、签名、R2 上传、Worker 元数据、GitHub Release；
- 确认 `NOKUO_PUBLIC_REPO_TOKEN` 只用于公开 Release 镜像，权限最小化。

## 三、迁移到 GitHub

三个仓库目前都托管在私有 Gitea（`fn.codingguy.cn:222`）。公开到 GitHub 时：

1. 在 GitHub 创建仓库（建议 `nokuo`、`nokuo-editor`，均为 public）。
2. 保留历史推送：

```bash
git remote add github git@github.com:<org>/nokuo.git
git push github --all
git push github --tags
```

3. 如需彻底移除内部主机名，可在推送前用 `git filter-repo --replace-text` 替换
   `fn.codingguy.cn:222` 为公开地址；否则历史 commit 中仍能看到内网域名（不含凭据）。
4. 推送后把 `origin` 改为 GitHub，Gitea 保留为镜像或归档。
5. 在 GitHub 上重新配置 Secrets（`TAURI_SIGNING_PRIVATE_KEY`、`NOKUO_UPDATER_PUBKEY`、`NOKUO_R2_*` 等），并启用 Secret Scanning。
6. 公开仓库的 `release.yml` 里 `NOKUO_PUBLIC_REPO_TOKEN` 与公开镜像步骤可以删除。

## 四、公开前的验收

1. 在全新目录 `git clone` 公开仓库，`pnpm install` 成功（无需任何私钥）。
2. `pnpm test:unit`、`pnpm build:web`、`cd src-tauri && cargo check` 通过。
3. 打一个测试 tag，确认 Actions 能完成构建与发布。
4. 用未登录 GitHub 的浏览器访问 Release 页面，能下载安装包。
5. 客户端从旧版本升级到测试版本，签名校验通过。
6. 确认仓库没有 `.env.release.local`、`target/`、`node_modules/`、签名私钥。
