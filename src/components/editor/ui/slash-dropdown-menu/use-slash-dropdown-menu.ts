import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Code as CodeBlockIcon,
  Heading1 as HeadingOneIcon,
  Heading2 as HeadingTwoIcon,
  Heading3 as HeadingThreeIcon,
  Image as ImageIcon,
  List as ListIcon,
  ListOrdered as ListOrderedIcon,
  Quote as BlockquoteIcon,
  ListTodo as ListTodoIcon,
  Sparkles as AiSparklesIcon,
  Minus as MinusIcon,
  Type as TypeIcon,
  AtSign as AtSignIcon,
  SmilePlus as SmilePlusIcon,
  Table as TableIcon
} from 'lucide-vue-next'

import {
  isExtensionAvailable,
  isNodeInSchema,
} from '@/lib/tiptap-utils'
import { isSelectionInsideTable } from '@/components/editor/extensions/table-v3/lib/table-cell-guards'

import {
  findSelectionPosition,
  hasContentAbove,
} from '@/lib/tiptap-advanced-utils'

// import { addEmojiTrigger } from '@/components/tiptap-ui/emoji-trigger-button/use-emoji-trigger'
// import { addMentionTrigger } from '@/components/tiptap-ui/mention-trigger-button/use-mention-trigger'

const buildTexts = (t: (key: string, params?: Record<string, unknown>) => string) => ({
  continue_writing: {
    title: t('editor.slash.continue_writing.title'),
    subtext: t('editor.slash.continue_writing.subtext'),
    keywords: ['continue', 'write', 'continue writing', 'ai'],
    badge: AiSparklesIcon,
    group: t('editor.slash.groups.ai'),
  },
  ai_ask_button: {
    title: t('editor.slash.ai_ask_button.title'),
    subtext: t('editor.slash.ai_ask_button.subtext'),
    keywords: ['ai', 'ask', 'generate'],
    badge: AiSparklesIcon,
    group: t('editor.slash.groups.ai'),
  },
  text: {
    title: t('editor.slash.text.title'),
    subtext: t('editor.slash.text.subtext'),
    keywords: ['p', 'paragraph', 'text'],
    badge: TypeIcon,
    group: t('editor.slash.groups.style'),
  },
  heading_1: {
    title: t('editor.slash.heading_1.title'),
    subtext: t('editor.slash.heading_1.subtext'),
    keywords: ['h', 'heading1', 'h1'],
    badge: HeadingOneIcon,
    group: t('editor.slash.groups.style'),
  },
  heading_2: {
    title: t('editor.slash.heading_2.title'),
    subtext: t('editor.slash.heading_2.subtext'),
    keywords: ['h2', 'heading2', 'subheading'],
    badge: HeadingTwoIcon,
    group: t('editor.slash.groups.style'),
  },
  heading_3: {
    title: t('editor.slash.heading_3.title'),
    subtext: t('editor.slash.heading_3.subtext'),
    keywords: ['h3', 'heading3', 'subheading'],
    badge: HeadingThreeIcon,
    group: t('editor.slash.groups.style'),
  },
  bullet_list: {
    title: t('editor.slash.bullet_list.title'),
    subtext: t('editor.slash.bullet_list.subtext'),
    keywords: ['ul', 'li', 'list', 'bulletlist', 'bullet list'],
    badge: ListIcon,
    group: t('editor.slash.groups.style'),
  },
  ordered_list: {
    title: t('editor.slash.ordered_list.title'),
    subtext: t('editor.slash.ordered_list.subtext'),
    keywords: ['ol', 'li', 'list', 'numberedlist', 'numbered list'],
    badge: ListOrderedIcon,
    group: t('editor.slash.groups.style'),
  },
  task_list: {
    title: t('editor.slash.task_list.title'),
    subtext: t('editor.slash.task_list.subtext'),
    keywords: ['tasklist', 'task list', 'todo', 'checklist'],
    badge: ListTodoIcon,
    group: t('editor.slash.groups.style'),
  },
  quote: {
    title: t('editor.slash.quote.title'),
    subtext: t('editor.slash.quote.subtext'),
    keywords: ['quote', 'blockquote'],
    badge: BlockquoteIcon,
    group: t('editor.slash.groups.style'),
  },
  code_block: {
    title: t('editor.slash.code_block.title'),
    subtext: t('editor.slash.code_block.subtext'),
    keywords: ['code', 'pre'],
    badge: CodeBlockIcon,
    group: t('editor.slash.groups.style'),
  },
  mention: {
    title: t('editor.slash.mention.title'),
    subtext: t('editor.slash.mention.subtext'),
    keywords: ['mention', 'user', 'item', 'tag'],
    badge: AtSignIcon,
    group: t('editor.slash.groups.insert'),
  },
  emoji: {
    title: t('editor.slash.emoji.title'),
    subtext: t('editor.slash.emoji.subtext'),
    keywords: ['emoji', 'emoticon', 'smiley'],
    badge: SmilePlusIcon,
    group: t('editor.slash.groups.insert'),
  },
  table: {
    title: t('editor.slash.table.title'),
    subtext: t('editor.slash.table.subtext'),
    aliases: ['table', 'insertTable'],
    badge: TableIcon,
    group: t('editor.slash.groups.insert'),
  },
  divider: {
    title: t('editor.slash.divider.title'),
    subtext: t('editor.slash.divider.subtext'),
    keywords: ['hr', 'horizontalRule', 'line', 'separator'],
    badge: MinusIcon,
    group: t('editor.slash.groups.insert'),
  },
  image: {
    title: t('editor.slash.image.title'),
    subtext: t('editor.slash.image.subtext'),
    keywords: [
      'image',
      'imageUpload',
      'upload',
      'img',
      'picture',
      'media',
      'url',
    ],
    badge: ImageIcon,
    group: t('editor.slash.groups.upload'),
  },
})

