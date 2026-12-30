import { apiClient } from '@/src/api/client'

export type Person = { uid: number; nickname: string; avatarUrl: string | null }
export type AttackCode = 'TARGET_FRIEND' | 'DOUBLE_AMOUNT' | 'EXTRA_SUSPECT'
export type ShunItemCode = AttackCode | 'EXTRA_ATTEMPT' | 'FRIEND_GIFT' | 'REVENGE' | 'RETRY_CAPTURE'
export type ShunItem = { code: ShunItemCode; name: string; description: string; icon: string; rarity: string; enabled: boolean; available: number; pending: number }
export type ShunBox = { enabled: false } | {
  enabled: true
  total: number
  items: ShunItem[]
  attackCombos?: { codes: AttackCode[]; effects: string[] }[]
  guide: { dailyMain: boolean; weekly: Record<string, boolean>; community: boolean; dailyMax: number; extraAttempts: number; giftEnabled: boolean }
}
export type ShunFriend = Person & { id: string; displayName: string; remark: string | null }
export type ShunHistoryRow = { id: string; name: string; sourceLabel: string; amount: number; pendingDelta: number; createdAt: string; grantReason: string | null; gift: { counterpart: Person | null; rewardName: string | null } | null; settlement?: { roundId: string; amount: number; combination: string[] } | null }
export type ShunItemAction = 'extra-attempt' | 'gift' | 'pending-item' | `capture/${string}/${'retry-item' | 'revenge-item'}`
export type ShunAttemptIntent = { requestId: string; items?: AttackCode[]; friendId?: string }

export type Round = {
  id: string
  amount: number
  usedItems?: { code: AttackCode; name: string }[]
  itemOutcomes?: { code: 'RETRY_CAPTURE' | 'REVENGE'; amount: number }[]
  recovered: number
  result: 'SUCCESS' | 'FAILED' | null
  createdAt: string
  goldenUntil: string
  person: Person | null
  canCapture: boolean
  /** Platform bonus granted on a successful capture (0 when the roll lost). */
  bonusAwarded: number
  /** Recipient side only: this take carries an anonymous letter. */
  hasLetter?: boolean
  /** Capturer side only: the viewer already left a counter note. */
  hasCaptureLetter?: boolean
}

/**
 * Daily open window, computed by the Web service (V6).
 *
 * The App never derives "is it open" from the device clock: `serverNow` and
 * `open`/`nextOpenAt` all come from the server, so changing the phone time
 * cannot reopen the game. Absent on pre-V6 servers, which must be treated as
 * "always open" rather than "closed".
 */
export type ShunOpenHours = {
  openHoursEnabled: boolean
  /** `HH:MM` Beijing time. */
  openTime: string
  /** `HH:MM` Beijing time, exclusive. */
  closeTime: string
  /** `'09:00–23:00'` */
  label: string
  open: boolean
  /** ISO instant of the next opening; null while open. */
  nextOpenAt: string | null
}

export type Status = {
  enabled: boolean
  optedOut: boolean
  balance: number
  heldBalance?: number
  remaining: number
  received: number
  attempts: number
  victimCap: number
  goldenMinutes: number
  openHours?: ShunOpenHours
  serverNow: string
}

export type Records = { records: Round[]; focused: Round | null; nextCursor: string | null; windowAt: string }
export type Capture = { mode: number; candidates: Person[]; serverNow: string; goldenUntil: string }
export type Side = 'in' | 'out'

export type ShunRange = 'all' | 'today' | 'yesterday' | 'week' | 'date'

/** Recipient view of one anonymous take letter. Never exposes the sender. */
export type AnonymousLetter = {
  id: string
  roundId: string
  content: string
  createdAt: string
  isRead: boolean
  captured: boolean
  capturable: boolean
  result: { outcome: 'SUCCESS' | 'FAILED'; recovered: number; amount: number; person: Person | null } | null
  goldenUntil: string
  amount: number
}

/** Caught-actor view of the capturer's counter note. Signed by design. */
export type CaptureLetter = {
  id: string
  roundId: string
  content: string
  createdAt: string
  isRead: boolean
  person: Person | null
  recovered: number
  bonus: number
}

