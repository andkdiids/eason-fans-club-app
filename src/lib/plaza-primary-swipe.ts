export type PlazaSwipeMode = 'friends' | 'recommend' | 'latest'

const PLAZA_MODES: readonly PlazaSwipeMode[] = ['friends', 'recommend', 'latest']

export function getPlazaSwipeTarget(mode: PlazaSwipeMode, translationX: number, velocityX: number, threshold = 72) {
  const direction = Math.abs(translationX) >= threshold
    ? Math.sign(translationX)
    : Math.abs(velocityX) >= 480
      ? Math.sign(velocityX)
      : 0
  if (!direction) return null
  const currentIndex = PLAZA_MODES.indexOf(mode)
  const targetIndex = currentIndex + (direction > 0 ? -1 : 1)
  return PLAZA_MODES[targetIndex] ?? null
}
