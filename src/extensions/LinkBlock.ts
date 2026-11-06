import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import Component from '../components/editor/nodes/LinkBlock.vue'

export const LinkBlock = Node.create({
  name: 'linkBlock',

  group: 'block',

  atom: true,

  addAttributes() {
    return {
      data: {
        default: null,
        parseHTML: element => {
          const data = element.getAttribute('data-link-block')
          return data ? JSON.parse(data) : null
        },
        renderHTML: attributes => {
          if (!attributes.data) {
            return {}
          }
          return {
            'data-link-block': JSON.stringify(attributes.data),
          }
        },
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-link-block]',
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)]
  },

  addNodeView() {
    return VueNodeViewRenderer(Component)
  },
})
