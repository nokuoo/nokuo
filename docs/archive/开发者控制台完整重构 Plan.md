# 开发者控制台完整重构 Plan

## Summary

## Implementation Status

截至 2026-06-19，这份重构计划的大部分核心能力已经落地并通过验证：

- `ConsoleShell`、项目页、项目总览页、控制台侧栏、项目文档弱关联已接入主路由。
- Dev Workspace 已完成统一的 `fields` 数据模型、条件显示、项目间移动、克隆、结构化导入、YAML / Docker 导出。
- 单测、类型检查和 Web 构建已通过。

仍然保留的主要是兼容层和长尾整理项：

- 一些历史类型别名和桥接逻辑还在，用于兼容旧数据和旧调用方。
- 模板/校验器拆分、国际化和少量长尾模板仍可继续收尾。

下面的原始内容保留为设计与实现基线记录。

目标是把当前系统从“文档编辑器 + Dev Workspace 页面”升级为“开发者控制台 + 自由知识中心”。

核心结论：

- `项目 Project` 是一等实体。
- `客户 Customer` 只是项目的可选归属，不是强父级。
- `知识中心` 保留自由创建、自由分类、自由拖拽，不强制属于项目。
- `知识中心` 支持和项目弱关联。
- `Dev Workspace` 承载敏感配置、服务器、数据库、API Key、AI 配置等控制台能力。
- 顶部 `Context Bar` 是唯一项目/空间上下文控制器。
- 左侧栏只做功能入口，不再混合项目树、文档分类和状态控制。

最终架构：

```txt
ConsoleShell
├── ConsoleContextBar   # 当前项目、空间、搜索
├── ConsoleSidebar      # 功能入口
└── RouterView          # Dashboard / Dev Workspace / Projects / Docs / Tools
```

## Data Model

### Project

`Project` 不再假设一定属于客户。

```ts
export type ProjectType =
  | 'personal'
  | 'client'
  | 'learning'
  | 'internal'
  | 'opensource'
  | 'other'

export interface Project {
  id: string
  name: string
  customerId: string | null
  projectType: ProjectType
  tags: string[]
  description: string
  archived: boolean
  createdAt: number
  updatedAt: number
}
```

规则：

- `customerId = null` 表示非客户项目。
- `projectType = 'client'` 且 `customerId !== null` 表示客户项目。
- 用户自己的研发、学习、开源、内部工具都直接是项目，不挂客户。
- 删除客户时不删除项目，只把对应项目的 `customerId` 置为 `null`。

### Customer

```ts
export interface Customer {
  id: string
  name: string
  note: string
  createdAt: number
  updatedAt: number
}
```

规则：

- 客户只用于分组、筛选、归属展示。
- Dev Workspace 配置不直接绑定客户，只绑定项目或个人空间。

### Workspace Context

```ts
export type WorkspaceScope = 'personal' | 'project'

export interface WorkspaceContext {
  scope: WorkspaceScope
  workspaceId: string
  projectId: string | null
}
```

规则：

```txt
个人空间:
  scope = 'personal'
  workspaceId = 'personal'
  projectId = null

项目空间:
  scope = 'project'
  workspaceId = `project:${projectId}`
  projectId = 当前项目 ID
```

### ConfigItem

所有 Dev Workspace 配置补齐上下文字段。

```ts
export interface BaseConfigItem {
  id: string
  name: string
  type: ConfigType
  workspaceId: string
  projectId: string | null
  createdAt: number
  updatedAt: number
  lastAccessedAt?: number
  relatedDocIds?: string[]
}
```

规则：

- 个人 API Key、AI Provider 可放个人空间。
- 项目 DB、Server、项目 API Key、部署配置放项目空间。
- 配置可以关联文档，但文档不因此改变位置。

### Project Document Link

知识中心和项目使用弱关联。

```ts
export type ProjectDocumentRelationType =
  | 'spec'
  | 'api'
  | 'deploy'
  | 'note'
  | 'meeting'
  | 'other'

export interface ProjectDocumentLink {
  id: string
  projectId: string
  documentId: string
  relationType: ProjectDocumentRelationType
  createdAt: number
  updatedAt: number
}
```

规则：

- 文档默认不归属项目。
- 从项目上下文创建文档时，自动建立关联。
- 一个文档可以关联多个项目。
- 删除项目只删除关联关系，不删除文档。
- 删除文档时清理关联关系。

## Storage Migration

