## TiptapEditor.vue 拆分重构计划

> **状态：已完成** (2026-06-11)
> 主组件 `<script setup>` 从 ~310 行缩减至 ~85 行，所有 176 个测试通过，`vue-tsc` 类型检查通过。

### 现状分析

`TiptapEditor.vue` 当前 413 行 `<script setup>`，承担 8 项独立职责，所有逻辑扁平地堆叠在一个组件里。随着 Markdown 粘贴、TOC、AI Menu 等功能持续迭代，主组件的维护成本正快速上升。

**当前职责清单与行号定位：**

| # | 职责 | 行范围 | 状态量 | 函数 |
|---|------|--------|--------|------|
| 1 | Editor 创建与生命周期 | L150-315 | `internalEditor`, `editor` (computed) | `parseContent`, `useEditor` 整块配置 |
| 2 | 图片拖放/粘贴上传 | L177-219 | 无独立状态 | 内联在 `handleDrop` / `handlePaste` |
| 3 | Markdown 粘贴转换 | L222-276 | `md` (MarkdownIt 实例) | 内联在 `handlePaste`，含正则检测 + MarkdownIt 渲染 |
| 4 | TOC 目录管理 | L142-143, L317-344 | `tocItems`, `showToc`, `scrollContainerRef` | `scrollToTocItem`, `getTocItemStyle` |
| 5 | Drag Handle 状态 | L146-148, L346-358 | `dragHandlePos`, `isDragHandleMenuOpen` | `onDragHandleNodeChange`, `handleDragMenuState` |
| 6 | Floating Menus (Bubble + AI) | L145, L148, L360-380 | `aiMenuRef`, `isAiMenuOpen` | `shouldShowBubbleMenu` |
| 7 | modelValue 双向同步 | L130-139, L383-403 | 无独立状态 | `parseContent`, `watch(modelValue)` |
| 8 | 冲突检测 UI | L126 | `hasConflict` (computed) | 仅一行 computed |

### 依赖关系图

```
                    props / stores
                         │
         ┌───────────────┼───────────────┐
         ▼               ▼               ▼
  useEditorMediaUpload  useEditorToc  useEditorModelSync
         │               │               │
         ▼               │               │
  useEditorPaste ◄───────┘               │
         │                               │
         ▼                               ▼
    useEditorRuntime ◄──────────── (接收 handlers)
         │
         ├──► useFloatingEditorMenus
         └──► drag handle callbacks
```

关键约束：`handlePaste` 和 `handleDrop` 必须注入到 `useEditor()` 的 `editorProps` 中，因此 media/paste 逻辑必须在 editor 创建之前就绪。

---

### 拆分方案：5 个 Composable

所有新 composable 放置在 `src/hooks/` 目录，与已有的 `use-editor-auto-save.ts`、`use-editor-conflict.ts` 等保持一致的命名和风格。

---

#### 1. `useEditorMediaUpload`

**职责：** 封装 S3 图片上传逻辑，返回 `uploadImage(file) → Promise<string | null>`。与 Editor 实例完全解耦。

**文件：** `src/hooks/use-editor-media-upload.ts`

```ts
import { useSettingsStore } from '@/stores/settings'
import { uploadToS3 } from '@/utils/storage'
import { useI18n } from 'vue-i18n'

export function useEditorMediaUpload() {
  const settingsStore = useSettingsStore()
  const { t } = useI18n()

  async function uploadImage(file: File): Promise<string | null> {
    if (!file.type.startsWith('image/') || !settingsStore.s3Config.enabled) {
      return null
    }
    try {
      return await uploadToS3(file, settingsStore.s3Config)
    } catch (e) {
      console.error(e)
      alert(t('editor.uploadFailed') + (e instanceof Error ? e.message : String(e)))
      return null
    }
  }

  function isImageFile(file: File): boolean {
    return file.type.startsWith('image/') && settingsStore.s3Config.enabled
  }

  return { uploadImage, isImageFile }
}
```

**无外部依赖，可独立测试。**

---

#### 2. `useEditorPaste`

**职责：** 将图片上传 + Markdown 粘贴检测组合为 ProseMirror `handlePaste` / `handleDrop` handler。

