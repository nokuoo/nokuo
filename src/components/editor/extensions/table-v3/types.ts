
export interface TableHoverState {
  tablePos: number | null
  rowIndex: number | null
  colIndex: number | null
  cellPos: number | null // The pos of the cell in the document
  
  // DOM Rects for positioning overlays
  tableRect: DOMRect | null
  cellRect: DOMRect | null
  rowRect: DOMRect | null
  colRect: DOMRect | null
  
  // The actual table DOM element (for robust positioning)
  tableElement: HTMLTableElement | null
}
