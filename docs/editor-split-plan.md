# 编辑器拆分与主仓库改造计划

## 背景

Nokuo 是本地优先、端到端加密的开发者资源工作台。原编辑器功能覆盖面宽、维护成本高，
且以"独立文档"为中心的信息架构与产品定位（配置管理）存在偏差。

决策分两块：
1. **编辑器拆为独立仓库 `nokuo-editor`**，作为完整的富文本编辑器产品独立迭代。
2. **主仓库改为以配置为中心**：文档不再是独立导航入口，而是配置条目和项目的附属说明。

---

## 阶段一：拆分为独立仓库

### 目标

新建仓库 `nokuo-editor`（暂定名），发布为 `@nokuo/editor` npm 包，
主仓库通过 npm 依赖引入，不再直接维护编辑器源码。

### 拆分边界

**进入新仓库的内容**

```
src/components/editor/          → packages/editor/src/components/
src/extensions/                 → packages/editor/src/extensions/
src/hooks/use-editor-*.ts       → packages/editor/src/hooks/
src/hooks/use-floating-editor-menus.ts
src/hooks/use-tiptap-editor.js
src/hooks/use-ui-editor-state.js
src/styles/tiptap-content.scss  → packages/editor/src/styles/
src/utils/wechat-formatter.ts   → 迁移后可酌情删除（见简化阶段）
```

**留在主仓库的内容**

```
src/views/Editor.vue            留，但大幅瘦身（见简化阶段）
src/stores/files.ts             留，编辑器通过 prop/callback 访问
src/stores/sync.ts              留，编辑器通过 prop/callback 访问
src/stores/vault.ts             留，通过 VaultAdapter 接口注入
src/components/editor/RelatedConfigPanel.vue  留（Nokuo 特有业务组件）
```

### 耦合解法：VaultAdapter 接口

Vault Block 是唯一深度依赖 `vaultStore` 的地方，
需要抽出接口，由主仓库在初始化编辑器时注入。

```ts
// @nokuo/editor 导出的接口定义
export interface VaultAdapter {
  isUnlocked: Ref<boolean>
  currentDocId: Ref<string | null>
  isSessionActive(timeoutMinutes: number): boolean
  getBlockKey(blockId: string, docId?: string): Promise<CryptoKey>
  verifyPassword(password: string): Promise<boolean>
  unlockVault(password: string): Promise<boolean>
}
```

主仓库在创建编辑器实例时传入：

```ts
// 主仓库调用方式
import { createNokuoEditor } from '@nokuo/editor'
import { useVaultStore } from '@/stores/vault'

const vaultStore = useVaultStore()
const editor = createNokuoEditor({
  vaultAdapter: vaultStore,   // 满足 VaultAdapter 接口
  onSave: (fileId, content) => filesStore.saveContent(fileId, content),
  onActivityMark: (fileId) => syncStore.markEditorActivity(fileId),
  conflicts: syncStore.conflicts,
  onResolveConflict: syncStore.resolveConflict,
})
```

其余 `filesStore` 和 `syncStore` 的调用（自动保存、冲突解决、同步状态）
都通过 callback prop 传入，不直接 import store。

### 新仓库结构

```
nokuo-editor/
├── packages/
│   └── editor/
│       ├── src/
│       │   ├── components/     # 从主仓库迁入
│       │   ├── extensions/     # 从主仓库迁入
│       │   ├── hooks/          # 从主仓库迁入
│       │   ├── styles/
│       │   └── index.ts        # 公开导出
│       ├── package.json
│       └── tsconfig.json
├── playground/                 # Vite + Vue 本地调试应用
└── package.json
```

### 步骤

1. 建新仓库，初始化 pnpm workspace + Vite 库模式构建。
2. 整体搬入代码，确保 playground 能跑起来（不做任何功能改动）。
3. 抽出 VaultAdapter 接口，替换 Vault Block 中的 `useVaultStore()` 直接引用。
4. 主仓库切换为 `pnpm add @nokuo/editor`，删除迁走的源码目录。
5. 主仓库跑通完整流程，确认无回归。

