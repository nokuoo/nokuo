import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import ServiceBlockComponent from '../components/editor/nodes/ServiceBlock.vue'

export const ServiceBlock = Node.create({
  name: 'serviceBlock',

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
          const data = element.getAttribute('data-service-block');
          return data ? JSON.parse(data) : null;
        },
        renderHTML: attributes => {
          if (!attributes.data) return {};
          return {
            'data-service-block': JSON.stringify(attributes.data),
          };
        },
      },
      salt: {
        default: null,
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
        tag: 'div[data-type="service-block"]',
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'service-block' })]
  },

  addNodeView() {
    return VueNodeViewRenderer(ServiceBlockComponent)
  },
})
