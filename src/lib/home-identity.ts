import { formatPublicUid } from '@/src/lib/user-identity'

type HomeUserIdentity = Readonly<{
  uid: number
  nickname: string
  avatarUrl: string | null
}>

export type HomeIdentityPresentation = Readonly<{
  nickname: string
  uidLabel: string
  avatarUrl: string | null
}>

export function resolveHomeIdentity(user: HomeUserIdentity | null | undefined): HomeIdentityPresentation {
  const nickname = user?.nickname.trim() || '院友'
  const uid = user?.uid
  const hasValidUid = typeof uid === 'number' && Number.isSafeInteger(uid) && uid > 0

  return {
    nickname,
    uidLabel: hasValidUid ? `UID ${formatPublicUid(uid)}` : 'UID —',
    avatarUrl: user?.avatarUrl?.trim() || null,
  }
}
