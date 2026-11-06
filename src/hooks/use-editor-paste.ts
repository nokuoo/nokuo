import { type Ref } from 'vue'
import { type Editor } from '@tiptap/vue-3'
import { type EditorView } from '@tiptap/pm/view'
import { type Slice } from '@tiptap/pm/model'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'

interface UseEditorPasteOptions {
  editor: Ref<Editor | undefined>
  uploadImage: (file: File) => Promise<string | null>
  isImageFile: (file: File) => boolean
}

const md = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: true,
}).use(taskLists)

const markdownFeatures = [
  /^#+\s/m,           // 标题
  /^\s*[-*+]\s/m,     // 列表
  /^\s*\d+\.\s/m,     // 有序列表
  /`[^`]+`/,          // 行内代码
  /^```/m,            // 代码块
  /\[.+\]\(.+\)/,     // 链接
  /^> /m,             // 引用
  /\*\*.+\*\*/,       // 粗体
  /\*.+\*/,           // 斜体
  /^\|.+\|$/m,        // 表格
]

function isMarkdownText(text: string): boolean {
  return markdownFeatures.some(regex => regex.test(text))
}

function preprocessMarkdown(text: string): string {
  let processed = text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')

  // 修复断行的链接 [ \n text \n ](url)
  processed = processed.replace(
    /\[\s*([^\]]+?)\s*\]\s*\(([^)]+?)\)/g,
    (_, label, url) => `[${label.trim()}](${url.trim()})`,
  )

  return processed
}

export const useEditorPaste = (options: UseEditorPasteOptions) => {
  const { editor, uploadImage, isImageFile } = options

  const handleDrop = (view: EditorView, event: DragEvent, _slice: Slice, moved: boolean): boolean => {
    if (moved) return false
    const file = event.dataTransfer?.files?.[0]
    if (!file || !isImageFile(file)) return false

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

  const handlePaste = (view: EditorView, event: ClipboardEvent, _slice: Slice): boolean => {
    // 1. 处理图片上传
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

    // 2. 检测 Markdown 粘贴
    const text = event.clipboardData?.getData('text/plain')
    if (!text || !isMarkdownText(text)) return false

    // 在代码块中不拦截
    const { selection } = view.state
    if (selection.$from.parent.type.name === 'codeBlock') return false

    try {
      const html = md.render(preprocessMarkdown(text))
      if (editor.value) {
        editor.value.commands.insertContent(html)
        return true
      }
    } catch (e) {
      console.error('Markdown conversion failed:', e)
    }
    return false
  }

  return { handlePaste, handleDrop }
}
