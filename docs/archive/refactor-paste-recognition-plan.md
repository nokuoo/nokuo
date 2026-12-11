## 粘贴识别精简与导入系统统一计划

### 背景

粘贴识别功能投入了约 3,100 行代码、7 个提取器，但核心问题在于松散推断（loose extractor）的准确率不可控。
对于结构化输入（JSON、.env、SSH config、数据库连接串、KV 对、表格），六个结构化提取器的识别率很高。
但对于纯文本松散行，loose extractor 基于位置启发式猜测，容易误导用户。

同时，导入系统已有成熟的适配器模式、审核流程、重复检测和批量执行能力，但缺少"粘贴文本"入口。

### 目标

1. **做减法**：移除 loose extractor，只保留高置信度的结构化识别能力
2. **明确支持格式**：在 UI 上清晰展示支持的粘贴格式，引导用户粘贴合适的内容
3. **识别失败时友好引导**：不再硬猜，而是告诉用户"无法识别"并给出建议
4. **统一入库**：将粘贴识别引擎包装为导入系统的一个适配器，让两条路径共享审核/去重/执行流程

### 变更清单

#### Phase 1：精简粘贴识别核心引擎

**文件：`paste-recognition/extractors/index.ts`**
- 移除 `looseExtractor` 的导入和导出
- 只保留 6 个 primary extractors

**文件：`paste-recognition/index.ts`（parsePasteRecognition 函数）**
- 移除 lines 56-71 的 loose extractor 调用块（`unresolvedLineEntries` 收集、`looseExtractor.extract()` 调用、`evidence.push(...looseEvidence)`）
- 移除第二次 `resolveEvidence(evidence)` 调用
- 将 leftover lines 全部归入 `leftoverLines`（不再尝试松散推断）
- 当 `hasRecognizedFields` 为 false 时返回 null（行为不变，但原因从"loose也没猜出来"变为"结构化提取器没有识别到"）

**文件：`paste-recognition/extractors/loose.ts`**
- 保留文件但标记为 deprecated，或直接删除
- 如果 `text-utils.ts` 中的 `looksLikeSecret`、`looksLikeUsername`、`looksLikeName` 仅被 loose 使用，也一并清理

**文件：`paste-recognition/scoring.ts`**
- 提高最低置信度阈值：将 fallback 类型的 score 从 8 降至 0，使置信度更低
- 或者：当没有任何 primary extractor 产出有效 evidence 时，直接返回空结果而非兜底

**文件：`paste-recognition/dictionaries.ts`**
- 保留所有别名和关键词字典（结构化提取器仍在使用）

#### Phase 2：更新粘贴识别 UI

**文件：`PasteRecognitionDrawer.vue`**
- 在 textarea 下方新增"支持格式提示"区域，以淡色小字列出：
  - 数据库连接串（`mysql://`, `postgresql://`, `redis://` 等）
  - SSH 配置块（`Host`, `HostName`, `User`, `Port`）
  - PEM 私钥
  - JSON 对象
  - 键值对（`.env` 格式、`key: value`、`key=value`）
  - 表格数据（带表头的 tab/pipe 分隔格式）
- 当识别失败（recognitionState === 'empty'）时：
  - 显示更具体的引导文案："未识别到结构化配置内容。请粘贴上述格式的内容，或使用导入功能批量导入。"
  - 新增一个按钮"打开导入向导"，emit 一个新事件 `open-import`
- 移除 `confidence` 低于 60 时的候选类型展示（减少噪音）

**文件：`AddConfigModal.vue`**
- 监听 PasteRecognitionDrawer 的 `open-import` 事件，关闭添加配置弹窗并打开导入向导

#### Phase 3：创建 paste-text 导入适配器

**新文件：`import/adapters/paste-text/index.ts`**
- 导出 `parsePasteText(source: string, text: string): ImportDraft[]`
- 调用 `parsePasteRecognition(text)` 获取识别结果
- 如果识别成功，使用 `buildConfigDraftFromParsedPaste()` 生成 draft
- 将 PasteRecognitionResult 的 fields 映射到 ImportDraft 的 providedFields
- 将 warnings 映射到 ImportDraft 的 warnings
- 如果识别失败（返回 null），返回一个 `draft: null, unsupportedReason: '无法识别...'` 的 ImportDraft

