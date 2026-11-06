import { clipboardService } from '@/services/clipboard-service'
import { notificationService } from '@/services/notification-service'
import type { Ref } from 'vue'

interface EditorLikeRef {
  editor?: {
    getHTML: () => string
    getText: () => string
  }
}

interface UseEditorClipboardOptions {
  editorRef: Ref<EditorLikeRef | undefined>
  getWeChatStyledHTML: (html: string) => string
}

export const useEditorClipboard = ({
  editorRef,
  getWeChatStyledHTML,
}: UseEditorClipboardOptions) => {
  const handleCopyToWeChat = async () => {
    if (!editorRef.value?.editor) return

    try {
      const html = editorRef.value.editor.getHTML()
      const styledHtml = getWeChatStyledHTML(html)
      await clipboardService.writeHtml(styledHtml, editorRef.value.editor.getText())
      notificationService.info('已复制！可直接粘贴到微信公众号或知乎编辑器中。')
    } catch (err) {
      console.error('Copy failed:', err)
      notificationService.error('复制失败，请重试。')
    }
  }

  return {
    handleCopyToWeChat,
  }
}
