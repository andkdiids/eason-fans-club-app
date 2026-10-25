export type CellPatch = readonly [index: number, before: number, after: number]
export type HistoryEntry = Readonly<{ label: string; patches: readonly CellPatch[] }>
export const MAX_HISTORY_ENTRIES = 50

export function createCellPatches(before: readonly number[], after: readonly number[]): CellPatch[] {
  if (before.length !== after.length) throw new Error('图纸尺寸不匹配')
  const patches: CellPatch[] = []
  for (let index = 0; index < before.length; index += 1) {
    if (before[index] !== after[index]) patches.push([index, before[index], after[index]])
  }
  return patches
}

export function applyCellPatches(cells: readonly number[], patches: readonly CellPatch[], direction: 'undo' | 'redo'): number[] {
  const next = [...cells]
  for (const [index, before, after] of patches) next[index] = direction === 'undo' ? before : after
  return next
}

export function pushHistory(stack: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [...stack, entry].slice(-MAX_HISTORY_ENTRIES)
}
