import { Extension } from '@tiptap/core'
import { getSelectedNodesOfType, updateNodesAttr } from '@/lib/tiptap-utils'

/**
 * Determines the target color for toggle operations
 */
function getToggleColor(targets, inputColor) {
  if (targets.length === 0) return null

  for (const target of targets) {
    const currentColor = target.node.attrs?.backgroundColor ?? null
    if (currentColor !== inputColor) {
      return inputColor
    }
  }

  return null
}

export const NodeBackground = Extension.create({
  name: "nodeBackground",

  addOptions() {
    return {
      types: [
        "paragraph",
        "heading",
        "blockquote",
        "taskList",
        "bulletList",
        "orderedList",
        "tableCell",
        "tableHeader",
      ],
      useStyle: true,
    }
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          backgroundColor: {
            default: null,

            parseHTML: (element) => {
              const styleColor = element.style?.backgroundColor
              if (styleColor) return styleColor

              const dataColor = element.getAttribute("data-background-color")
              return dataColor || null
            },

            renderHTML: (attributes) => {
              const color = attributes.backgroundColor
              if (!color) return {}

              if (this.options.useStyle) {
                return {
                  style: `background-color: ${color}`,
                }
              } else {
                return {
                  "data-background-color": color,
                }
              }
            },
          },
        },
      },
    ]
  },

  addCommands() {
    const executeBackgroundCommand = (getTargetColor) => {
      return (inputColor) => ({ state, tr, dispatch }) => {
        const targets = getSelectedNodesOfType(
          state.selection,
          this.options.types
        )

        if (targets.length === 0) return false

        const targetColor = getTargetColor(targets, inputColor)

        return updateNodesAttr(tr, targets, "backgroundColor", targetColor, dispatch)
      }
    }

    return {
      setNodeBackgroundColor: executeBackgroundCommand(
        (_, inputColor) => inputColor || null
      ) as any,

      unsetNodeBackgroundColor: executeBackgroundCommand(() => null) as any,

      toggleNodeBackgroundColor: executeBackgroundCommand(
        (targets, inputColor) => getToggleColor(targets, inputColor || "")
      ) as any,
    } as any
  },
})

export default NodeBackground
