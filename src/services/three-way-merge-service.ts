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
    const overlapEnd = Math.max(local.baseEnd, remote.baseEnd)
    const overlappingLocal: MergeHunk[] = []
    const overlappingRemote: MergeHunk[] = []

    while (localIndex < localHunks.length && localHunks[localIndex].baseStart < overlapEnd) {
      overlappingLocal.push(localHunks[localIndex])
      localIndex += 1
    }
    while (remoteIndex < remoteHunks.length && remoteHunks[remoteIndex].baseStart < overlapEnd) {
      overlappingRemote.push(remoteHunks[remoteIndex])
      remoteIndex += 1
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
