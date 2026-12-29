import type { ApiRequestOptions } from '@/src/api/client'
import { apiClient } from '@/src/api/client'
import { ratingChoice, rankingLimit, rankingType, type RatingTarget, type RatingLanguage, type RatingSort } from '@/src/features/ratings/model'

type ObjectData = Record<string, unknown>
type Cover = { coverUrl: string | null; fallbackCoverUrl: string | null }
export type RatingWork = Cover & { id: string; title: string; artist: string | null; albumName: string | null; releaseYear: number; languageLabel: string }
export type RatingStats = { ratingCount: number; averageScore: number; reviewCount: number }
export type RatedWork = RatingWork & RatingStats & { target: RatingTarget; albumId: string | null }
export type MyRating = RatingWork & { targetId: string; target: RatingTarget; score: number; createdAt: string; review: { id: string; content: string } | null }
export type RatingPerson = { uid: number; name: string; avatarUrl: string | null; level: number }
export type RatingReview = { id: string; score: number; content: string; likeCount: number; liked: boolean; isOwn: boolean; createdAt: string; user: RatingPerson }
export type RatingDetail = { target: RatingTarget; work: RatingWork; albumId: string | null; albumName: string | null; stats: RatingStats; myRating: { id: string; score: number } | null; myReview: { id: string; content: string } | null; reviews: RatingReview[]; tracks: RatedWork[] }
export type RankingItem = RatingWork & { targetId: string; position: number; note: string | null; publicCommentCount: number }
export type PersonalRanking = { id: string | null; target: RatingTarget; revision: number; limit: number; items: RankingItem[] }
export type RankingOption = RatingWork & { added: boolean }
export type PublicComment = { id: string; content: string; createdAt: string; author: RatingPerson }
export type RatingPage<T> = { items: T[]; page: number; total: number; hasMore: boolean; pageSize: number }
type Client = { request<T>(path: string, options?: ApiRequestOptions): Promise<T> }
const invalid = () => new Error('歌·颂资料格式异常，请稍后重试。')
const record = (v: unknown): ObjectData => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw invalid(); return v as ObjectData }
const s = (v: unknown): string => { if (typeof v !== 'string') throw invalid(); return v }
const id = (v: unknown) => { const text = s(v); if (!text.trim() || text.length > 200) throw invalid(); return text }
const optional = (v: unknown) => v == null ? null : s(v)
const bool = (v: unknown) => { if (typeof v !== 'boolean') throw invalid(); return v }
const int = (v: unknown, min = 0) => { if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) throw invalid(); return v }
const score = (v: unknown) => { if (!ratingChoice(v)) throw invalid(); return v }
const date = (v: unknown) => { const text = s(v); if (!Number.isFinite(Date.parse(text))) throw invalid(); return text }
const targetOf = (v: unknown): RatingTarget => { if (v !== 'song' && v !== 'album') throw invalid(); return v }
const list = <T>(v: unknown, mapper: (x: unknown) => T, max = 500) => { if (!Array.isArray(v) || v.length > max) throw invalid(); return v.map(mapper) }
const work = (v: ObjectData, title = v.title): RatingWork => ({
  id: id(v.id), title: s(title), artist: optional(v.artist), albumName: optional(v.albumName), releaseYear: int(v.releaseYear),
  languageLabel: s(v.languageLabel), coverUrl: optional(v.coverUrl), fallbackCoverUrl: optional(v.fallbackCoverUrl),
})
const stats = (v: ObjectData): RatingStats => {
  const ratingCount = int(v.ratingCount)
  const averageScore = v.averageScore
  if (typeof averageScore !== 'number' || !Number.isFinite(averageScore) || averageScore < 0 || averageScore > 10 || (ratingCount > 0 && averageScore < 1) || (ratingCount === 0 && averageScore !== 0)) throw invalid()
  return { ratingCount, averageScore, reviewCount: int(v.reviewCount) }
}
const ratedWork = (v: unknown): RatedWork => { const r = record(v); return { ...work(r), ...stats(r), target: targetOf(r.target), albumId: optional(r.albumId) } }
const person = (v: unknown): RatingPerson => { const r = record(v); return { uid: int(r.uid, 1), name: s(r.name), avatarUrl: optional(r.avatarUrl), level: int(r.level) } }
const ownReview = (v: unknown) => { const r = record(v); return { id: id(r.id), content: s(r.content) } }
const review = (v: unknown): RatingReview => {
  const r = record(v)
  return { id: id(r.id), score: score(r.score), content: s(r.content), likeCount: int(r.likeCount), liked: bool(r.liked), isOwn: bool(r.isOwn), createdAt: date(r.createdAt), user: person(r.user) }
}
export function decodeRatingDetail(value: unknown, target: RatingTarget, expectedId: string): RatingDetail {
  const r = record(value)
  if (r.target !== target) throw invalid()
  const item = record(target === 'song' ? r.song : r.album)
  const itemWork = work(item, target === 'song' ? item.title : item.name)
  if (itemWork.id !== expectedId) throw invalid()
  const album = target === 'song' ? record(item.album) : null
  const mine = r.myRating == null ? null : record(r.myRating)
  const mineReview = r.myReview == null ? null : ownReview(r.myReview)
  if (mineReview && !mine) throw invalid()
  const tracks = target === 'album' ? list(item.songs, ratedWork) : []
  if (tracks.some((track) => track.target !== 'song' || track.albumId !== expectedId)) throw invalid()
  return {
    target, work: itemWork, albumId: album ? id(album.id) : null, albumName: album ? s(album.name) : null,
    stats: stats(record(r.stats)), myRating: mine ? { id: id(mine.id), score: score(mine.score) } : null,
    myReview: mineReview, reviews: list(r.reviews, review, 50), tracks,
  }
}
function decodePage<T>(value: unknown, mapper: (x: unknown) => T, defaultSize = 30): RatingPage<T> {
  const r = record(value)
  return { items: list(r.items, mapper, 50), page: int(r.page, 1), total: int(r.total), hasMore: bool(r.hasMore), pageSize: r.pageSize == null ? defaultSize : int(r.pageSize, 1) }
}
export function decodePersonalRanking(value: unknown, target: RatingTarget): PersonalRanking {
  const r = record(value)
  if (r.type !== rankingType(target) || r.limit !== rankingLimit(target)) throw invalid()
  const items = list(r.items, (v): RankingItem => {
    const row = record(v)
    return { ...work(row), targetId: id(row.targetId), position: int(row.position, 1), note: optional(row.note), publicCommentCount: int(row.publicCommentCount) }
  }, rankingLimit(target))
  if (new Set(items.map((x) => x.id)).size !== items.length || new Set(items.map((x) => x.targetId)).size !== items.length || items.some((x, index) => x.position !== index + 1)) throw invalid()
  return { id: r.id == null ? null : id(r.id), target, revision: int(r.revision), limit: rankingLimit(target), items }
}
const query = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') params.set(key, String(value))
  return params.toString() ? '?' + params.toString() : ''
}
const plural = (target: RatingTarget) => target === 'song' ? 'songs' : 'albums'
const detailPath = (target: RatingTarget, itemId: string) => '/api/ratings/' + plural(target) + '/' + encodeURIComponent(id(itemId))
const auth = { authenticated: true, headers: { 'Cache-Control': 'no-cache, no-store' } }
const publicOnly = { accessToken: null }
function authenticatedViewer(value: boolean) { return value ? auth : publicOnly }

