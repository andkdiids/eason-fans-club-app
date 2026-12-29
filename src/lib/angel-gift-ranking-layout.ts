/** Explicit compact columns shared by the header, own row and ranking rows. */
export function getRankingColumns(screenWidth: number, history: boolean) {
  const narrow = screenWidth <= 360
  const padding = narrow ? 6 : 8
  const gap = narrow ? 4 : 6
  const rank = narrow ? 25 : 30
  const score = history ? (narrow ? 66 : 76) : (narrow ? 56 : 66)
  const progress = narrow ? 72 : 86
  const avatar = narrow ? 28 : 30
  const slot = narrow ? 44 : 48
  return { padding, gap, rank, score, progress, avatar, slot }
}

/** The server catalog already excludes unpopulated past rounds. Never infer from the user's archive. */
export function firstPastRankingPeriod<T extends {status:string;sealed?:boolean}>(periods:readonly T[]):T|undefined {
  return periods.find(p=>p.status==='ENDED'||p.sealed===true)
}
