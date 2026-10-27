import { formatPublicUid } from '@/src/lib/user-identity'

export type PrescriptionArtworkIdentity = Readonly<{
  uid?: number | null
  nickname?: string | null
  avatarUrl?: string | null
}>

export function prescriptionArtworkUid(uid?: number | null) {
  return typeof uid === 'number' && Number.isSafeInteger(uid) && uid > 0 ? `UID ${formatPublicUid(uid)}` : 'UID —'
}
