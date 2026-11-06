import { ref, type Ref } from 'vue'
import type { TableOfContentDataItem } from '@tiptap/extension-table-of-contents'
import type { Editor } from '@tiptap/vue-3'

export type TocItem = Pick<TableOfContentDataItem,
  'id' | 'itemIndex' | 'level' | 'pos' | 'textContent' | 'isActive' | 'dom'>

interface UseEditorTocOptions {
  editor: Ref<Editor | undefined>
  scrollContainerRef: Ref<HTMLElement | null>
}

export const useEditorToc = (options: UseEditorTocOptions) => {
  const { editor, scrollContainerRef } = options

  const tocItems = ref<TocItem[]>([])
  const showToc = ref(true)

  /** 供 getExtensions 的 toc.onUpdate 回调使用 */
  const onTocUpdate = (data: unknown) => {
    tocItems.value = data as TocItem[]
  }

  const scrollToTocItem = (item: TocItem) => {
    const targetPos = Math.max(1, item.pos + 1)
    const container = scrollContainerRef.value

    if (container && item.dom instanceof HTMLElement) {
      const containerRect = container.getBoundingClientRect()
      const targetRect = item.dom.getBoundingClientRect()
      const topOffset = 20
      const nextScrollTop = container.scrollTop + targetRect.top - containerRect.top - topOffset

      container.scrollTo({
        top: Math.max(0, nextScrollTop),
        behavior: 'smooth',
      })
      editor.value?.chain().focus().setTextSelection(targetPos).run()
      return
    }

    editor.value?.chain().focus().setTextSelection(targetPos).scrollIntoView().run()
  }

  const getTocItemStyle = (item: TocItem) => {
    const basePadding = 10
    const levelIndent = (item.level - 1) * 14
    return {
      paddingLeft: `${basePadding + levelIndent}px`,
    }
  }

  return {
    tocItems,
    showToc,
    onTocUpdate,
    scrollToTocItem,
    getTocItemStyle,
  }
}