---

## 阶段二：nokuo-editor 独立迭代

`nokuo-editor` 作为独立的富文本编辑器产品，保持完整功能，独立迭代，不在主仓库节奏内。
主仓库通过 `@nokuo/editor` npm 包引入，接口已通过 VaultAdapter 解耦。

## 阶段三：主仓库改造 —— 以配置为中心的信息架构（已完成）

### 目标

把文档从"独立导航入口"降级为"配置条目和项目的附属说明"。
文件树、`files.ts`、独立编辑器视图全部删除。
`@nokuo/editor` 的 TiptapEditor 内嵌到配置详情页和项目详情页，说明内容作为 `notes` 字段随条目一起加密存储。

### 数据模型变更

```ts
// ConfigItem 新增字段
interface ConfigItem {
  // ...existing fields
  notes?: string        // Tiptap JSON 字符串，随条目进 workspace.enc 加密
}

// Project 改造
interface Project {
  // description: string  ← 删除（纯文本，改为富文本）
  notes?: string          // 替代 description，升级为 Tiptap JSON
}

// 整体删除
- ProjectDocumentLink              // 接口删除
- ProjectDocumentRelationType      // 类型删除
- ConfigItem.relatedDocIds         // 字段删除
- DevWorkspaceData.projectDocumentLinks  // 字段删除
- devWorkspaceStore.addProjectDocumentLink()
- devWorkspaceStore.deleteProjectDocumentLinksForDocument()
- devWorkspaceStore.getDocumentProjectLinks()
```

---

### 执行清单

#### 第一步：数据模型和核心 store

优先做，其他所有改动都依赖这里稳定。

**`stores/devWorkspace.ts`**
- ConfigItem 加 `notes?: string`
- Project 删 `description: string`，加 `notes?: string`
- 删 `ProjectDocumentLink` 接口和 `ProjectDocumentRelationType` 类型
- 删 `DevWorkspaceData.projectDocumentLinks` 字段
- 删 `addProjectDocumentLink`、`deleteProjectDocumentLinksForDocument`、`getDocumentProjectLinks` 三个函数及其导出
- 删 ConfigItem 上的 `relatedDocIds?: string[]`
- 保留 `updateConfigItem`、`updateProject` 已有逻辑，确认 `notes` 字段会被序列化进加密文件

**`stores/sync.ts`**（改动最重，单独处理）

现状：整套同步以文件为单位，`filesStore` 有 31 处引用，`conflicts` map 以 fileId 为 key，`markEditorActivity(fileId)` 触发远端同步。

改造方向：同步对象从"文件"改为"整个工作区条目包"，即每次保存条目时触发工作区级同步，不再有单文件冲突概念。

具体改动：
- 删 `useFilesStore` 所有引用（31 处）
- 删 `LOCAL_WRITE_ACTIONS`（文件操作集合，全部无效）
- 删 `editorActivity`（activeFileId 机制）
- 删 `markEditorActivity(fileId)`
- 删 `conflicts`（文件级冲突 map）
- 删 `saveConflictCopy`、`resolveConflict`（文件级冲突处理）
- 删 `syncCurrentFile()`
- 删 `isCurrentEditorRemoteSyncDeferred` computed
- 保留：`isSyncing`、`syncError`、`showSuccess`、`syncAll()`、`config`（enabled/autoSync）、S3/本地目录同步的底层逻辑
- 新增：`markWorkspaceActivity()`，条目保存后调用，触发工作区级防抖同步（逻辑类似原 editorActivity，但粒度是工作区）

**`stores/files.ts`**
- 整文件删除

**`bootstrap.ts`**
- 删 `useFilesStore()` 初始化调用

---

#### 第二步：删除文件系统相关代码

