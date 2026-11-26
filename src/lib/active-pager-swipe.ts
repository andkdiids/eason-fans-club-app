export type ActiveTabKey = 'chat' | 'friends' | 'today' | 'new-life'

export const ACTIVE_TAB_KEYS: readonly ActiveTabKey[] = ['chat', 'friends', 'today', 'new-life']

export function activeTabIndex(key: ActiveTabKey): number {
  'worklet'
  return key === 'chat' ? 0 : key === 'friends' ? 1 : key === 'today' ? 2 : 3
}

export function activeTabKeyAt(index: number): ActiveTabKey {
  'worklet'
  return index <= 0 ? 'chat' : index === 1 ? 'friends' : index === 2 ? 'today' : 'new-life'
}
