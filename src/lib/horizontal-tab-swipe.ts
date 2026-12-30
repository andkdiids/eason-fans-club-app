/** Commit only deliberate, single-pointer horizontal drags. Short, vertical and
 * diagonal gestures remain with the child scroll view; endpoints do not wrap. */
export function horizontalTabDestination(
  index: number, count: number, translationX: number, translationY: number,
): number {
  if (!Number.isFinite(translationX) || !Number.isFinite(translationY) ||
    count < 2 || index < 0 || index >= count ||
    Math.abs(translationX) < 48 || Math.abs(translationX) <= Math.abs(translationY) * 1.6) return index
  return Math.max(0, Math.min(count - 1, index + (translationX < 0 ? 1 : -1)))
}
