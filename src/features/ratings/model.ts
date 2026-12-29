export type RatingTarget = 'song' | 'album'
export type RatingView = 'public' | 'personal'
export type RatingLanguage = 'ALL' | 'CANTONESE' | 'MANDARIN' | 'FOREIGN'
export type RatingSort = 'hot' | 'latest'
export const ratingLanguages: readonly { value: RatingLanguage; label: string }[] = [
  { value: 'ALL', label: '全部' }, { value: 'CANTONESE', label: '粤语' },
  { value: 'MANDARIN', label: '国语' }, { value: 'FOREIGN', label: '外语' },
]
export const ratingNoun = (target: RatingTarget) => target === 'song' ? '单曲' : '专辑'
export const rankingLimit = (target: RatingTarget) => target === 'song' ? 27 : 10
export const rankingType = (target: RatingTarget) => target === 'song' ? 'SONG' : 'ALBUM'
export function ratingTarget(value: unknown): RatingTarget {
  const first = Array.isArray(value) ? value[0] : value
  return first === 'album' || first === 'albums' || first === 'ALBUM' ? 'album' : 'song'
}
export function ratingView(value: unknown): RatingView {
  return (Array.isArray(value) ? value[0] : value) === 'personal' ? 'personal' : 'public'
}
export function routeParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || ''
}
export const ratingPath = (target: RatingTarget, id: string) => '/ratings/' + (target === 'song' ? 'songs' : 'albums') + '/' + encodeURIComponent(id)
export function scoreLabel(score: number, count?: number) { return count === 0 ? '暂无评分' : score.toFixed(1) }
export function ratingChoice(value: unknown): value is number { return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10 }
export function moveRankItem<T extends { id: string }>(items: readonly T[], id: string, direction: -1 | 1): T[] | null {
  const index = items.findIndex((item) => item.id === id)
  const next = index + direction
  if (index < 0 || next < 0 || next >= items.length) return null
  const reordered = [...items]
  ;[reordered[index], reordered[next]] = [reordered[next], reordered[index]]
  return reordered
}
/** Ignore completions from a previous view, request, or account generation. */
export class RatingRequestFence {
  private sequence = 0
  constructor(private readonly generation: () => number) {}
  begin() {
    const sequence = ++this.sequence
    const generation = this.generation()
    return () => sequence === this.sequence && generation === this.generation()
  }
  invalidate() { ++this.sequence }
}
