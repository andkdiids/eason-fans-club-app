import type { UserSummary } from '@/src/types/user'

export const ACTIVE_REFRESH_TOKEN_KEY = 'ecfc.refresh_token'
const ACCOUNT_INDEX_KEY = 'ecfc.accounts.index'
const ACCOUNT_REFRESH_TOKEN_PREFIX = 'ecfc.accounts.refresh.'
export const MAX_SAVED_ACCOUNTS = 3

export type SavedAccount = Pick<UserSummary, 'id' | 'uid' | 'nickname' | 'avatarUrl'> & {
  lastUsedAt: number
  needsRelogin?: boolean
}

type AccountIndex = { activeId: string | null; accounts: SavedAccount[] }
type SecureStoreAdapter = {
  getItemAsync(key: string): Promise<string | null>
  setItemAsync(key: string, value: string): Promise<void>
  deleteItemAsync(key: string): Promise<void>
}

export class SavedAccountLimitError extends Error {
  constructor() {
    super('最多保存 3 个账号，请先移除一个账号后再添加。')
    this.name = 'SavedAccountLimitError'
  }
}

export class SavedAccountUnavailableError extends Error {
  constructor() {
    super('该账号已从此设备移除，请刷新账号列表后重试。')
    this.name = 'SavedAccountUnavailableError'
  }
}

function tokenKey(userId: string) {
  return `${ACCOUNT_REFRESH_TOKEN_PREFIX}${encodeURIComponent(userId)}`
}

function parseIndex(value: string | null): AccountIndex {
  if (!value) return { activeId: null, accounts: [] }
  try {
    const parsed = JSON.parse(value) as Partial<AccountIndex>
    const accounts = Array.isArray(parsed.accounts) ? parsed.accounts.filter(isSavedAccount).slice(0, MAX_SAVED_ACCOUNTS) : []
    const activeId = typeof parsed.activeId === 'string' && accounts.some((account) => account.id === parsed.activeId) ? parsed.activeId : null
    return { activeId, accounts }
  } catch {
    return { activeId: null, accounts: [] }
  }
}

function isSavedAccount(value: unknown): value is SavedAccount {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && row.id.length > 0
    && typeof row.uid === 'number' && Number.isSafeInteger(row.uid)
    && typeof row.nickname === 'string'
    && (typeof row.avatarUrl === 'string' || row.avatarUrl === null)
    && typeof row.lastUsedAt === 'number'
}

function accountSummary(user: UserSummary, lastUsedAt: number): SavedAccount {
  return { id: user.id, uid: user.uid, nickname: user.nickname, avatarUrl: user.avatarUrl, lastUsedAt, needsRelogin: false }
}

