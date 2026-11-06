
import { TableCell, type TableCellOptions } from '@tiptap/extension-table-cell'
import { EMPTY_CELL_WIDTH } from '../lib/utils'

const readDataAttrOrStyle = (element: HTMLElement, dataAttr: string, styleKey: 'backgroundColor' | 'verticalAlign' | 'textAlign') => {
  return element.getAttribute(dataAttr) || element.style?.[styleKey] || null
}

export const TableCellV3 = TableCell.extend<TableCellOptions>({
  content: 'paragraph+',

  addAttributes() {
    return {
      ...this.parent?.(),
      colwidth: {
        default: [EMPTY_CELL_WIDTH], // Set default width to 120
        parseHTML: (element) => {
          const colwidth = element.getAttribute('colwidth')
          const value = colwidth ? [parseInt(colwidth, 10)] : null
          return value
        },
        renderHTML: (attributes) => {
          if (!attributes.colwidth) {
            return {}
          }
          return {
            colwidth: attributes.colwidth,
            style: `width: ${attributes.colwidth}px`,
          }
        },
      },
      backgroundColor: {
        default: null,
        parseHTML: (element) => readDataAttrOrStyle(element as HTMLElement, 'data-background-color', 'backgroundColor'),
        renderHTML: (attributes) => {
          if (!attributes.backgroundColor) {
            return {}
          }
          return {
            'data-background-color': attributes.backgroundColor,
            style: `background-color: ${attributes.backgroundColor}`,
          }
        },
      },
      verticalAlign: {
        default: null,
        parseHTML: (element) => readDataAttrOrStyle(element as HTMLElement, 'data-vertical-align', 'verticalAlign'),
        renderHTML: (attributes) => {
          if (!attributes.verticalAlign) {
            return {}
          }
          return {
            'data-vertical-align': attributes.verticalAlign,
            style: `vertical-align: ${attributes.verticalAlign}`,
          }
        },
      },
      textAlign: {
        default: null,
        parseHTML: (element) => readDataAttrOrStyle(element as HTMLElement, 'data-text-align', 'textAlign'),
        renderHTML: (attributes) => {
          if (!attributes.textAlign) {
            return {}
          }
          return {
            'data-text-align': attributes.textAlign,
            style: `text-align: ${attributes.textAlign}`,
          }
        },
      },
    }
  },
})
