export type PlazaSwipeMode = 'friends' | 'recommend' | 'latest'

export const PLAZA_PRIMARY_MODES: readonly PlazaSwipeMode[] = ['friends', 'recommend', 'latest']

export function plazaPrimaryPageIndex(mode: PlazaSwipeMode): number {
  'worklet'
  return mode === 'friends' ? 0 : mode === 'recommend' ? 1 : 2
}

export function plazaPrimaryModeAtIndex(index: number): PlazaSwipeMode {
  'worklet'
  return index <= 0 ? 'friends' : index >= 2 ? 'latest' : 'recommend'
}
