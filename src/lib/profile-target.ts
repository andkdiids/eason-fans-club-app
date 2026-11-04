export type ProfileTargetRecord = Readonly<{ id: string; uid: number }>

/** Include the viewer in the key because visibility can change after switching accounts. */
export function profileTargetKey(uid: number, activeUserId: string | null | undefined, isSelf: boolean): string {
  return JSON.stringify([uid, activeUserId ?? null, isSelf])
}

export function profileMatchesTarget(
  profile: ProfileTargetRecord | null,
  targetUid: number,
  isSelf: boolean,
  activeUserId: string | null | undefined,
): boolean {
  return Boolean(profile && profile.uid === targetUid && (!isSelf || (activeUserId && profile.id === activeUserId)))
}

/** Search may return several users; never render a different user's profile. */
export function findPublicProfileByUid(records: Record<string, unknown>[], targetUid: number): Record<string, unknown> | null {
  return records.find((record) => Number(record.uid) === targetUid) ?? null
}
