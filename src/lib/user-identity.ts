export type UserIdentity = {
  id?: string | null
  uid: number
}

export function formatPublicUid(uid: number) {
  if (!Number.isSafeInteger(uid) || uid <= 0) throw new Error('Invalid public UID')
  return String(uid).padStart(5, '0')
}

export function profileRouteForUid(uid?: number | null) {
  if (!Number.isSafeInteger(uid) || !uid || uid <= 0) return null
  return {
    pathname: '/user/[uid]' as const,
    params: { uid: formatPublicUid(uid) },
  }
}

export function userIdentityKey(user: UserIdentity) {
  const internalId = user.id?.trim()
  return internalId ? `id:${internalId}` : `uid:${formatPublicUid(user.uid)}`
}
