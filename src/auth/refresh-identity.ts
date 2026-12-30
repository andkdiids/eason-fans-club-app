import { ApiError } from '@/src/api/client'
import type { UserSummary } from '@/src/types/user'

/** Only a user returned by the successful refresh transaction or /me is trusted.
 * Old servers omit the user, so only omission triggers the compatibility read. */
export async function resolveRefreshedUser(value: unknown, expectedId: string | undefined, fetchMe: () => Promise<unknown>): Promise<UserSummary> {
  const supplied = value === undefined ? await fetchMe() : value
  const u = supplied as Partial<UserSummary> | null
  if (!u || typeof u.id !== 'string' || !u.id || (expectedId && u.id !== expectedId) || !Number.isSafeInteger(u.uid) || typeof u.nickname !== 'string' || (u.avatarUrl !== null && typeof u.avatarUrl !== 'string')) {
    throw new ApiError(401, 'UNAUTHENTICATED', '登录身份验证失败，请重新登录')
  }
  return { id: u.id, uid: u.uid!, nickname: u.nickname, avatarUrl: u.avatarUrl }
}