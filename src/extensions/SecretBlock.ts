import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import SecretBlockComponent from '../components/editor/nodes/SecretBlock.vue'

export const SecretBlock = Node.create({
  name: 'secretBlock',

  group: 'inline',

  inline: true,

  atom: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: element => element.getAttribute('id'),
        renderHTML: attributes => {
          if (!attributes.id) {
            return {}
          }
          return {
            id: attributes.id,
          }
        },
      },
      ciphertext: {
        default: null,
      },
      nonce: {
        default: null,
      },
      salt: {
        default: null,
      },
      docId: {
        default: null,
        parseHTML: element => element.getAttribute('doc-id'),
        renderHTML: attributes => {
          if (!attributes.docId) {
            return {}
          }
          return {
            'doc-id': attributes.docId,
          }
        },
      },
      width: {
        default: null,
        parseHTML: element => element.style.width,
        renderHTML: attributes => {
          if (!attributes.width) return {}
          return {
            style: `width: ${attributes.width}`,
          }
        },
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'secret-block',
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['secret-block', mergeAttributes(HTMLAttributes)]
  },

  addNodeView() {
    return VueNodeViewRenderer(SecretBlockComponent)
  },
})