**文件：`import/types.ts`**
- 在 `ImportSourceKind` 类型中新增 `'paste-text'`

**文件：`import/index.ts`**
- 新增 `export * from './adapters/paste-text'`

#### Phase 4：更新导入向导 UI

**文件：`ImportWizardDialog.vue`**
- 在 `availableSources` 数组中新增第三张卡片：
  ```
  { value: 'paste-text', label: '粘贴文本识别', description: '粘贴配置片段自动识别', badge: 'TEXT', icon: ClipboardPaste }
  ```
- 在 Step 2 中新增 `wizard.source === 'paste-text'` 的面板：
  - 一个 textarea 供用户粘贴
  - 支持格式提示（同 PasteRecognitionDrawer 中的提示）
  - 一个"识别"按钮
- 点击识别后调用 `parsePasteText()`，进入 `parseIntoReview()` 流程
- 复用现有的 Step 3 审核流程和 Step 4 结果展示

#### Phase 5：更新测试

**文件：`__tests__/paste-recognition.spec.ts`**
- 更新依赖 loose extractor 的测试用例：
  - `'recognizes loose credential lines and keeps the main fields'`：移除或改为期望返回 null
  - `'recognizes localhost as a host'`：`localhost\nroot\npassword123` 这种纯松散输入，移除 loose 后可能无法识别，需要调整预期
  - `'uses loose parsing to complete missing credentials after structured host fields'`：`主机: 1.2.3.4\nroot\nPass1234` 中 `root` 和 `Pass1234` 是 loose 补全的，移除后预期变化
  - `'keeps account and panel as visible candidates for URL credentials'`：`https://admin.example.com/login\nadmin\nPass1234` 中 `admin` 和 `Pass1234` 是 loose 补全的
- 新增测试：验证结构化提取器仍然正常工作
- 新增测试：验证无结构化匹配时返回 null 而非猜测

**新文件：`__tests__/paste-text-import.spec.ts`**
- 测试 paste-text 适配器正确地将识别结果转为 ImportDraft
- 测试识别失败时返回 unsupported draft

### 不变更的文件

- `paste-recognition/extractors/private-key.ts` - 保持不变
- `paste-recognition/extractors/json.ts` - 保持不变
- `paste-recognition/extractors/table.ts` - 保持不变
- `paste-recognition/extractors/ssh.ts` - 保持不变
- `paste-recognition/extractors/key-value.ts` - 保持不变
- `paste-recognition/extractors/connection-string.ts` - 保持不变
- `paste-recognition/dictionaries.ts` - 保持不变
- `paste-recognition/text-utils.ts` - 保留结构化提取器使用的工具函数，清理仅 loose 使用的函数
- `paste-recognition/evidence.ts` - 保持不变
- `paste-recognition/draft-builder.ts` - 保持不变
- `paste-recognition/types.ts` - 保持不变
- `import/review/index.ts` - 保持不变（通用审核逻辑）
- `import/executor/index.ts` - 保持不变（通用执行逻辑）
- `usePasteRecognition.ts` - 保持不变（composable 逻辑不受影响）

### 预期效果

| 场景 | 改动前 | 改动后 |
|------|--------|--------|
| 粘贴 `mysql://root:pass@host:3306/db` | 精确识别 | 精确识别（不变） |
| 粘贴 `.env` 环境变量块 | 精确识别 | 精确识别（不变） |
| 粘贴 SSH config 块 | 精确识别 | 精确识别（不变） |
| 粘贴 PEM 私钥 | 精确识别 | 精确识别（不变） |
| 粘贴 JSON 配置对象 | 精确识别 | 精确识别（不变） |
| 粘贴中文 KV 面板信息 | 精确识别 | 精确识别（不变） |
| 粘贴 `主机: 1.2.3.4\nroot\nPass1234` | 部分识别（host 由 KV 识别，root/Pass 由 loose 猜测） | 仅识别 host，其余作为未识别内容提示 |
| 粘贴 `localhost\nroot\npassword123` | loose 猜测为 server/account | 返回"无法识别"，引导用户改用结构化格式 |
| 从 Bitwarden 批量导入 | 仅支持 account 类型 | 不变（后续扩展） |
| 粘贴文本通过导入向导 | 不支持 | 支持，享受完整审核/去重流程 |
