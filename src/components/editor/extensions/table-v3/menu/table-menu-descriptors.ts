export type TableMenuType = 'selection' | 'row' | 'column'
export type TableMenuSubmenuType =
  | 'color'
  | 'fontColor'
  | 'align'
  | 'headers'
  | 'rowOps'
  | 'colOps'
  | 'tableOps'

export type TableMenuActionId =
  | 'clear'
  | 'mergeCells'
  | 'splitCell'
  | 'mergeOrSplit'
  | 'toggleHeaderRow'
  | 'toggleHeaderColumn'
  | 'toggleHeaderCell'
  | 'addRowBefore'
  | 'addRowAfter'
  | 'deleteRow'
  | 'addColumnBefore'
  | 'addColumnAfter'
  | 'deleteColumn'
  | 'fixTables'
  | 'deleteTable'
  | 'goToNextCell'
  | 'goToPreviousCell'
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'sortAsc'
  | 'sortDesc'
  | 'sortRowAsc'
  | 'sortRowDesc'
  | 'addBefore'
  | 'addAfter'
  | 'duplicate'
  | 'delete'
  | `color:${string}`
  | `fontColor:${string}`
  | `align:${'left' | 'center' | 'right'}`
  | `valign:${'top' | 'middle' | 'bottom'}`

export type TableMenuIconToken =
  | 'eraser'
  | 'merge'
  | 'split'
  | 'grid2x2'
  | 'palette'
  | 'baseline'
  | 'layout'
  | 'heading'
  | 'rows'
  | 'columns'
  | 'table'
  | 'wrench'
  | 'nextCell'
  | 'previousCell'
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'sortAsc'
  | 'sortDesc'
  | 'duplicate'
  | 'delete'
  | 'addRowBefore'
  | 'addRowAfter'
  | 'addColumnBefore'
  | 'addColumnAfter'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'alignTop'
  | 'alignMiddle'
  | 'alignBottom'

export interface TableMenuActionItemDescriptor {
  kind: 'action'
  actionId: TableMenuActionId
  icon: TableMenuIconToken
  labelKey: string
  tone?: 'danger'
}

export interface TableMenuSubmenuDescriptor {
  kind: 'submenu'
  submenuType: TableMenuSubmenuType
  icon: TableMenuIconToken
  labelKey: string
  palette?: 'background' | 'text'
  children?: TableMenuDescriptor[]
}

export interface TableMenuSeparatorDescriptor {
  kind: 'separator'
}

export type TableMenuDescriptor =
  | TableMenuActionItemDescriptor
  | TableMenuSubmenuDescriptor
  | TableMenuSeparatorDescriptor

const action = (
  actionId: TableMenuActionId,
  labelKey: string,
  icon: TableMenuIconToken,
  tone?: 'danger',
): TableMenuActionItemDescriptor => ({
  kind: 'action',
  actionId,
  icon,
  labelKey,
  tone,
})

const submenu = (
  submenuType: TableMenuSubmenuType,
  labelKey: string,
  icon: TableMenuIconToken,
  options: Pick<TableMenuSubmenuDescriptor, 'palette' | 'children'> = {},
): TableMenuSubmenuDescriptor => ({
  kind: 'submenu',
  submenuType,
  labelKey,
  icon,
  ...options,
})

const separator = (): TableMenuSeparatorDescriptor => ({ kind: 'separator' })

export const ALIGN_SUBMENU_ITEMS: TableMenuDescriptor[] = [
  action('align:left', 'tableMenu.alignLeft', 'alignLeft'),
  action('align:center', 'tableMenu.alignCenter', 'alignCenter'),
  action('align:right', 'tableMenu.alignRight', 'alignRight'),
  separator(),
  action('valign:top', 'tableMenu.alignTop', 'alignTop'),
  action('valign:middle', 'tableMenu.alignMiddle', 'alignMiddle'),
  action('valign:bottom', 'tableMenu.alignBottom', 'alignBottom'),
]

export const HEADER_SUBMENU_ITEMS: TableMenuDescriptor[] = [
  action('toggleHeaderRow', 'tableMenu.toggleHeaderRow', 'rows'),
  action('toggleHeaderColumn', 'tableMenu.toggleHeaderColumn', 'columns'),
  action('toggleHeaderCell', 'tableMenu.toggleHeaderCell', 'heading'),
]

export const ROW_OPS_SUBMENU_ITEMS: TableMenuDescriptor[] = [
  action('addRowBefore', 'tableMenu.addRowAbove', 'addRowBefore'),
  action('addRowAfter', 'tableMenu.addRowBelow', 'addRowAfter'),
  action('deleteRow', 'tableMenu.deleteRow', 'delete', 'danger'),
]

