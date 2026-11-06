import { Extension } from '@tiptap/core'
import { getSelectedNodesOfType, updateNodesAttr } from '@/lib/tiptap-utils'

function getToggleValue(targets, attributeName, inputValue) {
  if (targets.length === 0) return null
  for (const target of targets) {
    const currentValue = target.node.attrs?.[attributeName] ?? null
    if (currentValue !== inputValue) return inputValue
  }
  return null
}

export const NodeAlignment = Extension.create({
  name: "nodeAlignment",

  addOptions() {
    return {
      types: ["paragraph", "heading", "blockquote", "tableCell", "tableHeader"],
      useStyle: true,
      textAlignValues: ["left", "center", "right", "justify"],
      verticalAlignValues: ["top", "middle", "bottom"],
    }
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          nodeTextAlign: {
            default: null,
            parseHTML: (element) => {
              const styleAlign = element.style?.textAlign
              if (styleAlign && this.options.textAlignValues.includes(styleAlign)) return styleAlign
              const dataAlign = element.getAttribute("data-node-text-align")
              if (dataAlign && this.options.textAlignValues.includes(dataAlign)) return dataAlign
              return null
            },
            renderHTML: (attributes) => {
              const align = attributes.nodeTextAlign
              if (!align || !this.options.textAlignValues.includes(align)) return {}
              return this.options.useStyle ? { style: `text-align: ${align}` } : { "data-node-text-align": align }
            },
          },
          nodeVerticalAlign: {
            default: null,
            parseHTML: (element) => {
              const styleVAlign = element.style?.verticalAlign
              if (styleVAlign && this.options.verticalAlignValues.includes(styleVAlign)) return styleVAlign
              const dataVAlign = element.getAttribute("data-node-vertical-align")
              if (dataVAlign && this.options.verticalAlignValues.includes(dataVAlign)) return dataVAlign
              return null
            },
            renderHTML: (attributes) => {
              const vAlign = attributes.nodeVerticalAlign
              if (!vAlign || !this.options.verticalAlignValues.includes(vAlign)) return {}
              return this.options.useStyle ? { style: `vertical-align: ${vAlign}` } : { "data-node-vertical-align": vAlign }
            },
          },
        },
      },
    ]
  },

  addCommands() {
    const executeAlignmentCommand = (attributeName, getTargetValue) => {
      return (inputValue) => ({ state, tr, dispatch }) => {
        const targets = getSelectedNodesOfType(state.selection, this.options.types)
        if (targets.length === 0) return false
        const targetValue = getTargetValue(targets, inputValue)
        return updateNodesAttr(tr, targets, attributeName, targetValue, dispatch)
      }
    }

    return {
      setNodeTextAlign: executeAlignmentCommand("nodeTextAlign", (_, val) => val || null) as any,
      unsetNodeTextAlign: executeAlignmentCommand("nodeTextAlign", () => null) as any,
      toggleNodeTextAlign: executeAlignmentCommand("nodeTextAlign", (targets, val) => getToggleValue(targets, "nodeTextAlign", val)) as any,
      setNodeVAlign: executeAlignmentCommand("nodeVerticalAlign", (_, val) => val || null) as any,
      unsetNodeVAlign: executeAlignmentCommand("nodeVerticalAlign", () => null) as any,
      toggleNodeVAlign: executeAlignmentCommand("nodeVerticalAlign", (targets, val) => getToggleValue(targets, "nodeVerticalAlign", val)) as any,
      
      setNodeAlignment: (textAlign, verticalAlign) => ({ state, tr }) => {
        const targets = getSelectedNodesOfType(state.selection, this.options.types)
        if (targets.length === 0) return false
        let hasChanges = false
        for (const { node, pos } of targets) {
          const newAttrs = { ...node.attrs }
          if (textAlign && this.options.textAlignValues.includes(textAlign)) {
            newAttrs.nodeTextAlign = textAlign
            hasChanges = true
          }
          if (verticalAlign && this.options.verticalAlignValues.includes(verticalAlign)) {
            newAttrs.nodeVerticalAlign = verticalAlign
            hasChanges = true
          }
          if (hasChanges) tr.setNodeMarkup(pos, undefined, newAttrs)
        }
        return hasChanges
      },

      unsetNodeAlignment: () => ({ state, tr }) => {
        const targets = getSelectedNodesOfType(state.selection, this.options.types)
        if (targets.length === 0) return false
        let hasChanges = false
        for (const { node, pos } of targets) {
          if (node.attrs.nodeTextAlign || node.attrs.nodeVerticalAlign) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, nodeTextAlign: null, nodeVerticalAlign: null })
            hasChanges = true
          }
        }
        return hasChanges
      },
    } as any
  },
})

export default NodeAlignment
