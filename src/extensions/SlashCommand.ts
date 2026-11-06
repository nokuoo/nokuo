import { Extension } from '@tiptap/core'
import Suggestion from '@tiptap/suggestion'
import { VueRenderer } from '@tiptap/vue-3'
import tippy from 'tippy.js'
import CommandsList from '../components/editor/ui/CommandsList.vue'
import { 
  Heading1, Heading2, Heading3, 
  List, ListOrdered, ListTodo, 
  Quote, Code2, Table, Image,
  Text, Highlighter,
  Sigma, Smile, AtSign, Minus, PenTool
} from 'lucide-vue-next'
import { useSettingsStore } from '../stores/settings'
import { uploadToS3 } from '../utils/storage'
import { notificationService } from '../services/notification-service'
import i18n from '../i18n'
import { isSelectionInsideTable } from '../components/editor/extensions/table-v3/lib/table-cell-guards'

const getSuggestionItems = ({ query, editor }) => {
  const t = (key: string) => i18n.global.t(key)

  const items = [
    // 基础 (Basic)
    {
      title: t('commands.image.title'),
      group: 'commands.groups.basic',
      badge: Image,
      subtext: t('commands.image.subtext'),
      command: ({ editor, range }) => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'image/*'
        input.onchange = async (e) => {
          const file = (e.target as HTMLInputElement).files?.[0]
          if (file) {
            try {
              const settingsStore = useSettingsStore()
              if (!settingsStore.s3Config.enabled) {
                 notificationService.error(t('commands.errorS3'))
                 return
              }
              const url = await uploadToS3(file, settingsStore.s3Config)
              if (url) {
                editor.chain().focus().deleteRange(range).setImage({ src: url }).run()
              }
            } catch (error: any) {
              console.error('Upload failed:', error)
              const reason = error instanceof Error ? error.message : String(error)
              notificationService.error(`${t('commands.errorUpload')}${reason}`)
            }
          }
        }
        input.click()
      },
    },
    {
      title: t('commands.table.title'),
      group: 'commands.groups.basic',
      badge: Table,
      subtext: t('commands.table.subtext'),
      command: ({ editor, range }) => {
        if (isSelectionInsideTable(editor)) {
          return
        }
        editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
      },
    },
    {
      title: t('commands.callout.title'),
      group: 'commands.groups.basic',
      badge: Highlighter,
      subtext: t('commands.callout.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleCallout().run()
      },
    },
    {
      title: t('commands.divider.title'),
      group: 'commands.groups.basic',
      badge: Minus,
      subtext: t('commands.divider.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHorizontalRule().run()
      },
    },

    // 文本 (Text)
    {
      title: t('commands.text.title'),
      group: 'commands.groups.text',
      badge: Text,
      subtext: t('commands.text.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode('paragraph').run()
      },
    },
    {
      title: t('commands.h1.title'),
      group: 'commands.groups.text',
      badge: Heading1,
      subtext: t('commands.h1.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode('heading', { level: 1 }).run()
      },
    },
    {
      title: t('commands.h2.title'),
      group: 'commands.groups.text',
      badge: Heading2,
      subtext: t('commands.h2.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode('heading', { level: 2 }).run()
      },
    },
    {
      title: t('commands.h3.title'),
      group: 'commands.groups.text',
      badge: Heading3,
      subtext: t('commands.h3.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode('heading', { level: 3 }).run()
      },
    },
    {
      title: t('commands.quote.title'),
      group: 'commands.groups.text',
      badge: Quote,
      subtext: t('commands.quote.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode('blockquote').run()
      },
    },

    // 列表 (List)
    {
      title: t('commands.ul.title'),
      group: 'commands.groups.list',
      badge: List,
      subtext: t('commands.ul.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleBulletList().run()
      },
    },
    {
      title: t('commands.ol.title'),
      group: 'commands.groups.list',
      badge: ListOrdered,
      subtext: t('commands.ol.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleOrderedList().run()
      },
    },
    {
      title: t('commands.task.title'),
      group: 'commands.groups.list',
      badge: ListTodo,
      subtext: t('commands.task.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleTaskList().run()
      },
    },

    // 插入 (Insert)
    {
      title: t('commands.math.title'),
      group: 'commands.groups.advanced',
      badge: Sigma,
      subtext: t('commands.math.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertContent({ type: 'mathBlock' }).run()
      },
    },
    {
      title: t('commands.code.title'),
      group: 'commands.groups.advanced',
      badge: Code2,
      subtext: t('commands.code.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode('codeBlock').run()
      },
    },
    {
      title: t('commands.paper.title'),
      group: 'commands.groups.advanced',
      badge: PenTool,
      subtext: t('commands.paper.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertContent({ type: 'paper' }).run()
      },
    },
    {
      title: t('commands.emoji.title'),
      group: 'commands.groups.other',
      badge: Smile,
      subtext: t('commands.emoji.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertContent(':').run()
      },
    },
    {
      title: t('commands.mention.title'),
      group: 'commands.groups.other',
      badge: AtSign,
      subtext: t('commands.mention.subtext'),
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertContent('@').run()
      },
    },
  ]

  return items.filter(item => {
    if (item.title === t('commands.table.title') && editor && isSelectionInsideTable(editor)) {
      return false
    }
    if (query.toLowerCase().trim() === '') return true
    return item.title.toLowerCase().includes(query.toLowerCase()) || 
           item.subtext?.toLowerCase().includes(query.toLowerCase())
  }).slice(0, 20)
}

const renderSuggestion = () => {
  let component: any
  let popup: any

  return {
    onStart: (props: any) => {
      component = new VueRenderer(CommandsList, {
        props,
        editor: props.editor,
      })

      if (!props.clientRect) {
        return
      }

      popup = tippy('body', {
        getReferenceClientRect: props.clientRect,
        appendTo: () => document.body,
        content: component.element,
        showOnCreate: true,
        interactive: true,
        trigger: 'manual',
        placement: 'bottom-start',
      })
    },

    onUpdate(props: any) {
      component.updateProps(props)

      if (!props.clientRect) {
        return
      }

      popup[0].setProps({
        getReferenceClientRect: props.clientRect,
      })
    },

    onKeyDown(props: any) {
      if (props.event.key === 'Escape') {
        popup[0].hide()
        component.destroy()
        return true
      }

      return component.ref?.onKeyDown(props)
    },

    onExit() {
      if (popup && popup[0]) {
        popup[0].destroy()
      }
      if (component) {
        component.destroy()
      }
    },
  }
}

export const SlashCommand = Extension.create({
  name: 'slashCommand',

  addOptions() {
    return {
      suggestion: {
        char: '/',
        decorationClass: 'tiptap-slash-decoration',
        command: ({ editor, range, props }) => {
          props.command({ editor, range })
        },
        allow: ({ state, range }) => {
          try {
            const $from = state.doc.resolve(range.from)
            const forbiddenNodes = ['codeBlock', 'table', 'tableCell', 'tableHeader', 'table_cell', 'table_header', 'blockquote', 'callout', 'mathBlock']

            for (let depth = $from.depth; depth > 0; depth--) {
              if (forbiddenNodes.includes($from.node(depth).type.name)) {
                return false
              }
            }

            return true
          } catch (e) {
            console.warn('SlashCommand allow check failed:', e)
            return false
          }
        },
      },
    }
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        items: getSuggestionItems,
        render: renderSuggestion,
      }),
    ]
  },
})
