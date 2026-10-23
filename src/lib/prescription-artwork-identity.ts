export type PrescriptionArtworkIdentity = Readonly<{
  uid?: number | null
  avatarUrl?: string | null
}>

export function prescriptionArtworkUid(uid?: number | null) {
  return typeof uid === 'number' && Number.isSafeInteger(uid) && uid > 0 ? `UID ${uid}` : 'UID'
}
