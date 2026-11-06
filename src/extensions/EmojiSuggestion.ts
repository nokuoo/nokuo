import { VueRenderer } from '@tiptap/vue-3'
import EmojiList from '../components/editor/ui/EmojiList.vue'

export default {
  items: ({ editor, query }) => {
    return editor.storage.emoji.emojis
      .filter(({ shortcodes, tags }) => {
        return (
          shortcodes.find(shortcode => shortcode.startsWith(query.toLowerCase())) ||
          tags.find(tag => tag.startsWith(query.toLowerCase()))
        )
      })
      .slice(0, 5)
  },

  allowSpaces: false,

  render: () => {
    let component: any

    return {
      onStart: (props: any) => {
        component = new VueRenderer(EmojiList, {
          props,
          editor: props.editor,
        })

        if (!props.clientRect) {
          return
        }

        document.body.appendChild(component.element)
      },

      onUpdate(props: any) {
        component.updateProps(props)
      },

      onKeyDown(props: any) {
        if (props.event.key === 'Escape') {
          component.destroy()
          component.element.remove()
          return true
        }

        return component.ref?.onKeyDown(props)
      },

      onExit() {
        component.destroy()
        component.element.remove()
      },
    }
  },
}
