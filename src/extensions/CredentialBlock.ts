import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import Component from '../components/editor/nodes/CredentialBlock.vue'

export const CredentialBlock = Node.create({
  name: 'credentialBlock',

  group: 'block',

  atom: true,

  addAttributes() {
    return {
      id: {
        default: null,
      },
      data: {
        default: null,
        parseHTML: element => {
          const data = element.getAttribute('data-credential-block')
          return data ? JSON.parse(data) : null
        },
        renderHTML: attributes => {
          if (!attributes.data) {
            return {}
          }
          return {
            'data-credential-block': JSON.stringify(attributes.data),
          }
        },
      },
      // Salt is needed for encryption context if we use block-level salt
      salt: {
        default: null,
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-credential-block]',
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