当前已有：

```txt
dev-workspace/
├── meta.json
└── projects.enc
```

重构后使用：

```txt
dev-workspace/
├── meta.json
└── workspace.enc
```

`workspace.enc` v2：

```ts
export interface DevWorkspaceDataV2 {
  version: 2
  customers: Customer[]
  projects: Project[]
  personalItems: ConfigItem[]
  projectItems: Record<string, ConfigItem[]>
  projectDocumentLinks: ProjectDocumentLink[]
}
```

迁移策略：

- 初始化时优先读取 `workspace.enc`。
- 如果不存在，则读取旧 `projects.enc`。
- 旧 `project.items` 迁移到 `projectItems[project.id]`。
- 旧项目补齐：
  - `projectType = customerId ? 'client' : 'personal'`
  - `tags = []`
  - `description = ''`
  - `archived = false`
  - `createdAt / updatedAt` 用当前时间兜底
- 旧配置补齐：
  - `workspaceId = project:${project.id}`
  - `projectId = project.id`
- 写入新 `workspace.enc` 后保留旧 `projects.enc`，不删除。

## Key Implementation Changes

### 1. Layout

新增：

- `src/components/layout/ConsoleShell.vue`
- `src/components/layout/ConsoleContextBar.vue`
- `src/components/layout/ConsoleSidebar.vue`

替换方向：

- `Editor.vue` 不再直接挂 `AppSidebar`。
- `DevWorkspaceView.vue` 不再直接挂 `AppSidebar`。
- `AppSidebar.vue` 可先保留兼容，逐步废弃。
- 已解锁后的主页面统一进入 `ConsoleShell`。

### 2. Router

调整 `src/router/index.ts`：

```txt
/public:
  /welcome
  /create-vault
  /restore-vault
  /unlock-vault
  /account

/protected under ConsoleShell:
  /dashboard
  /dev-workspace
  /dev-workspace/module/:module
  /projects
  /docs/notes
  /docs/snippets
  /docs/diaries
  /recent
  /favorites
  /trash
  /settings
```

兼容：

- `/editor` redirect 到 `/docs/notes`
- `/dev-workspace` 默认使用当前 ContextBar 上下文
- 解锁后默认进入 `/dashboard`

### 3. Dev Workspace Store

重构 `src/stores/devWorkspace.ts`：

新增状态：

- `currentWorkspaceScope`
- `currentWorkspaceId`
- `currentProjectId`
- `currentProjectModule`

新增方法：

- `setWorkspaceScope(scope)`
- `setCurrentProject(projectId)`
- `setCurrentProjectModule(module)`
- `getCurrentWorkspaceContext()`
- `getCurrentItems()`
- `addItemToCurrentContext(item)`
- `updateItemInCurrentContext(itemId, updates)`
- `deleteItemInCurrentContext(itemId)`
- `addProjectDocumentLink(payload)`
- `deleteProjectDocumentLink(linkId)`
- `getProjectDocumentLinks(projectId)`
- `getDocumentProjectLinks(documentId)`

保留现有导入、导出、粘贴识别、配置表单逻辑，但调用新的上下文 CRUD。

### 4. Dev Workspace UI

调整：

- `src/views/DevWorkspaceView.vue`
- `src/components/features/dev-workspace/DevWorkspacePanel.vue`
- `src/components/features/dev-workspace/DevWorkspaceNav.vue`
- `src/components/features/dev-workspace/DevWorkspaceTree.vue`

目标：

- `DevWorkspaceTree` 不再作为 Dev Workspace 内部左栏。
- 项目切换统一由 `ConsoleContextBar` 完成。
- `DevWorkspacePanel` 只展示当前空间、当前项目、当前模块的数据。
- `DevWorkspaceNav` 只保留搜索、筛选、平台类型筛选、视图切换。
- 模块切换由 `ConsoleSidebar` 的“当前项目功能”入口控制。

### 5. Projects Page

新增或改造项目管理页：

- `src/views/ProjectsView.vue`

功能：

- 创建项目
- 编辑项目
- 归档项目
- 删除项目
- 创建客户
- 编辑客户
- 删除客户
- 按项目类型筛选
- 按客户筛选
- 查看项目关联文档数量
- 查看项目配置数量

项目列表分组：

```txt
最近项目
我的项目
客户项目
学习项目
开源项目
内部工具
未分类项目
已归档
```

### 6. Knowledge Center

