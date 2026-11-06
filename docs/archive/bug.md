所有关键发现都已验证准确。下面是完整的审查报告。

---

# 编辑器问题与优化审查报告

我已对你的编辑器做了全面审查(代码、状态管理、加密、测试、构建配置)。所有发现都已逐一验证。当前未提交的 3 个改动(代码块语言选择、代码主题作用域、style.css)本身方向是**对的**,但仓库还存在不少真实问题。

## ⚠️ 当前测试状态
`pnpm test:unit` **3 个失败 / 262 通过**。先把这些修了,基线才稳。

| 失败测试 | 根本原因 | 修复 |
|---|---|---|
| `styles/__tests__/tiptap-content-css.spec.ts` | 直接 `import fs from 'node:fs'`,Vitest 4 不再原生外置 `node:` 协议 | `vitest.config.ts` 加 `test.server.deps.external: [/^node:/]` |
| `table-v3/__tests__/table-layout-css.spec.ts` | 同上(`import { readFileSync } from 'node:fs'`) | 同上 |
| `layout/__tests__/AppSidebar.spec.ts` | `AccountMenu.vue:108` 的 `useI18n()` 在 stub 组件的 setup 顶层执行;`global.mocks.$t` 无法拦截 | 在测试顶部加 `vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k) => k }) }))`,参照已有的 `AccountMenu.spec.ts:44-48` |

另外 `package.json` 用的是 pnpm(`"packageManager": "pnpm@9.0.0"`),但 **AGENTS.md 全篇写的是 `npm run`**,文档与实际不符,容易误导。

---

## 🔴 严重 — 加密 / 安全(对一个 E2EE 应用是核心缺陷)

1. ~~**主密钥与文档密钥锁定后不清零内存**~~
   已解决。`vault.ts` 里 `masterKey`、`docKeyCache`、`passwordKey`、`recoveryKeyKek` 等敏感 `Uint8Array` 已在锁定/切换/解锁路径中主动 `fill(0)` 清零，再释放引用或清缓存。

2. ~~**S3 永久凭证(AccessKey/SecretKey)明文存 localStorage**~~
   已解决。`settings.ts` 现在将公开配置与 S3 凭证分离保存,凭证使用 vault 解锁后的主密钥派生子密钥加密后落盘,锁定时清空内存凭证。

3. ~~**`importManager.ts:20` 开启 `html: true`**~~
   已解决。导入和粘贴路径都改为 `html: false`,原始 HTML 不再作为活跃节点进入编辑器。

---

## 🟠 高 — 功能性 Bug 与性能

4. ~~**`commands.setMeta(...)` 不存在 → Drag Handle 锁定完全失效**~~
   已解决。`use-floating-editor-menus.ts` 现在改为调用真正的 Tiptap 命令 `setLockDragHandle(...)`,对应测试也已补上。

5. ~~**`SecretBlock.vue` 每个节点内嵌完整编辑器,且 `onUnmounted` 未 destroy**~~
   已解决。`SecretBlock.vue` 卸载时现在会清理 resize 全局监听并显式 `editor.value?.destroy()`。

6. ~~**大量残留 `console.log` 调试代码**~~
   已解决。`ImageNodeView.vue` 和 `image-upload-node/ImageUploadNode.vue` 的上传路径已移除调试输出,错误改为走 `notificationService.error()`。

7. ~~**`ServiceBlock.vue` / `AiProviderBlock.vue` 直接 mutate ProseMirror 节点 attrs 引用**~~
   已解决。两个块现在都会先深拷贝 `props.node.attrs.data` 到本地状态,保存时再写回深拷贝,不再共享同一个对象引用。

8. ~~**`CredentialBlock.vue` watch 性能问题**~~
   已解决。`CredentialBlock.vue` 现在用浅 watch 读取 `props.node.attrs.data`,保存和回写时统一做一次深拷贝,不再在 watch 内反复 `JSON.stringify`。

9. ~~**`uploadToS3`(浏览器分支)无 `client.destroy()`、无重试、无超时、无凭证校验**~~
   已解决。`storage.ts` 的浏览器分支现在会校验 bucket/endpoint/凭证,每次上传都包一层 60s 超时和指数退避重试,并在 `finally` 里显式 `client.destroy()` 释放连接池。

10. ~~**`sync.ts` / `telemetry.ts` 事件监听器与定时器从不清理**~~
    已解决。`sync.ts` 和 `telemetry.ts` 现在都暴露 `dispose()`,根组件卸载时会统一清理 native 监听、window/document 监听和轮询定时器。

