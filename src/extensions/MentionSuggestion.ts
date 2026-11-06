import { VueRenderer } from '@tiptap/vue-3'
import MentionList from '../components/editor/ui/MentionList.vue'

export default {
  items: ({ query }) => {
    return [
      { id: '1', label: 'Lea Thompson' },
      { id: '2', label: 'Cyndi Lauper' },
      { id: '3', label: 'Tom Cruise' },
      { id: '4', label: 'Madonna' },
      { id: '5', label: 'Jerry Hall' },
      { id: '6', label: 'Joan Jett' },
      { id: '7', label: 'Marie Curie' },
      { id: '8', label: 'Peter Parker' },
    ]
      .filter(item => item.label.toLowerCase().startsWith(query.toLowerCase()))
      .slice(0, 5)
  },

  render: () => {
    let component: any

    return {
      onStart: (props: any) => {
        component = new VueRenderer(MentionList, {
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
