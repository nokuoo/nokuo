# Nokuo Block 设计

这份文档说明 Nokuo 当前编辑器里的 Block 体系，只描述已落地能力，不承诺历史计划中的旧方案。

## 当前边界

- 编辑器基于 Tiptap 3。
- Block 能力服务于开发者资源记录和结构化内容展示。
- 与 Vault 加密、文件树、导入导出相关的状态变更必须通过现有 store/service 链路完成。

## 主要入口

- `src/extensions/index.ts`
- `src/components/editor/`
- `src/components/features/dev-workspace/`
- `src/stores/files.ts`
- `src/stores/vault.ts`

## 设计原则

- 不把敏感字段写入日志、遥测或截图。
- 不在 Block 内绕过 Vault 写入路径。
- 不为了单个 UI 状态引入过度封装。
- 优先复用现有 Tiptap extension 和 Vue 组件模式。

## 相关文档

- [项目说明](../项目说明.md)
- [安全白皮书](../tech/05-安全白皮书.md)
