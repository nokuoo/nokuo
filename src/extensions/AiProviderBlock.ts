import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import AiProviderBlockComponent from '../components/editor/nodes/AiProviderBlock.vue'

export const AiProviderBlock = Node.create({
  name: 'aiProviderBlock',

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
          const data = element.getAttribute('data-ai-provider-block');
          return data ? JSON.parse(data) : null;
        },
        renderHTML: attributes => {
          if (!attributes.data) return {};
          return {
            'data-ai-provider-block': JSON.stringify(attributes.data),
          };
        },
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="ai-provider-block"]',
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'ai-provider-block' })]
  },

  addNodeView() {
    return VueNodeViewRenderer(AiProviderBlockComponent)
  },
})
