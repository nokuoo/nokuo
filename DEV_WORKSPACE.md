# 开发者专区 (Dev Workspace) 设计文档

## 一、目标

为 melonEditor 构建一个独立的"开发者专区"模块，用于集中管理：
- 个人空间：API Keys、App Keys、密钥、AI 配置等
- 项目空间：数据库配置、服务器配置、不同项目的敏感配置

## 二、存储结构

```
vault/dev-workspace/           # 加密目录（使用 XChaCha20-Poly1305）
├── meta.json                   # 项目列表、分组定义（不含敏感信息）
├── personal.json              # 个人空间配置（加密）
└── projects/
    ├── {projectId}.json       # 每个项目配置（加密）
```

## 三、技术实现

| 层级 | 文件 | 职责 |
|------|------|------|
| **路由** | `router/index.ts` | `/dev-workspace` 页面，需要 vault 已解锁 |
| **Store** | `stores/devWorkspace.ts` | 配置 CRUD、加密读写、状态管理 |
| **视图** | `views/DevWorkspace.vue` | 主容器（列表页） |
| **视图** | `views/DevWorkspaceDetail.vue` | 配置详情编辑页 |
| **组件** | `DevWorkspaceTree.vue` | 左侧导航树（分组/项目） |
| **组件** | `DevWorkspaceNav.vue` | 空间切换（个人/项目） |
| **组件** | `ConfigCard.vue` | 配置卡片展示 |
| **组件** | `ConfigForms/*.vue` | 类型化表单（Database/Server/ApiKey/AiProvider）|

## 四、加密方式

复用现有：
- `cryptoService.encrypt()` / `decrypt()` 使用 XChaCha20-Poly1305
- `cryptoService.deriveSubKey(masterKey, contextId)` 为每个项目生成独立子密钥

## 五、页面布局

```
┌─────────────────────────────────────────────────────────────────┐
│  开发者专区                              [个人空间 ▼]             │
├──────────────────┬──────────────────────────────────────────────┤
│                  │                                               │
│  🟦 个人空间     │   ┌──────────┐ ┌──────────┐ ┌──────────┐    │
│   ├ 数据库      │   │ 卡片1    │ │ 卡片2    │ │ 卡片3    │    │
│   ├ 服务器      │   │ 主机配置 │ │ SSH配置  │ │ API Key  │    │
│   ├ API Keys   │   └──────────┘ └──────────┘ └──────────┘    │
│   └ AI 配置     │                                               │
│                 │   [+ 添加配置]                                 │
│  🟢 项目空间    │                                               │
│   ├ 项目A      │                                               │
│   ├ 项目B      │                                               │
│   └ 项目C      │                                               │
│                 │                                               │
└──────────────────┴─────────────────────────────────────────────┘
```

## 六、配置类型

| 类型 | 字段 |
|------|------|
| **数据库** | 名称、类型、主机、端口、数据库名、用户名、密码 |
| **服务器** | 名称、类型、主机、端口、用户名、密钥/密码 |
| **API Key** | 名称、服务商、Key、Secret、Endpoint、备注 |
| **AI 配置** | 提供商、API Key、Endpoint、模型默认值 |

## 七、实施步骤

### 1. Store 创建
- 文件: `src/stores/devWorkspace.ts`
- 类型定义 + CRUD + 加密读写
- 状态管理

### 2. 路由配置
- 文件: `src/router/index.ts`
- 添加 `/dev-workspace` 和 `/dev-workspace/:projectId/:configId`

### 3. 主视图
- 文件: `src/views/DevWorkspace.vue`
- 列表页布局

### 4. 详情视图
- 文件: `src/views/DevWorkspaceDetail.vue`
- 配置详情编辑页

### 5. 树形导航
- 文件: `src/components/features/dev-workspace/DevWorkspaceTree.vue`
- 左侧导航树

### 6. 配置卡片
- 文件: `src/components/features/dev-workspace/ConfigCard.vue`
- 卡片展示

### 7. 类型表单
- 文件: `src/components/features/dev-workspace/forms/DatabaseForm.vue`
- 文件: `src/components/features/dev-workspace/forms/ServerForm.vue`
- 文件: `src/components/features/dev-workspace/forms/ApiKeyForm.vue`
- 文件: `src/components/features/dev-workspace/forms/AiProviderForm.vue`

### 8. 侧边栏入口
- 文件: `src/components/layout/AppSidebar.vue`
- 添加开发者专区按钮

### 9. 国际化
- 文件: `src/i18n/*.json`
- 添加中文文案