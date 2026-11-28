export type ActiveTabKey = 'reviews' | 'chat' | 'friends' | 'today' | 'new-life'

export const ACTIVE_TAB_KEYS: readonly ActiveTabKey[] = ['chat', 'friends', 'today', 'new-life']

export function activeTabIndex(key: ActiveTabKey, hasReviews = false): number {
  'worklet'
  if (key === 'reviews') return hasReviews ? 0 : 2
  return Number(hasReviews) + (key === 'chat' ? 0 : key === 'friends' ? 1 : key === 'today' ? 2 : 3)
}

export function activeTabKeyAt(index: number, hasReviews = false): ActiveTabKey {
  'worklet'
  if (hasReviews && index <= 0) return 'reviews'
  if (hasReviews) index--
  return index <= 0 ? 'chat' : index === 1 ? 'friends' : index === 2 ? 'today' : 'new-life'
}