const getItemImplementations = (t: (key: string, params?: Record<string, unknown>) => string) => {
  return {
    // AI
    continue_writing: {
      check: (editor: any) => {
        // Warning: hasContentAbove check might be expensive or undefined if utils missing
        try {
          const { hasContent } = hasContentAbove(editor)
          const extensionsReady = isExtensionAvailable(editor, [
            'ai',
            'aiAdvanced',
          ])
          return extensionsReady && hasContent
        } catch {
          return false
        }
      },
      action: ({ editor }: any) => {
        const editorChain = editor.chain().focus()
        const nodeSelectionPosition = findSelectionPosition({ editor })

        if (nodeSelectionPosition !== null) {
          editorChain.setNodeSelection(nodeSelectionPosition)
        }

        editorChain.run()
        
        // Assuming AI extension commands exist
        if (editor.commands.aiGenerationShow) {
            editor.chain().focus().aiGenerationShow().run()
        }

        requestAnimationFrame(() => {
          try {
             const { hasContent, content } = hasContentAbove(editor)
             const snippet =
               content.length > 500 ? `...${content.slice(-500)}` : content

             const prompt = hasContent
               ? t('editor.slash.prompts.continueWriting', { context: snippet })
               : t('editor.slash.prompts.startWriting')

             if (editor.commands.aiTextPrompt) {
                 editor
                   .chain()
                   .focus()
                   .aiTextPrompt({
                     stream: true,
                     format: 'rich-text',
                     text: prompt,
                   })
                   .run()
             }
          } catch (e) {
              console.error('Error in continue_writing:', e)
          }
        })
      },
    },
    ai_ask_button: {
      check: (editor: any) =>
        isExtensionAvailable(editor, ['ai', 'aiAdvanced']),
      action: ({ editor }: any) => {
        const editorChain = editor.chain().focus()
        const nodeSelectionPosition = findSelectionPosition({ editor })

        if (nodeSelectionPosition !== null) {
          editorChain.setNodeSelection(nodeSelectionPosition)
        }

        editorChain.run()
        if (editor.commands.aiGenerationShow) {
          editor.chain().focus().aiGenerationShow().run()
        }
      },
    },

    // Style
    text: {
      check: (editor: any) => isNodeInSchema(editor, 'paragraph'),
      action: ({ editor }: any) => {
        editor.chain().focus().setParagraph().run()
      },
    },
    heading_1: {
      check: (editor: any) => isNodeInSchema(editor, 'heading'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleHeading({ level: 1 }).run()
      },
    },
    heading_2: {
      check: (editor: any) => isNodeInSchema(editor, 'heading'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleHeading({ level: 2 }).run()
      },
    },
    heading_3: {
      check: (editor: any) => isNodeInSchema(editor, 'heading'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleHeading({ level: 3 }).run()
      },
    },
    bullet_list: {
      check: (editor: any) => isNodeInSchema(editor, 'bulletList'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleBulletList().run()
      },
    },
    ordered_list: {
      check: (editor: any) => isNodeInSchema(editor, 'orderedList'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleOrderedList().run()
      },
    },
    task_list: {
      check: (editor: any) => isNodeInSchema(editor, 'taskList'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleTaskList().run()
      },
    },
    quote: {
      check: (editor: any) => isNodeInSchema(editor, 'blockquote'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleBlockquote().run()
      },
    },
    code_block: {
      check: (editor: any) => isNodeInSchema(editor, 'codeBlock'),
      action: ({ editor }: any) => {
        editor.chain().focus().toggleNode('codeBlock', 'paragraph').run()
      },
    },

    // Insert
    mention: {
      check: (editor: any) =>
        isExtensionAvailable(editor, ['mention', 'mentionAdvanced']),
      action: ({ editor }: any) => {
        // addMentionTrigger(editor)
        editor.chain().focus().insertContent('@').run()
      },
    },
    emoji: {
      check: (editor: any) =>
        isExtensionAvailable(editor, ['emoji', 'emojiPicker']),
      action: ({ editor }: any) => {
        // addEmojiTrigger(editor)
        editor.chain().focus().insertContent(':').run()
      },
    },
    divider: {
      check: (editor: any) => isNodeInSchema(editor, 'horizontalRule'),
      action: ({ editor }: any) => {
        editor.chain().focus().setHorizontalRule().run()
      },
    },
    table: {
      check: (editor: any) => isNodeInSchema(editor, 'table') && !isSelectionInsideTable(editor),
      action: ({ editor }: any) => {
        if (isSelectionInsideTable(editor)) {
          return
        }
        editor
          .chain()
          .focus()
          .insertTable({
            rows: 3,
            cols: 3,
            withHeaderRow: false,
          })
          .run()
      },
    },

    // Upload
    image: {
      check: (editor: any) => isNodeInSchema(editor, 'image'),
      action: ({ editor }: any) => {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'imageUpload',
          })
          .run()
      },
    },
  }
}