export function createRatingsApi(client: Client) {
  const get = (path: string, options: ApiRequestOptions) => client.request<unknown>(path, { method: 'GET', ...options })
  const change = (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => client.request<unknown>(path, { ...auth, method, ...(body === undefined ? {} : { body }) })
  return {
    publicRanking: async (target: RatingTarget, language: RatingLanguage, text: string, page = 1) => {
      const result = decodePage(await get('/api/ratings/' + plural(target) + query({ language, q: text.trim().slice(0, 100), page, pageSize: 30 }), auth), ratedWork)
      if (result.items.some((item) => item.target !== target)) throw invalid()
      return result
    },
    detail: async (target: RatingTarget, itemId: string, sort: RatingSort, viewer: boolean) => {
      const result = decodeRatingDetail(await get(detailPath(target, itemId) + query({ sort }), authenticatedViewer(viewer)), target, itemId)
      if (!viewer && (result.myRating || result.myReview || result.reviews.some((r) => r.isOwn || r.liked))) throw invalid()
      return result
    },
    mine: async (target?: RatingTarget, page = 1) => decodePage(await get('/api/ratings/me' + query({ target, page }), auth), (v): MyRating => {
      const r = record(v)
      const itemTarget = targetOf(r.target)
      if (target && itemTarget !== target) throw invalid()
      return { ...work(r), targetId: id(r.targetId), target: itemTarget, score: score(r.score), createdAt: date(r.createdAt), review: r.review == null ? null : ownReview(r.review) }
    }),
    rate: async (target: RatingTarget, itemId: string, value: number, content: string) => {
      if (!ratingChoice(value)) throw invalid()
      const response = record(await change(detailPath(target, itemId), 'POST', { score: value, ...(content.trim() ? { content: content.trim() } : {}) }))
      const r = record(response.rating)
      if (score(r.score) !== value) throw invalid()
      return { id: id(r.id), score: value }
    },
    review: async (target: RatingTarget, itemId: string, content: string) => {
      if (!content.trim()) throw invalid()
      return ownReview(record(await change('/api/ratings/reviews', 'POST', { target, targetId: id(itemId), content: content.trim() })).review)
    },
    like: async (reviewId: string) => {
      const r = record(await change('/api/ratings/reviews/' + encodeURIComponent(id(reviewId)) + '/like', 'POST'))
      return { liked: bool(r.liked), likeCount: int(r.likeCount) }
    },
    removeReview: async (reviewId: string) => { const r = record(await change('/api/ratings/reviews/' + encodeURIComponent(id(reviewId)), 'DELETE')); if (r.id !== reviewId) throw invalid() },
    personal: async (target: RatingTarget) => decodePersonalRanking(await get('/api/ratings/personal-ranking' + query({ type: rankingType(target) }), auth), target),
    options: async (target: RatingTarget, text: string, page = 1) => decodePage(await get('/api/ratings/personal-ranking/options' + query({ type: rankingType(target), q: text.trim().slice(0, 100), page }), auth), (v): RankingOption => {
      const r = record(v); return { ...work(r), added: bool(r.added) }
    }, 20),
    add: async (target: RatingTarget, itemId: string) => decodePersonalRanking(await change('/api/ratings/personal-ranking/items', 'POST', { type: rankingType(target), targetId: id(itemId) }), target),
    note: async (target: RatingTarget, itemId: string, note: string) => decodePersonalRanking(await change('/api/ratings/personal-ranking/items/' + encodeURIComponent(id(itemId)), 'PATCH', { note: note.trim() || null }), target),
    remove: async (target: RatingTarget, itemId: string) => decodePersonalRanking(await change('/api/ratings/personal-ranking/items/' + encodeURIComponent(id(itemId)), 'DELETE'), target),
    reorder: async (ranking: PersonalRanking, items: RankingItem[]) => {
      const allowed = new Set(ranking.items.map((item) => item.id))
      if (items.length !== allowed.size || new Set(items.map((item) => item.id)).size !== allowed.size || items.some((item) => !allowed.has(item.id))) throw invalid()
      return decodePersonalRanking(await change('/api/ratings/personal-ranking/order', 'PATCH', { type: rankingType(ranking.target), revision: ranking.revision, items: items.map((item) => ({ id: item.id })) }), ranking.target)
    },
    comments: async (target: RatingTarget, itemId: string, sort: RatingSort, page = 1) => decodePage(await get('/api/ratings/public-comments' + query({ type: target, targetId: id(itemId), sort, page }), auth), (v): PublicComment => {
      const r = record(v); return { id: id(r.id), content: s(r.content), createdAt: date(r.createdAt), author: person(r.author) }
    }, 20),
  }
}

export const ratingsApi = createRatingsApi(apiClient)