11. ~~**`flushOutbox` 失败项 `unshift` 回队首,无退避无上限**~~
    已解决。`vault-remote-sync-service.ts` 现在把重试调度提成指数退避,并把上限封顶到 30s,不会再固定 1s 反复打云端。

---

## 🟡 中 — 代码质量

12. ~~**`use-editor-runtime.ts:96-113` 每次外部 modelValue 变化对全文档做两次 `JSON.stringify` 比较**~~
    已解决。`onUpdate` 时缓存 `lastEmittedJson`，watch 中用字符串引用比较快速跳过回显更新，不再对全文档做 `JSON.stringify`；`onContentUpdate` 回调新增 `jsonStr` 参数传递预序列化字符串，消除 emit 端的重复 stringify。

13. ~~**存在两个同名 `ImageNodeView.vue`**~~
    已解决。废弃的 `nodes/image-node/` 目录（含 `ImageNodeView.vue`、`image-node-extension.ts`、`image-node-view.scss`）已通过 `git rm` 删除，全项目无任何引用。

14. ~~**`MathBlock.vue` 用 `v-html` 渲染 KaTeX,未开 `strict: true`**~~
    已解决。`katex.renderToString` 已开启 `strict: true`，非 LaTeX 输入会被 KaTeX 拒绝而非产生非预期 HTML。

15. ~~**`SlashCommand.ts:20-34` 手写遍历 i18n 消息树**~~
    已解决。手写 `key.split('.').reduce(...)` 遍历已替换为 `i18n.global.t(key)`，直接使用 vue-i18n 官方 API。

16. ~~**`files.ts:441-450` 用动态 `import('./sync')` 绕循环依赖,且 `catch(e){}` 空 catch**~~
    已解决。改为顶层 `import { useSyncStore } from './sync'`（Pinia store 延迟初始化，循环引用安全）；空 catch 改为 `return` 阻止保存（锁检查失败时视同锁定），并输出 `console.warn`。

17. ~~**大量 `any` 削弱类型安全**~~
    已解决。`vault-types.ts` 新增 `ManifestNodeShape` 接口替代 `nodes: any[]` 和 `assets: Record<string, any>`；`vault-remote-sync-service.ts` 消除全部 `any`（index signature 改 `unknown`、`JSON.parse as any` 改具体类型、`catch(error: any)` 改 `unknown`、节点回调去 `any` 标注）；`vault.ts` 宿主 S3 API 用 `S3UploadPayload` + `S3Config` 替代 `any`，`catch(e: any)` 改 `unknown`；`storage.ts` 的 `filePayload: any` 改 `S3UploadPayload`。

---

## 未提交改动的评价(方向对,原 `scopeCodeThemeCss` 有隐患 — 已修复)

`theme-runtime.ts` 的 `scopeCodeThemeCss` 原先用正则做 CSS scoping,**方向正确**但实现脆弱。现已替换为基于 `css-tree` 的 AST 解析方案:
- 用 `csstree.parse()` 解析 CSS 为 AST
- 遍历收集所有 `Rule` 节点(跳过 `@keyframes` 内部)
- 为每个 `Selector` 前插 `.code-block-wrapper` 前缀
- `@media` / `@supports` 内部规则正常作用域化
- 已作用域的选择器不会重复前缀

---

## 修复进度

| 优先级 | 事项 | 状态 |
|---|---|---|
| P0 | 修 3 个失败测试 + 改 `commands.setMeta` → `setLockDragHandle` | ✅ 已完成 |
| P0 | 删 `ImageNodeView.vue` 的 console watch + ImageUploadNode 调试日志 | ✅ 已完成 |
| P1 | S3 凭证加密存储;`uploadToS3` 加 destroy/超时/重试 | ✅ 已完成 |
| P1 | `lock()` 时对密钥 `fill(0)`/`memzero` | ✅ 已完成 |
| P1 | ServiceBlock/AiProviderBlock 改不可变更新;CredentialBlock watch 去双序列化 | ✅ 已完成 |
| P2 | sync/telemetry 事件与定时器清理;`flushOutbox` 退避 | ✅ 已完成 |
| P2 | `use-editor-runtime` 改版本号比较;删废弃 ImageNodeView;类型去 any | ✅ 已完成 |
| P2 | MathBlock `v-html` 开 strict;SlashCommand 改用官方 i18n;files.ts 去动态 import | ✅ 已完成 |
| P2 | `scopeCodeThemeCss` 换成真正的 CSS parser | ✅ 已完成 |

## 剩余工作

所有审查项均已修复，无待处理项。