以下全部删除，无需改造，直接删：

**视图**
- `views/Editor.vue`
- 路由配置中删 `/docs/:category`、`/recent`、`/favorites`、`/trash`，以及 `/editor` 重定向

**文件树组件**（`components/features/file-tree/`）
- `FileTree.vue`
- `FileTreeNode.vue`
- `FolderTreeItem.vue`
- `FolderSelectModal.vue`
- `file-tree-sort.ts`
- 整目录删除

**编辑器业务组件**（`components/editor/`）
- `EditorHeader.vue`
- `EditorStatusBar.vue`
- `EditorEmptyState.vue`
- `EditorConflictBanner.vue`
- `RelatedConfigPanel.vue`
- `RelatedConfigPanelContent.vue`
- `editor-title.scss`

**Hooks**（`hooks/`）
- `use-editor-auto-save.ts`
- `use-editor-conflict.ts`
- `use-editor-session.ts`
- `use-editor-shortcuts.ts`
- `use-editor-save-command.ts`

**Services**
- `services/file-content-repository.ts`
- `services/file-import-service.ts`
- `services/file-seed-service.ts`
- `services/file-tree-service.ts`

---

#### 第三步：ConfigDetailDrawer 改造（核心新功能）

`components/features/dev-workspace/ConfigDetailDrawer.vue` 是条目详情页，这里加入 notes 编辑器。

改动：
- 删 relatedDocs computed（原来从 filesStore 取关联文档）
- 删 relatedDocs UI 区块（`v-if="relatedDocs.length > 0"` 那段）
- 在条目详情底部加"说明"区域：
  ```vue
  <section class="detail-section detail-section--notes">
    <div class="section-header">
      <span class="section-title-text">{{ t('devWorkspace.configDetail.notes') }}</span>
    </div>
    <TiptapEditor
      :model-value="item.notes ?? ''"
      :vault-adapter="editorVaultAdapter"
      :editable="true"
      @update:model-value="handleNotesUpdate"
    />
  </section>
  ```
- `handleNotesUpdate` 防抖后调用 `devWorkspaceStore.updateConfigItem(item.id, { notes })`，然后调用 `syncStore.markWorkspaceActivity()`

---

#### 第四步：ProjectDetailPanel 改造

`components/features/projects/ProjectDetailPanel.vue` 加项目级说明编辑器。

改动：
- 删 relatedDocs 展示和跳转逻辑（原来通过 `ProjectDocumentLink` 展示关联文档）
- 删 `useFilesStore` 引用
- 原 `description` 字段改为读写 `project.notes`，渲染改用 TiptapEditor
- 保存调用 `devWorkspaceStore.updateProject(project.id, { notes })`

---

#### 第五步：DevWorkspacePanel 清理

`components/features/dev-workspace/DevWorkspacePanel.vue`

改动：
- 删 `existingDocIds` computed（从 filesStore.files 过滤）
- 删 `relatedDocLabels` computed（文档 ID → 文档名 map）
- 删 文档预览相关逻辑（原来打开 WorkspacePreviewDrawer 展示文档内容）
- 删 `filesStore` import 和初始化

---

#### 第六步：AddConfigModal 清理

`components/features/dev-workspace/AddConfigModal.vue`

改动：
- 删 "关联文档"表单字段（`relatedDocQuery`、文档选择 UI、`relatedDocIds` 相关）
- 删 `filesStore` import
- 新建配置时不再有 `relatedDocIds` 字段

---

#### 第七步：WorkspacePreviewDrawer 清理

`components/features/dev-workspace/WorkspacePreviewDrawer.vue`

改动：
- 删 文档预览模式（原 mode: 'document' 相关逻辑）
- 保留配置预览模式（mode: 'config'）

---

#### 第八步：GlobalSearchModal 改造

`components/features/search/GlobalSearchModal.vue`