export function createAccountStorage(
  store: SecureStoreAdapter,
  now: () => number = Date.now,
) {
  const readIndex = async () => parseIndex(await store.getItemAsync(ACCOUNT_INDEX_KEY))
  let mutationTail = Promise.resolve()

  const exclusive = <T,>(operation: () => Promise<T>) => {
    const result = mutationTail.then(operation, operation)
    mutationTail = result.then(() => undefined, () => undefined)
    return result
  }

  const writeAtomically = async (changes: { key: string; value: string | null }[]) => {
    const previous = await Promise.all(changes.map(async ({ key }) => ({ key, value: await store.getItemAsync(key) })))
    try {
      for (const change of changes) {
        if (change.value === null) await store.deleteItemAsync(change.key)
        else await store.setItemAsync(change.key, change.value)
      }
    } catch (error) {
      for (const entry of previous.reverse()) {
        try {
          if (entry.value === null) await store.deleteItemAsync(entry.key)
          else await store.setItemAsync(entry.key, entry.value)
        } catch {
          // Best-effort rollback; the original storage error remains authoritative.
        }
      }
      throw error
    }
  }

  return {
    async getAccounts() {
      return (await readIndex()).accounts
    },
    async getActiveAccountId() {
      return (await readIndex()).activeId
    },
    async getAccountRefreshToken(userId: string) {
      return store.getItemAsync(tokenKey(userId))
    },
    async getRefreshToken() {
      const current = await store.getItemAsync(ACTIVE_REFRESH_TOKEN_KEY)
      if (current) return current
      const index = await readIndex()
      if (!index.activeId) return null
      const migrated = await store.getItemAsync(tokenKey(index.activeId))
      if (migrated) await store.setItemAsync(ACTIVE_REFRESH_TOKEN_KEY, migrated)
      return migrated
    },
    async setRefreshToken(value: string, expectedActiveAccountId?: string | null) {
      return exclusive(async () => {
        const index = await readIndex()
        if (expectedActiveAccountId !== undefined && index.activeId !== expectedActiveAccountId) return false
        const changes = [{ key: ACTIVE_REFRESH_TOKEN_KEY, value }]
        if (index.activeId) changes.unshift({ key: tokenKey(index.activeId), value })
        await writeAtomically(changes)
        return true
      })
    },
    async deleteRefreshToken(expectedActiveAccountId?: string | null) {
      return exclusive(async () => {
        const index = await readIndex()
        if (expectedActiveAccountId !== undefined && index.activeId !== expectedActiveAccountId) return false
        if (!index.activeId) return store.deleteItemAsync(ACTIVE_REFRESH_TOKEN_KEY)
        const next = {
          ...index,
          accounts: index.accounts.map((account) => account.id === index.activeId ? { ...account, needsRelogin: true } : account),
        }
        await writeAtomically([
          { key: ACTIVE_REFRESH_TOKEN_KEY, value: null },
          { key: tokenKey(index.activeId), value: null },
          { key: ACCOUNT_INDEX_KEY, value: JSON.stringify(next) },
        ])
        return true
      })
    },
    async saveAndActivate(user: UserSummary, refreshToken: string) {
      return exclusive(async () => {
        const index = await readIndex()
        const exists = index.accounts.some((account) => account.id === user.id)
        if (!exists && index.accounts.length >= MAX_SAVED_ACCOUNTS) throw new SavedAccountLimitError()
        const next: AccountIndex = {
          activeId: user.id,
          accounts: [accountSummary(user, now()), ...index.accounts.filter((account) => account.id !== user.id)],
        }
        await writeAtomically([
          { key: tokenKey(user.id), value: refreshToken },
          { key: ACTIVE_REFRESH_TOKEN_KEY, value: refreshToken },
          { key: ACCOUNT_INDEX_KEY, value: JSON.stringify(next) },
        ])
        return next.accounts
      })
    },
    async activateAccount(user: UserSummary, refreshToken: string) {
      return exclusive(async () => {
        const index = await readIndex()
        const exists = index.accounts.some((account) => account.id === user.id)
        if (!exists) throw new SavedAccountUnavailableError()
        const next: AccountIndex = {
          activeId: user.id,
          accounts: [accountSummary(user, now()), ...index.accounts.filter((account) => account.id !== user.id)],
        }
        await writeAtomically([
          { key: tokenKey(user.id), value: refreshToken },
          { key: ACTIVE_REFRESH_TOKEN_KEY, value: refreshToken },
          { key: ACCOUNT_INDEX_KEY, value: JSON.stringify(next) },
        ])
        return next.accounts
      })
    },
    async markNeedsRelogin(userId: string) {
      return exclusive(async () => {
        const index = await readIndex()
        const accounts = index.accounts.map((account) => account.id === userId ? { ...account, needsRelogin: true } : account)
        const changes = [
          { key: tokenKey(userId), value: null },
          { key: ACCOUNT_INDEX_KEY, value: JSON.stringify({ ...index, accounts }) },
        ]
        if (index.activeId === userId) changes.unshift({ key: ACTIVE_REFRESH_TOKEN_KEY, value: null })
        await writeAtomically(changes)
        return accounts
      })
    },
    async removeAccount(userId: string) {
      return exclusive(async () => {
        const index = await readIndex()
        const accounts = index.accounts.filter((account) => account.id !== userId)
        const activeId = index.activeId === userId ? null : index.activeId
        const changes = [
          { key: tokenKey(userId), value: null },
          { key: ACCOUNT_INDEX_KEY, value: JSON.stringify({ activeId, accounts }) },
        ]
        if (index.activeId === userId) changes.unshift({ key: ACTIVE_REFRESH_TOKEN_KEY, value: null })
        await writeAtomically(changes)
        return accounts
      })
    },
  }
}
