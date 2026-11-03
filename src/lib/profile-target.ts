export type ProfileTargetRecord = Readonly<{ id: string; uid: number }>

/** Prevents a stale profile response from being rendered for another route or active account. */
export function profileMatchesTarget(
  profile: ProfileTargetRecord | null,
  targetUid: number,
  isSelf: boolean,
  activeUserId: string | null | undefined,
): boolean {
  if (!profile || profile.uid !== targetUid) return false
  return !isSelf || Boolean(activeUserId && profile.id === activeUserId)
}
