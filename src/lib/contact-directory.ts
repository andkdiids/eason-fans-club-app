import { pinyin } from 'pinyin-pro'
import type { ContactSortMode, ContactSearchEntry } from './contact-search'

export const CONTACT_INDEX_LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'] as const
export type ContactIndexLetter = typeof CONTACT_INDEX_LETTERS[number]
export const CONTACT_ROW_HEIGHT = 62
export const CONTACT_SECTION_HEIGHT = 26

type Entry = ContactSearchEntry & { id: string }
const order = new Map(CONTACT_INDEX_LETTERS.map((letter, index) => [letter, index]))
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const han = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u
const numeric = /^\p{N}$/u

export function contactDisplayName(entry: ContactSearchEntry): string {
  return entry.displayName?.trim() || entry.nickname?.trim() || ''
}

function latin(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFC')
}

function romanize(value: string): string {
  try {
    // The same pinyin-pro version and non-tonal normalization as the Web directory.
    return latin(pinyin(value, { toneType: 'none' })).toLowerCase().trim()
  } catch {
    return ''
  }
}

export function getContactInitial(name: string): ContactIndexLetter {
  const char = Array.from(name.trim())[0] || ''
  const p = han.test(char) ? romanize(char).slice(0, 1) : latin(char)
  return /^[a-z]$/i.test(p) ? p.toUpperCase() : '#'
}

export type ContactDirectoryRow<T> =
  | { kind: 'section'; key: string; letter: ContactIndexLetter; height: number; offset: number }
  | { kind: 'friend'; key: string; friend: T; letter?: ContactIndexLetter; height: number; offset: number }

export function buildContactDirectory<T extends Entry>(friends: readonly T[], mode: ContactSortMode) {
  const rows: ContactDirectoryRow<T>[] = []
  const targets = new Map<ContactIndexLetter, number>()
  let offset = 0
  if (mode === 'server') {
    for (const friend of friends) {
      rows.push({ kind: 'friend', key: 'friend:' + friend.id, friend, offset, height: CONTACT_ROW_HEIGHT })
      offset += CONTACT_ROW_HEIGHT
    }
    return { rows, targets }
  }

  // Index only the contact DTO's actual displayed name (including the owner's
  // friend remark, if present). No phone/address/private-profile lookup.
  const indexed = friends.map(friend => {
    const name = contactDisplayName(friend)
    return { friend, name, letter: getContactInitial(name), key: romanize(name) || latin(name).toLowerCase() }
  })
  indexed.sort((left, right) => {
    const diff = (order.get(left.letter) ?? 26) - (order.get(right.letter) ?? 26)
    if (diff) return diff
    if (left.letter === '#') {
      const numberOrder = Number(numeric.test(Array.from(right.name)[0] || '')) - Number(numeric.test(Array.from(left.name)[0] || ''))
      if (numberOrder) return numberOrder
    }
    return collator.compare(left.key, right.key)
      || collator.compare(left.name, right.name)
      || left.friend.uid - right.friend.uid
      || collator.compare(left.friend.id, right.friend.id)
  })
  for (const item of indexed) {
    if (!targets.has(item.letter)) {
      targets.set(item.letter, offset)
      rows.push({ kind: 'section', key: 'section:' + item.letter, letter: item.letter, offset, height: CONTACT_SECTION_HEIGHT })
      offset += CONTACT_SECTION_HEIGHT
    }
    rows.push({ kind: 'friend', key: 'friend:' + item.friend.id, friend: item.friend, letter: item.letter, offset, height: CONTACT_ROW_HEIGHT })
    offset += CONTACT_ROW_HEIGHT
  }
  return { rows, targets }
}

/** No scrolling for out-of-range or unloaded letters. */
export function contactIndexAtPosition(y: number, height: number): ContactIndexLetter | null {
  if (!Number.isFinite(y) || !Number.isFinite(height) || height <= 0 || y < 0 || y > height) return null
  return CONTACT_INDEX_LETTERS[Math.min(CONTACT_INDEX_LETTERS.length - 1, Math.floor(y / height * CONTACT_INDEX_LETTERS.length))] ?? null
}

/** The full directory endpoint avoids false indexes when the first 50 contacts
 * are not representative. Reject contradictory/incomplete snapshots. */
export function isCompleteContactDirectory(result: { friends: readonly { id: string }[]; total: number; page: number; hasMore: boolean }) {
  return Array.isArray(result.friends) && result.page === 1 && result.hasMore === false
    && Number.isSafeInteger(result.total) && result.total >= 0
    && result.friends.length === result.total && new Set(result.friends.map(friend => friend.id)).size === result.total
}