改动：
- 删 文件搜索逻辑（`filesStore.files` 遍历、`loadContent` 读取文档内容）
- 改为只搜索配置条目（调用 `devWorkspaceStore` 的条目列表）
- `select-file` 事件改为 `select-item`，emit 配置条目 ID
- 相应调整 `ConsoleShell.vue` 中的 `handleSearchSelect`

---

#### 第九步：Dashboard 改造

`views/Dashboard.vue`

改动：
- 删 `recentDocuments` 面板（最近文档列表 UI 和 computed）
- 删 `documentCount` 统计
- 删 创建新文档的按钮和逻辑
- 删 `useFilesStore` import
- 删 `getCategoryForFile`、`routeForCategory` 等文档路由辅助函数
- 保留：最近访问的配置条目（`devWorkspaceStore` 已有 `lastAccessedAt` 字段）

---

#### 第十步：侧边栏和布局清理

**`components/layout/ConsoleSidebar.vue`**
- 删 Notes 入口（RouterLink to="/docs/notes"）
- 删 Snippets、Diaries 注释代码（彻底清除）
- 删 "知识库" section 整块
- 删 Recent、Favorites、Trash 入口（这三个依赖文件系统，不再有意义）
- 对应删除 `BookOpen`、`Calendar`、`Clock`、`Puzzle`、`Star`、`Trash2` 图标 import

**`components/layout/AppSidebar.vue`**
- 删 `recentCount`、`favoriteCount` computed（来自 filesStore）
- 删 `useFilesStore` import

**`components/layout/ConsoleShell.vue`**
- 删 `handleSearchSelect` 中的文件跳转逻辑，改为跳转到配置条目详情
- 删 `useFilesStore` import

---

#### 第十一步：Settings 清理

`components/features/settings/SettingsView.vue`

改动：
- 删 `resolveConflictToEditor(docId)` 函数（文件冲突跳转编辑器）
- 删 三处 `filesStore.refreshFiles()` 调用（同步设置保存后的刷新）
- 删 `remoteConflictEntries` 中的 docId 相关 UI（如有）
- 删 `useFilesStore` import

---

#### 第十二步：验证

```bash
pnpm build:web          # 无 TS 编译错误
pnpm test:unit          # 删除涉及 filesStore 的测试，其余通过
cd src-tauri && cargo check   # Rust 侧无影响
```

手动验证路径：
1. 创建配置条目 → 条目详情页底部有说明编辑器 → 写入内容 → 重新打开条目 → 内容持久化
2. 创建项目 → 项目详情有说明编辑器 → 写入内容 → 持久化
3. 全局搜索只返回配置条目，不返回文档
4. Dashboard 无文档相关面板，显示最近配置
5. 同步触发：保存条目说明后，工作区同步正常触发

---

### 风险点与缓解措施

| 风险 | 缓解 |
|---|---|
| `sync.ts` 重写量大，可能引入回归 | 先跑通无同步流程（sync disabled），确认 UI 层正常，再接入同步 |
| `notes` 字段加密边界 | 确认 `updateConfigItem` 写入后走 `saveToStorage` → 进 `workspace.enc`，审查存储层序列化路径 |
| Project.description 被外部模块引用 | 全局搜索 `\.description` 确认改名无遗漏 |
| GlobalSearch 改造后搜索体验下降 | notes 内容可在条目保存时建立内存索引，供搜索使用 |
| 路由变更导致旧书签/跳转失效 | 添加通配符重定向 `/docs/*` → `/dev-workspace`，`/recent` → `/dashboard` |

---

## 时间顺序建议

```
阶段一（拆分，已完成）→ 阶段二（nokuo-editor 独立迭代）→ 阶段三（主仓库改造）
```

阶段二与阶段三相互独立，可并行推进。主仓库只做阶段三。

---

*created: 2026-11-13*
*updated: 2026-11-13（修正阶段二定位；补全阶段三十二步执行清单；阶段三已落地于 feat/config-centric-notes 分支）*