function organizeItemsByGroups(items: any[], showGroups: boolean) {
  if (!showGroups) {
    return items.map((item) => ({ ...item, group: '' }))
  }

  const groups: Record<string, any[]> = {}

  // Group items
  items.forEach((item) => {
    const groupLabel = item.group || ''
    if (!groups[groupLabel]) {
      groups[groupLabel] = []
    }
    groups[groupLabel].push(item)
  })

  // Flatten groups in order (this maintains the visual order for keyboard navigation)
  const organizedItems: any[] = []
  Object.entries(groups).forEach(([, groupItems]) => {
    organizedItems.push(...groupItems)
  })

  return organizedItems
}

/**
 * Custom hook for slash dropdown menu functionality
 */
export function useSlashDropdownMenu(config: { editor?: any; enabledItems?: string[]; showGroups?: boolean; itemGroups?: Record<string, string>; customItems?: any[] } = {}) {
  const { t } = useI18n()
  const texts = computed(() => buildTexts(t))

  const getSlashMenuItems = (editor: any) => {
    const items: any[] = []

    const enabledItems =
      config.enabledItems || Object.keys(texts.value)
    const showGroups = config.showGroups !== false

    const itemImplementations = getItemImplementations(t)

    enabledItems.forEach((itemType) => {
      const itemImpl = (itemImplementations as any)[itemType]
      const itemText = texts.value[itemType as keyof typeof texts.value]

      if (itemImpl && itemText && itemImpl.check(editor)) {
        const item: any = {
          onSelect: ({ editor }: any) => itemImpl.action({ editor }),
          ...itemText,
        }

        if (config.itemGroups?.[itemType]) {
          item.group = config.itemGroups[itemType]
        } else if (!showGroups) {
          item.group = ''
        }

        items.push(item)
      }
    })

    if (config.customItems) {
      items.push(...config.customItems)
    }

    // Reorganize items by groups to ensure keyboard navigation works correctly
    return organizeItemsByGroups(items, showGroups)
  }

  return {
    getSlashMenuItems,
    config,
  }
}
