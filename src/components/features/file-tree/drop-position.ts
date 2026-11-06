export type DropPosition = 'before' | 'after' | 'inside'

/**
 * 根据鼠标在节点行内的纵向偏移计算放置位置。
 *
 * - 上 25%  → before
 * - 下 25%  → after
 * - 中间 50%：文件夹返回 inside，文件返回 after
 *
 * @param offsetY  鼠标相对于行顶部的像素偏移
 * @param height   行的像素高度
 * @param isFolder 目标节点是否为文件夹
 */
export function calculateDropPosition(
  offsetY: number,
  height: number,
  isFolder: boolean,
): DropPosition {
  if (height <= 0) return 'after'

  const ratio = offsetY / height

  if (ratio <= 0.25) return 'before'
  if (ratio >= 0.75) return 'after'

  return isFolder ? 'inside' : 'after'
}
