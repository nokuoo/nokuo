import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import MathBlockComponent from '../components/editor/nodes/MathBlock.vue'

export const MathBlock = Node.create({
  name: 'mathBlock',

  group: 'block',

  atom: true,

  addAttributes() {
    return {
      latex: {
        default: 'E = mc^2',
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'math-block',
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['math-block', mergeAttributes(HTMLAttributes)]
  },

  addNodeView() {
    return VueNodeViewRenderer(MathBlockComponent)
  },
})
