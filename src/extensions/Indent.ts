import { Extension } from '@tiptap/core'
import { TextSelection, AllSelection } from '@tiptap/pm/state'

export interface IndentOptions {
  types: string[]
  minIndent: number
  maxIndent: number
  indentStep: number
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType
      outdent: () => ReturnType
      unsetIndent: () => ReturnType
    }
  }
}

export const Indent = Extension.create<IndentOptions>({
  name: 'indent',

  addOptions() {
    return {
      types: ['paragraph', 'heading', 'blockquote'],
      minIndent: 0,
      maxIndent: 210,
      indentStep: 30,
    }
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: element => {
              const marginLeft = element.style.marginLeft
              return marginLeft ? parseInt(marginLeft, 10) : 0
            },
            renderHTML: attributes => {
              if (attributes.indent === 0) {
                return {}
              }
              return {
                style: `margin-left: ${attributes.indent}px`,
              }
            },
          },
        },
      },
    ]
  },

  addCommands() {
    return {
      indent: () => ({ tr, state, dispatch }) => {
        const { selection } = state
        tr = tr.setSelection(selection)
        tr = updateIndentLevel(tr, this.options, 'indent')

        if (tr.docChanged) {
          dispatch && dispatch(tr)
          return true
        }

        return false
      },
      outdent: () => ({ tr, state, dispatch }) => {
        const { selection } = state
        tr = tr.setSelection(selection)
        tr = updateIndentLevel(tr, this.options, 'outdent')

        if (tr.docChanged) {
          dispatch && dispatch(tr)
          return true
        }

        return false
      },
      unsetIndent: () => ({ tr, state, dispatch }) => {
        const { selection } = state
        tr = tr.setSelection(selection)
        tr = updateIndentLevel(tr, this.options, 'unset')

        if (tr.docChanged) {
          dispatch && dispatch(tr)
          return true
        }

        return false
      },
    }
  },

  addKeyboardShortcuts() {
    return {
      'Tab': () => {
        // If inside a list, let the list extension handle it (sinkListItem)
        if (this.editor.isActive('bulletList') || this.editor.isActive('orderedList') || this.editor.isActive('taskList')) {
          return false // Propagate to next extension (likely list)
        }
        return this.editor.commands.indent()
      },
      'Shift-Tab': () => {
        // If inside a list, let the list extension handle it (liftListItem)
        if (this.editor.isActive('bulletList') || this.editor.isActive('orderedList') || this.editor.isActive('taskList')) {
          return false
        }
        return this.editor.commands.outdent()
      },
    }
  },
})

function updateIndentLevel(tr: any, options: IndentOptions, type: 'indent' | 'outdent' | 'unset'): any {
  const { doc, selection } = tr

  if (!doc || !selection) return tr

  if (!(selection instanceof TextSelection || selection instanceof AllSelection)) {
    return tr
  }

  const { from, to } = selection

  doc.nodesBetween(from, to, (node: any, pos: number) => {
    if (options.types.includes(node.type.name)) {
      const indent = node.attrs.indent || 0
      let newIndent = indent

      if (type === 'indent') {
        newIndent = Math.min(indent + options.indentStep, options.maxIndent)
      } else if (type === 'outdent') {
        newIndent = Math.max(indent - options.indentStep, options.minIndent)
      } else {
        newIndent = 0
      }

      if (newIndent !== indent) {
        tr = tr.setNodeMarkup(pos, node.type, { ...node.attrs, indent: newIndent })
      }
    }
  })

  return tr
}
