import Image from '@tiptap/extension-image'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import ImageNodeView from '../components/editor/nodes/ImageNodeView.vue'

export const CustomImage = Image.extend({
  group: 'block',
  draggable: true,
  
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
      },
      height: {
        default: null,
      },
      textAlign: {
        default: 'center',
        renderHTML: attributes => {
          return {
            style: `text-align: ${attributes.textAlign}`,
          }
        },
      },
      rotation: {
        default: 0,
      },
      href: {
        default: null,
      },
      // Override standard attributes to ensure they update
      alt: {
        default: null,
      },
      title: {
        default: null,
      },
    }
  },

  addNodeView() {
    return VueNodeViewRenderer(ImageNodeView)
  },

  renderHTML({ HTMLAttributes }) {
    const { href, textAlign, rotation, ...attributes } = HTMLAttributes
    
    // Handle rotation in style
    if (rotation) {
       attributes.style = `${attributes.style || ''}; transform: rotate(${rotation}deg);`
    }

    const img = ['img', attributes]
    
    const content = href 
      ? ['a', { href, target: '_blank', rel: 'noopener noreferrer' }, img]
      : img

    // Use div for block display
    return ['div', { style: `display: block; text-align: ${textAlign || 'center'};` }, content]
  }
})
