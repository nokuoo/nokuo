import { Plugin, PluginKey } from '@tiptap/pm/state'
import {
  TABLE_CONTENT_GUARD_BYPASS_META,
  transactionAddsForbiddenTableContent,
} from '../lib/table-cell-guards'

export const TableContentGuardPluginKey = new PluginKey('tableContentGuardV3')

export const TableContentGuardPlugin = () => {
  return new Plugin({
    key: TableContentGuardPluginKey,
    filterTransaction(tr, state) {
      if (tr.getMeta(TABLE_CONTENT_GUARD_BYPASS_META)) {
        return true
      }

      if (transactionAddsForbiddenTableContent(tr, state)) {
        return false
      }

      return true
    },
  })
}
