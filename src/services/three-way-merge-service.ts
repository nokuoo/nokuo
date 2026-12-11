import { diffArrays } from 'diff'

export interface ThreeWayMergeResult {
  merged: string
  conflict: boolean
}

interface MergeHunk {
  baseStart: number
  baseEnd: number
  newLines: string[]
}

const splitLines = (value: string) => value.match(/[^\n]*\n|[^\n]+/g) || []

const sameLines = (a: string[], b: string[]) => {
  if (a.length !== b.length) return false
  return a.every((line, index) => line === b[index])
}

const buildHunks = (base: string[], target: string[]): MergeHunk[] => {
  const parts = diffArrays(base, target)
  const hunks: MergeHunk[] = []
  let baseIndex = 0
  let index = 0

  while (index < parts.length) {
    const part = parts[index]
    if (!part.added && !part.removed) {
      baseIndex += part.value.length
      index += 1
      continue
    }

    const baseStart = baseIndex
    let baseEnd = baseIndex
    const newLines: string[] = []

    while (index < parts.length && (parts[index].added || parts[index].removed)) {
      const change = parts[index]
      if (change.removed) {
        baseEnd += change.value.length
        baseIndex += change.value.length
      } else if (change.added) {
        newLines.push(...change.value)
      }
      index += 1
    }

    hunks.push({ baseStart, baseEnd, newLines })
  }

  return hunks
}

export const threeWayMerge = (baseText: string, localText: string, remoteText: string): ThreeWayMergeResult => {
  if (localText === remoteText) return { merged: localText, conflict: false }
  if (baseText === localText) return { merged: remoteText, conflict: false }
  if (baseText === remoteText) return { merged: localText, conflict: false }

  const base = splitLines(baseText)
  const localHunks = buildHunks(base, splitLines(localText))
  const remoteHunks = buildHunks(base, splitLines(remoteText))
  const merged: string[] = []
  let baseCursor = 0
  let localIndex = 0
  let remoteIndex = 0

  while (localIndex < localHunks.length || remoteIndex < remoteHunks.length) {
    const local = localHunks[localIndex]
    const remote = remoteHunks[remoteIndex]

    if (!remote || (local && local.baseStart < remote.baseStart && local.baseEnd <= remote.baseStart)) {
      merged.push(...base.slice(baseCursor, local.baseStart), ...local.newLines)
      baseCursor = local.baseEnd
      localIndex += 1
      continue
    }

    if (!local || (remote && remote.baseStart < local.baseStart && remote.baseEnd <= local.baseStart)) {
      merged.push(...base.slice(baseCursor, remote.baseStart), ...remote.newLines)
      baseCursor = remote.baseEnd
      remoteIndex += 1
      continue
    }

    const overlapStart = Math.min(local.baseStart, remote.baseStart)
    let overlapEnd = Math.max(local.baseEnd, remote.baseEnd)

    // 两边在同一点纯插入：按 baseStart < overlapEnd 收集不到任何 hunk，
    // 循环会原地不动空转。内容相同合并一份，不同则冲突。
    if (overlapEnd === overlapStart) {
      if (!sameLines(local.newLines, remote.newLines)) {
        return { merged: localText, conflict: true }
      }
      merged.push(...base.slice(baseCursor, overlapStart), ...local.newLines)
      baseCursor = overlapEnd
      localIndex += 1
      remoteIndex += 1
      continue
    }

    const overlappingLocal: MergeHunk[] = []
    const overlappingRemote: MergeHunk[] = []

    // 收集的 hunk 可能伸出当前 overlapEnd，把新起点纳入的对侧 hunk 一并收集，
    // 直到区间稳定；否则 baseCursor 会停在半截，伸出去的那几行又被当未改行输出。
    let expanded = true
    while (expanded) {
      expanded = false
      while (localIndex < localHunks.length && localHunks[localIndex].baseStart < overlapEnd) {
        const hunk = localHunks[localIndex]
        overlappingLocal.push(hunk)
        localIndex += 1
        if (hunk.baseEnd > overlapEnd) {
          overlapEnd = hunk.baseEnd
          expanded = true
        }
      }
      while (remoteIndex < remoteHunks.length && remoteHunks[remoteIndex].baseStart < overlapEnd) {
        const hunk = remoteHunks[remoteIndex]
        overlappingRemote.push(hunk)
        remoteIndex += 1
        if (hunk.baseEnd > overlapEnd) {
          overlapEnd = hunk.baseEnd
          expanded = true
        }
      }
    }

    const localLines = overlappingLocal.flatMap((hunk) => hunk.newLines)
    const remoteLines = overlappingRemote.flatMap((hunk) => hunk.newLines)
    if (!sameLines(localLines, remoteLines)) {
      return { merged: localText, conflict: true }
    }

    merged.push(...base.slice(baseCursor, overlapStart), ...localLines)
    baseCursor = overlapEnd
  }

  merged.push(...base.slice(baseCursor))
  return { merged: merged.join(''), conflict: false }
}
