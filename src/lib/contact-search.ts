export type ContactSearchEntry = {
  uid: number
  nickname: string
  displayName?: string | null
  profile?: { displayName?: string | null } | null
}

export type ContactSortMode = 'server' | 'az'

const nameCollator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })

function normalize(value: string) {
  return value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN')
}

export function matchesContactSearch(friend: ContactSearchEntry, query: string) {
  const keyword = normalize(query)
  if (!keyword) return true

  if (/^\d+$/.test(keyword) && Number(keyword) === friend.uid) return true

  return [friend.nickname, friend.displayName, friend.profile?.displayName]
    .some((value) => Boolean(value && normalize(value).includes(keyword)))
}

export function filterContactFriends<T extends ContactSearchEntry>(friends: T[], query: string) {
  return friends.filter((friend) => matchesContactSearch(friend, query))
}

export function sortContactFriends<T extends ContactSearchEntry>(friends: T[], mode: ContactSortMode) {
  if (mode === 'server') return friends
  return [...friends].sort((left, right) => nameCollator.compare(
    left.displayName || left.nickname,
    right.displayName || right.nickname,
  ))
}