`Editor.vue` 改造为知识中心内容区。

保留：

- 文件树
- 文档新建
- 文件夹新建
- 拖拽排序
- 最近访问
- 收藏
- 回收站
- 编辑器完整能力

新增：

- 文档详情侧栏显示关联项目
- 在项目上下文中新建文档时自动关联当前项目
- 文档菜单增加：
  - 关联到项目
  - 从项目移除关联
  - 查看关联项目
- 项目页显示“关联文档”

不做：

- 不把知识中心文件树强制改成客户/项目树。
- 不要求每篇文档必须选择项目。
- 不移动现有文档真实路径。

## UI Behavior

### Context Bar

显示：

```txt
项目：默认项目 ▼    空间：个人空间 / 项目空间    搜索
```

行为：

- 切换项目：
  - 更新 `currentProjectId`
  - 项目空间 `workspaceId` 变为 `project:{projectId}`
  - 当前项目功能刷新
  - Dev Workspace 刷新
  - 知识中心不自动切换目录，只影响“项目关联文档”入口
- 切换个人空间：
  - `workspaceId = personal`
  - Dev Workspace 展示个人配置
  - 项目功能入口禁用或提示切回项目空间
- 切换项目空间：
  - 必须有当前项目
  - 没有项目时引导创建项目

### Sidebar

结构：

```txt
工作台
  Dashboard

工作空间
  Dev Workspace
  项目管理

当前项目功能
  项目总览
  数据库
  服务器
  API Keys
  AI 配置
  项目网址
  面板后台
  账号密码
  第三方平台
  开发接入
  关联文档

知识中心
  文档
  碎片
  日记

工具
  最近访问
  收藏
  回收站
  设置
```

禁用规则：

- 未选择项目时，“当前项目功能”禁用。
- 当前空间是个人空间时，项目专属入口提示切换项目空间。
- 知识中心入口永远可用。

## Test Plan

### Store Tests

更新 `src/stores/__tests__/devWorkspace.spec.ts`：

- v1 `projects.enc` 可迁移到 v2 `workspace.enc`
- 迁移后旧项目配置仍可读取
- 个人空间新增配置 `projectId = null`
- 项目空间新增配置绑定当前项目
- 删除客户不会删除项目
- 删除项目不会删除文档
- 删除项目会清理项目文档关联
- 一个文档可以关联多个项目
- 切换项目后当前模块重置为 `all`

### Router Tests

更新 `src/router/__tests__/router.spec.ts`：

- 未解锁访问 `/dashboard` 跳 `/unlock-vault`
- `/editor` 跳 `/docs/notes`
- `/dev-workspace/module/database` 设置模块为 `database`
- `/docs/notes` 不要求选择项目
- `/projects` 需要 vault 解锁

### Component Tests

新增或更新：

- `ConsoleContextBar.spec.ts`
- `ConsoleSidebar.spec.ts`
- `DevWorkspacePanel.spec.ts`
- `ProjectsView.spec.ts`

覆盖：

- 项目切换调用 `setCurrentProject`
- 空间切换调用 `setWorkspaceScope`
- 无项目时项目功能入口禁用
- 知识中心入口不受项目选择影响
- Dev Workspace 只展示当前上下文配置
- 项目页能展示关联文档数量

### Verification Commands

```bash
pnpm test:unit
pnpm vue-tsc --noEmit
pnpm build:web
```

## Implementation Order

1. 重构 `devWorkspaceStore` 数据模型和 v1 到 v2 迁移。
2. 增加 `ConsoleShell / ConsoleContextBar / ConsoleSidebar`。
3. 调整路由，把已解锁页面挂到 `ConsoleShell`。
4. 改造 `DevWorkspacePanel` 使用新上下文。
5. 新增 `ProjectsView`，迁移 `DevWorkspaceTree` 的项目/客户管理能力。
6. 改造 `Editor.vue` 为知识中心内容区，移除内部侧边栏。
7. 增加项目和文档弱关联能力。
8. 补齐国际化文案。
9. 补齐单测和类型检查。
10. 跑完整验证命令。

## Assumptions

- 这是完整重构，但仍优先复用现有表单、卡片、导入、粘贴识别、加密服务。
- 不重写编辑器核心。
- 不破坏现有知识中心自由创建能力。
- 不要求文档必须属于项目。
- 客户是可选归属，不是强父级。
- 旧加密数据必须自动迁移且可回滚。