**文件：** `src/hooks/use-editor-paste.ts`

```ts
import { type Editor } from '@tiptap/vue-3'
import { type EditorView } from '@tiptap/pm/view'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'

interface UseEditorPasteOptions {
  editor: Ref<Editor | undefined>
  uploadImage: (file: File) => Promise<string | null>
  isImageFile: (file: File) => boolean
}

export function useEditorPaste(options: UseEditorPasteOptions) {
  const { editor, uploadImage, isImageFile } = options

  // MarkdownIt 实例 — 模块级单例，也可以放在这里惰性初始化
  const md = new MarkdownIt({ html: true, breaks: true, linkify: true }).use(taskLists)

  // Markdown 特征检测正则
  const markdownFeatures = [
    /^#+\s/m, /^\s*[-*+]\s/m, /^\s*\d+\.\s/m,
    /`[^`]+`/, /^```/m, /\[.+\]\(.+\)/,
    /^> /m, /\*\*.+\*\*/, /\*.+\*/, /^\|.+\|$/m,
  ]

  function isMarkdown(text: string): boolean {
    return markdownFeatures.some(regex => regex.test(text))
  }

  function handlePaste(view: EditorView, event: ClipboardEvent, slice: Slice): boolean {
    // 1. 图片上传
    const file = event.clipboardData?.files?.[0]
    if (file && isImageFile(file)) {
      event.preventDefault()
      uploadImage(file).then(url => {
        if (url) {
          const { schema } = view.state
          const node = schema.nodes.image.create({ src: url })
          view.dispatch(view.state.tr.replaceSelectionWith(node))
        }
      })
      return true
    }

    // 2. Markdown 转换
    const text = event.clipboardData?.getData('text/plain')
    if (text && isMarkdown(text)) {
      const { selection } = view.state
      if (selection.$from.parent.type.name === 'codeBlock') return false
      try {
        let processed = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n')
        processed = processed.replace(
          /\[\s*([^\]]+?)\s*\]\s*\(([^)]+?)\)/g,
          (_, label, url) => `[${label.trim()}](${url.trim()})`
        )
        const html = md.render(processed)
        editor.value?.commands.insertContent(html)
        return true
      } catch (e) {
        console.error('Markdown conversion failed:', e)
      }
    }
    return false
  }

  function handleDrop(view: EditorView, event: DragEvent, slice: Slice, moved: boolean): boolean {
    if (moved) return false
    const file = event.dataTransfer?.files?.[0]
    if (file && isImageFile(file)) {
      event.preventDefault()
      const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY })
      uploadImage(file).then(url => {
        if (url && coordinates) {
          const { schema } = view.state
          const node = schema.nodes.image.create({ src: url })
          view.dispatch(view.state.tr.insert(coordinates.pos, node))
        }
      })
      return true
    }
    return false
  }

  return { handlePaste, handleDrop }
}
```

**依赖 `useEditorMediaUpload` 的输出。MarkdownIt 实例从主组件移至此处。**

---

#### 3. `useEditorToc`

**职责：** TOC 数据收集、显隐控制、滚动定位、缩进样式计算。

**文件：** `src/hooks/use-editor-toc.ts`

```ts
import { ref, type Ref } from 'vue'
import type { TableOfContentDataItem } from '@tiptap/extension-table-of-contents'
import type { Editor } from '@tiptap/vue-3'

type TocItem = Pick<TableOfContentDataItem,
  'id' | 'itemIndex' | 'level' | 'pos' | 'textContent' | 'isActive' | 'dom'>

interface UseEditorTocOptions {
  editor: Ref<Editor | undefined>
  scrollContainerRef: Ref<HTMLElement | null>
}

export function useEditorToc(options: UseEditorTocOptions) {
  const { editor, scrollContainerRef } = options
  const tocItems = ref<TocItem[]>([])
  const showToc = ref(true)

  // 供 getExtensions 的 toc.onUpdate 回调使用
  function onTocUpdate(data: unknown) {
    tocItems.value = data as TocItem[]
  }

  function scrollToTocItem(item: TocItem) {
    const targetPos = Math.max(1, item.pos + 1)
    const container = scrollContainerRef.value
    if (container && item.dom instanceof HTMLElement) {
      const containerRect = container.getBoundingClientRect()
      const targetRect = item.dom.getBoundingClientRect()
      const nextScrollTop = container.scrollTop + targetRect.top - containerRect.top - 20
      container.scrollTo({ top: Math.max(0, nextScrollTop), behavior: 'smooth' })
      editor.value?.chain().focus().setTextSelection(targetPos).run()
      return
    }
    editor.value?.chain().focus().setTextSelection(targetPos).scrollIntoView().run()
  }

  function getTocItemStyle(item: TocItem) {
    return { paddingLeft: `${10 + (item.level - 1) * 14}px` }
  }

  return { tocItems, showToc, onTocUpdate, scrollToTocItem, getTocItemStyle }
}
```

**不依赖其他 composable，只接收 editor ref 和 scrollContainerRef。**

---

#### 4. `useFloatingEditorMenus`

**职责：** 统一管理 AI Menu 和 Bubble Menu 的显隐状态、Bubble Menu 的可见性判断、AI Menu 的 DOM 事件绑定。

**文件：** `src/hooks/use-floating-editor-menus.ts`

```ts
import { ref, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'

interface UseFloatingEditorMenusOptions {
  editor: Ref<Editor | undefined>
}

export function useFloatingEditorMenus(options: UseFloatingEditorMenusOptions) {
  const { editor } = options
  const aiMenuRef = ref()
  const isAiMenuOpen = ref(false)
  const isDragHandleMenuOpen = ref(false)

  // Bubble Menu 可见性 — 排除 SecretBlock / ServiceBlock
  function shouldShowBubbleMenu(props: {
    editor: Editor; view: EditorView; state: EditorState; from: number; to: number
  }): boolean {
    const { editor: ed, view, state, from, to } = props
    const { selection } = state
    if (selection.empty || !view.hasFocus()) return false
    if (selection.node && ['secretBlock', 'serviceBlock'].includes(selection.node.type.name)) return false
    if (ed.isActive('secretBlock') || ed.isActive('serviceBlock')) return false
    return true
  }

  // 在 editor onCreate 中调用，绑定自定义 DOM 事件
  function bindAiMenuListener(dom: HTMLElement) {
    dom.addEventListener('open-ai-menu', () => {
      aiMenuRef.value?.toggleMenu()
    })
  }

  return { aiMenuRef, isAiMenuOpen, isDragHandleMenuOpen, shouldShowBubbleMenu, bindAiMenuListener }
}
```

---

#### 5. `useEditorRuntime` — 主编辑器编排层

**职责：** 创建 editor 实例，将 paste/media handlers 注入 `editorProps`，处理 `onCreate` / `onUpdate` 生命周期，管理 modelValue 同步和 editable 切换。

**文件：** `src/hooks/use-editor-runtime.ts`

```ts
import { computed, watch, type Ref, type ComputedRef } from 'vue'
import { useEditor, type Editor } from '@tiptap/vue-3'
import { Extension } from '@tiptap/core'
import { getExtensions } from '@/extensions'
import { useVaultStore } from '@/stores/vault'

interface UseEditorRuntimeOptions {
  // Props 透传
  modelValue: ComputedRef<string | undefined>
  editable: ComputedRef<boolean | undefined>
  placeholder: ComputedRef<string | undefined>
  externalEditor: ComputedRef<Editor | undefined>

  // 来自其他 composable
  handlePaste: EditorProps['handlePaste']
  handleDrop: EditorProps['handleDrop']
  onTocUpdate: (data: unknown) => void
  scrollContainerRef: Ref<HTMLElement | null>
  bindAiMenuListener: (dom: HTMLElement) => void

  // 回调
  onContentUpdate: (editor: Editor) => void
}

export function useEditorRuntime(options: UseEditorRuntimeOptions) {
  const vaultStore = useVaultStore()

  function parseContent(content: string) {
    try {
      const json = JSON.parse(content)
      if (json && typeof json === 'object') return json
    } catch { /* markdown or raw */ }
    return content
  }

  const internalEditor = useEditor({
    content: parseContent(options.modelValue.value || ''),
    extensions: [
      ...getExtensions(options.placeholder.value, {
        toc: {
          onUpdate: options.onTocUpdate,
          scrollParent: () => options.scrollContainerRef.value ?? window,
        },
      }),
      Extension.create({
        name: 'forceSelectAll',
        addKeyboardShortcuts() {
          return { 'Mod-a': () => this.editor.commands.selectAll() }
        },
      }),
    ],
    editable: options.editable.value,
    editorProps: {
      attributes: { class: 'tiptap codex-editor' },
      handleDrop: options.handleDrop,
      handlePaste: options.handlePaste,
    },
    onUpdate: ({ editor }) => {
      options.onContentUpdate(editor)
    },
    onCreate: ({ editor }) => {
      const attrs = editor.state.doc.attrs.vault
      if (attrs?.salt && attrs?.check) void vaultStore.refreshVaultConfig()
      options.bindAiMenuListener(editor.view.dom)
    },
  })

  const editor = computed(() => options.externalEditor.value || internalEditor.value)

  // modelValue → editor 同步
  watch(options.modelValue, (newValue) => {
    if (!editor.value) return
    let newContent = newValue
    try {
      const json = JSON.parse(newValue || '{}')
      if (JSON.stringify(editor.value.getJSON()) === JSON.stringify(json)) return
    } catch { /* markdown */ }
    const content = parseContent(newContent || '')
    editor.value.commands.setContent(content, { emitUpdate: false })
    ;(editor.value.commands as any).updateTableOfContents?.()
  })

  // editable 切换
  watch(options.editable, (val) => editor.value?.setEditable(val))

  return { editor, parseContent }
}
```

---

### 重构后的 TiptapEditor.vue 主组件

拆分后主组件的 `<script setup>` 预计缩减到 ~60 行，只做组合编排和模板渲染：

```ts
<script setup lang="ts">
import { computed, ref } from 'vue'
import { EditorContent } from '@tiptap/vue-3'
import { useSyncStore } from '@/stores/sync'
import { useEditorMediaUpload } from '@/hooks/use-editor-media-upload'
import { useEditorPaste } from '@/hooks/use-editor-paste'
import { useEditorToc } from '@/hooks/use-editor-toc'
import { useFloatingEditorMenus } from '@/hooks/use-floating-editor-menus'
import { useEditorRuntime } from '@/hooks/use-editor-runtime'
// ... 组件 imports

const props = defineProps<{ ... }>()
const emit = defineEmits(['open-settings', 'update', 'update:modelValue', 'save'])
const syncStore = useSyncStore()

const scrollContainerRef = ref<HTMLElement | null>(null)
const hasConflict = computed(() => props.fileId && syncStore.conflicts.has(props.fileId))
const fullWidth = computed(() => !!props.fullWidth)

// 1. Media upload
const { uploadImage, isImageFile } = useEditorMediaUpload()

// 2. Paste (需要 editor ref，先创建占位 → 通过 getter 延迟绑定)
const editorRef = ref()
const { handlePaste, handleDrop } = useEditorPaste({
  editor: editorRef,
  uploadImage,
  isImageFile,
})

// 3. TOC
const { tocItems, showToc, onTocUpdate, scrollToTocItem, getTocItemStyle } = useEditorToc({
  editor: editorRef,
  scrollContainerRef,
})

// 4. Floating menus
const { aiMenuRef, isAiMenuOpen, isDragHandleMenuOpen, shouldShowBubbleMenu, bindAiMenuListener }
  = useFloatingEditorMenus({ editor: editorRef })

// 5. Editor runtime (编排层)
const { editor } = useEditorRuntime({
  modelValue: computed(() => props.modelValue),
  editable: computed(() => props.editable),
  placeholder: computed(() => props.placeholder),
  externalEditor: computed(() => props.editor),
  handlePaste,
  handleDrop,
  onTocUpdate,
  scrollContainerRef,
  bindAiMenuListener,
  onContentUpdate: (ed) => {
    emit('update:modelValue', JSON.stringify(ed.getJSON()))
    emit('update', { editor: ed })
  },
})

// 将 editor 同步给所有子 composable
editorRef.value = editor

// Drag handle callbacks（逻辑简单，留在主组件）
const dragHandlePos = ref<number | null>(null)
const onDragHandleNodeChange = ({ pos }: { pos: number | null, node: any }) => {
  const normalized = typeof pos === 'number' && pos >= 0 ? pos : null
  dragHandlePos.value = normalized
  if (normalized === null) {
    isDragHandleMenuOpen.value = false
    editor.value?.commands.setMeta('lockDragHandle', false)
  }
}
const handleDragMenuState = (isOpen: boolean) => {
  isDragHandleMenuOpen.value = isOpen
  editor.value?.commands.setMeta('lockDragHandle', isOpen)
}

defineExpose({ editor })
</script>
```

> **注意：** `editorRef` 用于解决 composable 之间的循环引用——paste/menus 需要 editor，但 editor 创建时又需要 paste handlers。通过先传 ref 占位、editor 创建后再赋值来打破循环。如果实际运行中有时序问题，可以改为传入 `() => editor.value` 的 getter 函数。

---

### 文件清单与位置

| 新文件 | 路径 | 预估行数 |
|--------|------|----------|
| useEditorMediaUpload | `src/hooks/use-editor-media-upload.ts` | ~30 |
| useEditorPaste | `src/hooks/use-editor-paste.ts` | ~80 |
| useEditorToc | `src/hooks/use-editor-toc.ts` | ~50 |
| useFloatingEditorMenus | `src/hooks/use-floating-editor-menus.ts` | ~40 |
| useEditorRuntime | `src/hooks/use-editor-runtime.ts` | ~70 |
| TiptapEditor.vue (重构后) | `src/components/editor/TiptapEditor.vue` | ~80 script + 模板/样式不变 |

---

### 迁移步骤（建议按顺序执行）

**Step 1 — 提取 useEditorMediaUpload（风险最低，完全独立）**
从 `handleDrop` 和 `handlePaste` 中提取图片上传逻辑。主组件中 `uploadToS3` 和 `settingsStore` 的引用改为调用 `uploadImage(file)`。验证拖放和粘贴图片上传正常。

**Step 2 — 提取 useEditorPaste（依赖 Step 1）**
将 `handlePaste` 中的 Markdown 检测 + 转换逻辑 + MarkdownIt 实例一起搬走。`handleDrop` 和 `handlePaste` 作为 `editorProps` 传入 `useEditor()`。验证粘贴 Markdown 文本和纯文本都正常。

**Step 3 — 提取 useEditorToc（独立模块）**
搬走 `tocItems`、`showToc`、`scrollToTocItem`、`getTocItemStyle` 以及 TOC 更新回调。验证目录侧边栏渲染、点击定位、显隐切换正常。

**Step 4 — 提取 useFloatingEditorMenus（独立模块）**
搬走 `aiMenuRef`、`isAiMenuOpen`、`shouldShowBubbleMenu`、AI menu DOM 事件绑定。验证 Bubble Menu 显隐和 AI Menu 触发正常。

**Step 5 — 提取 useEditorRuntime（编排层）**
将 `useEditor()` 调用、`parseContent`、`watch(modelValue)`、`watch(editable)`、`forceSelectAll` 扩展搬走。主组件只保留 composable 编排和 drag handle 状态。

**Step 6 — 清理主组件**
删除无用 import，确认模板绑定全部正常。运行已有测试用例。

---

### 风险与注意事项

**循环引用问题：** `useEditorPaste` 需要 editor ref 来调用 `editor.value.commands.insertContent(html)`，但 editor 创建时需要 paste handlers。解决方案是先创建 `editorRef = ref()`，传给 paste composable，editor 创建后立即赋值。如有问题可改用 getter 函数 `() => editor.value`。

**MarkdownIt 实例：** 当前是模块级单例。搬到 `useEditorPaste` 后可以保持惰性单例（模块级 `const md = ...`），避免重复创建。

**样式不变：** `<style scoped>` 和模板结构完全保持原样，本次重构只涉及 `<script setup>` 的逻辑拆分。

**测试策略：** 每个 composable 提取后应立即验证对应功能。`useEditorMediaUpload` 和 `useEditorToc` 可以写单元测试（不依赖 Editor 实例）。`useEditorPaste` 的 Markdown 检测逻辑也适合独立测试。
