import { Node } from '@tiptap/core'

export const DocumentWithVault = Node.create({
  name: 'doc',
  topNode: true,
  content: 'block+',

  addAttributes() {
    return {
      vault: {
        default: null,
        parseHTML: element => {
           const vault = element.getAttribute('data-vault')
           return vault ? JSON.parse(vault) : null
        },
        renderHTML: attributes => {
          if (!attributes.vault) {
            return {}
          }
          return {
            'data-vault': JSON.stringify(attributes.vault),
          }
        },
      },
    }
  },
})
