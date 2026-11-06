import { describe, expect, it, vi } from 'vitest'

import {
  TABLE_SELECTION_MENU_GROUPS,
  getAxisMenuGroups,
  type TableMenuActionItemDescriptor,
  type TableMenuDescriptor,
  type TableMenuSubmenuDescriptor,
} from '../menu/table-menu-descriptors'
import {
  createTableMenuActionRegistry,
  type TableMenuActionContext,
} from '../menu/table-menu-action-registry'

function flattenDescriptors(groups: TableMenuDescriptor[][]) {
  return groups.flatMap((group) => group)
}

function isActionItem(item: TableMenuDescriptor): item is TableMenuActionItemDescriptor {
  return item.kind === 'action'
}

function isSubmenuItem(item: TableMenuDescriptor): item is TableMenuSubmenuDescriptor {
  return item.kind === 'submenu'
}

function createContext(
  overrides: Partial<TableMenuActionContext> = {},
): TableMenuActionContext {
  return {
    editor: {} as any,
    menuType: 'selection',
    tablePos: 12,
    rowIndex: 1,
    colIndex: 2,
    closeMenu: vi.fn(),
    ...overrides,
  }
}

describe('table menu registry', () => {
  it('describes the selection menu through grouped descriptors', () => {
    const submenus = flattenDescriptors(TABLE_SELECTION_MENU_GROUPS).filter(isSubmenuItem)
    const submenuTypes = submenus.map((item) => item.submenuType)

    expect(submenuTypes).toEqual(
      expect.arrayContaining(['color', 'fontColor', 'align', 'headers', 'rowOps', 'colOps', 'tableOps']),
    )

    const actionIds = flattenDescriptors(TABLE_SELECTION_MENU_GROUPS)
      .filter(isActionItem)
      .map((item) => item.actionId)

    expect(actionIds).toEqual(
      expect.arrayContaining(['clear', 'mergeCells', 'splitCell', 'mergeOrSplit', 'goToNextCell', 'goToPreviousCell']),
    )
  })

  it('builds different axis menu descriptors for rows and columns', () => {
    const rowActionIds = flattenDescriptors(getAxisMenuGroups('row'))
      .filter(isActionItem)
      .map((item) => item.actionId)
    const columnActionIds = flattenDescriptors(getAxisMenuGroups('column'))
      .filter(isActionItem)
      .map((item) => item.actionId)

    expect(rowActionIds).toEqual(
      expect.arrayContaining(['moveUp', 'moveDown', 'sortRowAsc', 'sortRowDesc', 'addBefore', 'addAfter', 'duplicate', 'delete']),
    )
    expect(columnActionIds).toEqual(
      expect.arrayContaining(['moveLeft', 'moveRight', 'sortAsc', 'sortDesc', 'addBefore', 'addAfter', 'duplicate', 'delete']),
    )

    expect(rowActionIds).not.toContain('sortAsc')
    expect(columnActionIds).not.toContain('sortRowAsc')
  })

  it('routes clear actions through the unified action registry by menu type', () => {
    const deps = {
      clearTableSelection: vi.fn(() => true),
      clearTableAxisContent: vi.fn(() => true),
    }

    const registry = createTableMenuActionRegistry(deps as any)

    registry.execute('clear', createContext({ menuType: 'selection' }))
    expect(deps.clearTableSelection).toHaveBeenCalledWith(expect.anything(), 12)
    expect(deps.clearTableAxisContent).not.toHaveBeenCalled()

    registry.execute('clear', createContext({ menuType: 'row' }))
    expect(deps.clearTableAxisContent).toHaveBeenCalledWith({
      editor: expect.anything(),
      index: 1,
      orientation: 'row',
      tablePos: 12,
    })
  })

  it('routes sort actions through the unified action registry by menu type', () => {
    const deps = {
      sortTableColumn: vi.fn(() => true),
      sortTableRow: vi.fn(() => true),
    }

    const registry = createTableMenuActionRegistry(deps as any)

    registry.execute('sortAsc', createContext({ menuType: 'column', colIndex: 3 }))
    expect(deps.sortTableColumn).toHaveBeenCalledWith(expect.anything(), 12, 3, 'asc')

    registry.execute('sortRowDesc', createContext({ menuType: 'row', rowIndex: 2 }))
    expect(deps.sortTableRow).toHaveBeenCalledWith(expect.anything(), 12, 2, 'desc')
  })

  it('routes background color actions through the editor format command facade', () => {
    const deps = {
      applyEditorBackgroundColor: vi.fn(() => true),
      setTableCellBackgroundColor: vi.fn(() => true),
    }

    const registry = createTableMenuActionRegistry(deps as any)

    registry.execute('color:#fff7df', createContext({ menuType: 'selection' }))

    expect(deps.applyEditorBackgroundColor).toHaveBeenCalledWith(expect.anything(), '#fff7df')
    expect(deps.setTableCellBackgroundColor).not.toHaveBeenCalled()
  })

  it('routes text color actions through the editor format command facade', () => {
    const deps = {
      applyEditorTextColor: vi.fn(() => true),
      setTableTextColor: vi.fn(() => true),
    }

    const registry = createTableMenuActionRegistry(deps as any)

    registry.execute('fontColor:#d14343', createContext({ menuType: 'selection' }))

    expect(deps.applyEditorTextColor).toHaveBeenCalledWith(expect.anything(), '#d14343')
    expect(deps.setTableTextColor).not.toHaveBeenCalled()
  })

  it('routes alignment actions through the editor format command facade', () => {
    const deps = {
      applyEditorTextAlignment: vi.fn(() => true),
      setTableTextAlignment: vi.fn(() => true),
    }

    const registry = createTableMenuActionRegistry(deps as any)

    registry.execute('align:right', createContext({ menuType: 'selection' }))

    expect(deps.applyEditorTextAlignment).toHaveBeenCalledWith(expect.anything(), 'right')
    expect(deps.setTableTextAlignment).not.toHaveBeenCalled()
  })
})
