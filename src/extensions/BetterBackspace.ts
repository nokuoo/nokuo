import { Extension } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'

export const BetterBackspace = Extension.create({
  name: 'betterBackspace',

  // 优先级设置高一点，确保先于其他扩展（如 GapCursor）处理
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Backspace: () => {
        const { state, dispatch } = this.editor.view
        const { selection } = state
        const { empty, $anchor } = selection

        // 1. 如果已经选中了 Node，交由默认行为处理（通常是删除该 Node）
        if (selection instanceof NodeSelection) {
           return false
        }

        // 2. 只处理光标状态（TextSelection 且 empty）
        if (!empty) return false

        // 3. 必须在当前 Block 的开头
        if ($anchor.parentOffset !== 0) return false

        // 4. 获取当前位置之前的节点
        // $anchor.before() 是当前 Block 的起始位置
        const beforePos = $anchor.before()
        
        // 如果已经是文档开头，无法再回退
        if (beforePos === 0) return false

        // 解析前一个位置
        const $before = state.doc.resolve(beforePos)
        
        // 获取紧邻的前一个节点
        const prevNode = $before.nodeBefore

        if (!prevNode) return false

        // 定义需要拦截并选中的节点类型
        // 当光标在这些节点之后按 Backspace 时，我们希望选中它们，而不是光标进入它们内部
        const targetTypes = [
          'codeBlock', 
          'table', 
          'callout', 
          'blockquote', 
          'horizontalRule', 
          'image', 
          'customImage',
          'taskItem',
          'secretBlock',
          'credentialBlock',
          'serviceBlock',
          'linkBlock',
          'paper'
        ]

        if (targetTypes.includes(prevNode.type.name)) {
          if (dispatch) {
            const tr = state.tr
            
            // 计算前一个节点的起始位置
            // prevNode.nodeSize 包含节点自身标签的大小
            const prevNodePos = beforePos - prevNode.nodeSize
            
            // 检查当前 Block 是否是空的 Paragraph
            // 如果是空的 Paragraph，我们将其删除，然后选中前一个 Block
            const parent = $anchor.parent
            if (parent.type.name === 'paragraph' && parent.content.size === 0) {
                 // 删除当前空行
                 tr.delete(beforePos, $anchor.after())
            }
            
            // 构造 NodeSelection 选中前一个节点
            // 注意：如果删除了空行，prevNodePos 仍然指向正确的位置（因为是在删除区域之前）
            const selection = NodeSelection.create(tr.doc, prevNodePos)
            tr.setSelection(selection)
            tr.scrollIntoView()
            dispatch(tr)
          }
          // 返回 true 表示我们处理了这个事件，阻止默认行为（光标进入 Block）
          return true
        }

        return false
      },
      
      // 也可以处理 Delete 键（向前删除），如果需要的话
      // Delete: () => { ... }
    }
  },
})