const base = '/api/shun-master'
const authenticated = { authenticated: true } as const

/** Mirrors the server contract: 60 user-perceived characters for both letters. */
export const SHUN_LETTER_MAX_LENGTH = 60

export const shunMasterApi = {
  status: () => apiClient.get<Status>(base + '/status?view=web-v5', authenticated),
  records: ({ side, range, dateKey, cursor, windowAt, record }: {
    side: 'in' | 'out'
    range: ShunRange
    dateKey?: string
    cursor?: string
    windowAt?: string
    record?: string
  }) => {
    const query = new URLSearchParams({ side, range })
    if (range === 'date' && dateKey) query.set('dateKey', dateKey)
    if (cursor && windowAt) {
      query.set('cursor', cursor)
      query.set('windowAt', windowAt)
    }
    if (record) query.set('record', record)
    return apiClient.get<Records>(base + '/records?' + query.toString(), authenticated)
  },
  attempt: (requestId: string, selection?: Pick<ShunAttemptIntent, 'friendId' | 'items'>) =>
    apiClient.post<Round>(base + '/attempt', { requestId, ...selection }, authenticated),
  box: () => apiClient.get<ShunBox>(base + '/items', authenticated),
  targetFriends: (q: string, cursor?: string) => {
    const query = new URLSearchParams({ q, limit: '20', ...(cursor ? { cursor } : {}) })
    return apiClient.get<{ friends: ShunFriend[]; nextCursor: string | null }>(base + '/target-friends?' + query, authenticated)
  },
  itemHistory: (cursor?: string) => {
    const query = new URLSearchParams({ limit: '20', ...(cursor ? { cursor } : {}) })
    return apiClient.get<{ records: ShunHistoryRow[]; nextCursor: string | null }>(base + '/item-history?' + query, authenticated)
  },
  useItem: (action: ShunItemAction, requestId: string, cancelCode?: 'DOUBLE_AMOUNT' | 'EXTRA_SUSPECT') =>
    apiClient.post<{ amount?: number; recovered?: number; receiver?: Person; rewardName?: string }>(
      base + '/' + action, cancelCode ? { requestId, code: cancelCode, cancel: true } : { requestId }, authenticated,
    ),
  startCapture: (id: string) =>
    apiClient.post<Capture | { record: Round }>(base + '/capture/' + encodeURIComponent(id) + '/start', {}, authenticated),
  guess: (id: string, uid: number, mode: number) =>
    apiClient.post<{ record: Round }>(base + '/capture/' + encodeURIComponent(id) + '/guess', { uid, mode }, authenticated),
  /** Delivers the ordinary "your fee was taken" notice. Idempotent server-side. */
  notify: (id: string) =>
    apiClient.post<{ status: string }>(base + '/round/' + encodeURIComponent(id) + '/notify', {}, authenticated),
  /** Stores the anonymous letter and delivers the letter notice in one transaction. */
  sendLetter: (id: string, message: string) =>
    apiClient.post<{ status: string }>(base + '/round/' + encodeURIComponent(id) + '/letter', { message }, authenticated),
  /** Delivers the ordinary arrest notice after a settled capture. */
  captureNotify: (id: string) =>
    apiClient.post<{ status: string }>(base + '/round/' + encodeURIComponent(id) + '/captured', {}, authenticated),
  /** Stores the capturer's counter note and delivers the signed arrest notice. */
  sendCaptureLetter: (id: string, message: string) =>
    apiClient.post<{ status: string }>(base + '/round/' + encodeURIComponent(id) + '/capture-letter', { message }, authenticated),
  letter: (id: string) =>
    apiClient.get<AnonymousLetter>(base + '/letter/' + encodeURIComponent(id), authenticated),
  captureLetter: (id: string) =>
    apiClient.get<CaptureLetter>(base + '/capture-letter/' + encodeURIComponent(id), authenticated),
  /** Irreversible: the server refuses every later take and hit for this account. */
  optOut: () =>
    apiClient.post<{ optedOut: boolean }>(base + '/opt-out', {}, authenticated),
}