export const COLUMN_OPS_SUBMENU_ITEMS: TableMenuDescriptor[] = [
  action('addColumnBefore', 'tableMenu.addColumnLeft', 'addColumnBefore'),
  action('addColumnAfter', 'tableMenu.addColumnRight', 'addColumnAfter'),
  action('deleteColumn', 'tableMenu.deleteColumn', 'delete', 'danger'),
]

export const TABLE_OPS_SUBMENU_ITEMS: TableMenuDescriptor[] = [
  action('fixTables', 'tableMenu.fixTables', 'wrench'),
  action('deleteTable', 'tableMenu.deleteTable', 'delete', 'danger'),
]

export const TABLE_SELECTION_MENU_GROUPS: TableMenuDescriptor[][] = [
  [action('clear', 'tableMenu.clearContent', 'eraser')],
  [
    action('mergeCells', 'tableMenu.mergeCells', 'merge'),
    action('splitCell', 'tableMenu.splitCell', 'split'),
    action('mergeOrSplit', 'tableMenu.mergeOrSplit', 'grid2x2'),
  ],
  [
    submenu('color', 'tableMenu.background', 'palette', { palette: 'background' }),
    submenu('fontColor', 'tableMenu.textColor', 'baseline', { palette: 'text' }),
    submenu('align', 'tableMenu.alignment', 'layout', { children: ALIGN_SUBMENU_ITEMS }),
  ],
  [
    submenu('headers', 'tableMenu.headers', 'heading', { children: HEADER_SUBMENU_ITEMS }),
    submenu('rowOps', 'tableMenu.rowOperations', 'rows', { children: ROW_OPS_SUBMENU_ITEMS }),
    submenu('colOps', 'tableMenu.columnOperations', 'columns', { children: COLUMN_OPS_SUBMENU_ITEMS }),
  ],
  [
    submenu('tableOps', 'tableMenu.tableOperations', 'table', { children: TABLE_OPS_SUBMENU_ITEMS }),
    action('goToNextCell', 'tableMenu.nextCell', 'nextCell'),
    action('goToPreviousCell', 'tableMenu.previousCell', 'previousCell'),
  ],
]

export function getAxisMenuGroups(menuType: Extract<TableMenuType, 'row' | 'column'>): TableMenuDescriptor[][] {
  const isRow = menuType === 'row'

  return [
    [
      action(isRow ? 'moveUp' : 'moveLeft', isRow ? 'tableMenu.moveRowUp' : 'tableMenu.moveColumnLeft', isRow ? 'moveUp' : 'moveLeft'),
      action(isRow ? 'moveDown' : 'moveRight', isRow ? 'tableMenu.moveRowDown' : 'tableMenu.moveColumnRight', isRow ? 'moveDown' : 'moveRight'),
    ],
    [
      action('mergeCells', 'tableMenu.mergeCells', 'merge'),
      action('splitCell', 'tableMenu.splitCell', 'split'),
      action('mergeOrSplit', 'tableMenu.mergeOrSplit', 'grid2x2'),
    ],
    HEADER_SUBMENU_ITEMS,
    [
      action(isRow ? 'addBefore' : 'addBefore', isRow ? 'tableMenu.insertRowAbove' : 'tableMenu.insertColumnLeft', isRow ? 'addRowBefore' : 'addColumnBefore'),
      action(isRow ? 'addAfter' : 'addAfter', isRow ? 'tableMenu.insertRowBelow' : 'tableMenu.insertColumnRight', isRow ? 'addRowAfter' : 'addColumnAfter'),
    ],
    isRow
      ? [
          action('sortRowAsc', 'tableMenu.sortRowAsc', 'sortAsc'),
          action('sortRowDesc', 'tableMenu.sortRowDesc', 'sortDesc'),
        ]
      : [
          action('sortAsc', 'tableMenu.sortAsc', 'sortAsc'),
          action('sortDesc', 'tableMenu.sortDesc', 'sortDesc'),
        ],
    [
      submenu('color', 'tableMenu.background', 'palette', { palette: 'background' }),
      submenu('fontColor', 'tableMenu.textColor', 'baseline', { palette: 'text' }),
      submenu('align', 'tableMenu.alignment', 'layout', { children: ALIGN_SUBMENU_ITEMS }),
      action('clear', isRow ? 'tableMenu.clearRowContent' : 'tableMenu.clearColumnContent', 'eraser'),
    ],
    [submenu('tableOps', 'tableMenu.tableOperations', 'table', { children: TABLE_OPS_SUBMENU_ITEMS })],
    [
      action('duplicate', isRow ? 'tableMenu.duplicateRow' : 'tableMenu.duplicateColumn', 'duplicate'),
      action('delete', isRow ? 'tableMenu.deleteRow' : 'tableMenu.deleteColumn', 'delete', 'danger'),
    ],
  ]
}
