import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as model from '../src/features/ratings/model'
import type { createRatingsApi as CreateRatingsApi, PersonalRanking } from '../src/api/ratings'
import type { ApiRequestOptions } from '@/src/api/client'

const source = readFileSync('src/api/ratings.ts', 'utf8')
const program = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const exports = {} as { createRatingsApi: typeof CreateRatingsApi }
runInNewContext(program, {
  exports, URLSearchParams, require: (path: string) => {
    if (path === '@/src/features/ratings/model') return model
    if (path === '@/src/api/client') return { apiClient: { request() { throw new Error('no network') } } }
    throw new Error(path)
  },
})
const apiFactory = exports.createRatingsApi
const work = { id: 'work-1', title: '合成曲目', artist: '合成作者', albumName: '合成专辑', releaseYear: 2026, languageLabel: '粤语', coverUrl: null, fallbackCoverUrl: null }
const stats = { ratingCount: 2, averageScore: 8.5, reviewCount: 1 }
const row = { ...work, target: 'song', ...stats, albumId: 'album-1' }
const album = { ...work, id: 'album-1', name: '合成专辑', songs: [row] }
const date = '2026-12-30T00:00:00Z'
const review = { id: 'review-1', score: 9, content: '合成评价', likeCount: 1, liked: true, isOwn: true, createdAt: date, user: { uid: 17, name: '甲', avatarUrl: null, level: 1 } }
const detail = { target: 'song', song: { ...work, album: { id: 'album-1', name: '合成专辑' } }, stats, myRating: { id: 'rating-1', score: 9 }, myReview: { id: 'review-1', content: '合成评价' }, reviews: [review] }
const rank = { id: 'rank-1', type: 'SONG', revision: 4, limit: 27,
  items: [{ ...work, id: 'entry-1', targetId: 'work-1', position: 1, note: null, publicCommentCount: 2 },
    { ...work, id: 'entry-2', targetId: 'work-2', position: 2, note: '私有备注', publicCommentCount: 0 }] }
const page = <T>(items: T[]) => ({ items, page: 2, pageSize: 30, total: 31, hasMore: false })
function fixture() {
  const calls: { path: string; options?: ApiRequestOptions }[] = []
  let response: unknown
  return {
    api: apiFactory({ async request<T>(path: string, options?: ApiRequestOptions) { calls.push({ path, options }); return response as T } }),
    calls, answer: (value: unknown) => { response = value },
  }
}

test('all native ranking reads retain authenticated bearer transport, actual language and page', async () => {
  const f = fixture()
  f.answer(page([row]))
  const result = await f.api.publicRanking('song', 'CANTONESE', ' 合成 / A ', 2)
  const path = new URL(f.calls[0].path, 'https://fixture.invalid')
  assert.equal(path.pathname, '/api/ratings/songs')
  assert.equal(path.searchParams.get('language'), 'CANTONESE')
  assert.equal(path.searchParams.get('q'), '合成 / A')
  assert.equal(path.searchParams.get('page'), '2')
  assert.equal(f.calls[0].options?.authenticated, true)
  assert.equal(f.calls[0].options?.accessToken, undefined)
  assert.equal(result.items[0].averageScore, 8.5)
  assert.equal(result.page, 2)
  f.answer(page([{ ...row, target: 'album', id: 'album-1' }]))
  assert.equal((await f.api.publicRanking('album', 'MANDARIN', '', 1)).items[0].target, 'album')
  assert.equal(new URL(f.calls[1].path, 'https://fixture.invalid').pathname, '/api/ratings/albums')
  f.answer(page([row]))
  await assert.rejects(f.api.publicRanking('album', 'ALL', ''))
})
test('detail parses own score/review and authenticated no-cache; cannot pass mismatched target or guest private state', async () => {
  const f = fixture()
  f.answer(detail)
  const a = await f.api.detail('song', 'work-1', 'hot', true)
  assert.equal(a.myRating?.score, 9)
  assert.equal(a.myReview?.id, 'review-1')
  assert.equal(f.calls[0].options?.authenticated, true)
  assert.match(f.calls[0].options?.headers?.['Cache-Control'] || '', /no-cache.*no-store/)
  await assert.rejects(f.api.detail('song', 'foreign-id', 'hot', true))
  await assert.rejects(f.api.detail('song', 'work-1', 'hot', false))
  assert.equal(f.calls[2].options?.accessToken, null)
  f.answer({ ...detail, myRating: null, myReview: null, reviews: [{ ...review, isOwn: false, liked: false }] })
  const b = await f.api.detail('song', 'work-1', 'latest', true)
  assert.equal(b.myRating, null); assert.equal(b.reviews[0].isOwn, false)
  f.answer({ ...detail, target: 'album', album, myRating: null, myReview: null, reviews: [] })
  const record = await f.api.detail('album', 'album-1', 'hot', true)
  assert.equal(record.tracks[0].id, 'work-1')
  f.answer({ ...detail, stats: { ratingCount: 2, averageScore: -1, reviewCount: 0 } })
  await assert.rejects(f.api.detail('song', 'work-1', 'hot', true))
})
test('own score history is paginated and private; rating creation and review operations use existing owner-scoped routes', async () => {
  const f = fixture()
  f.answer(page([{ ...work, id: 'mine-1', targetId: 'work-1', target: 'song', score: 9, createdAt: date, review: null }]))
  assert.equal((await f.api.mine('song', 2)).items[0].targetId, 'work-1')
  assert.equal(f.calls[0].options?.authenticated, true)
  assert.match(f.calls[0].path, /target=song&page=2/)
  await assert.rejects(f.api.rate('song', 'work-1', 7.5, ''))
  assert.equal(f.calls.length, 1)
  f.answer({ rating: { id: 'rating-1', score: 9 } })
  await f.api.rate('song', 'work/odd', 9, '  文字  ')
  assert.match(f.calls[1].path, /work%2Fodd$/)
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1].options?.body)), { score: 9, content: '文字' })
  f.answer({ review: { id: 'review-1', content: '合成评价' } })
  await f.api.review('album', 'album-1', ' 合成评价 ')
  f.answer({ liked: false, likeCount: 1 })
  assert.equal((await f.api.like('review-1')).liked, false)
  f.answer({ id: 'review-1', target: 'song', targetId: 'work-1' })
  await f.api.removeReview('review-1')
  assert.deepEqual(f.calls.map(c => c.options?.method), ['GET', 'POST', 'POST', 'POST', 'DELETE'])
  assert.ok(f.calls.every(c => c.options?.authenticated))
})
test('personal ranking authenticates add/note/remove/reorder against server revisions and exact ordered row IDs', async () => {
  const f = fixture()
  f.answer(rank)
  const current: PersonalRanking = await f.api.personal('song')
  assert.equal(current.limit, 27); assert.equal(current.revision, 4)
  f.answer(page([{ ...work, added: true }]))
  assert.equal((await f.api.options('song', ' 合成 ', 2)).items[0].added, true)
  f.answer(rank)
  await f.api.add('song', 'work-3')
  await f.api.note('song', 'entry-2', ' ')
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[3].options?.body)), { note: null })
  const reversed = model.moveRankItem(current.items, 'entry-2', -1)!
  f.answer({ ...rank, revision: 5, items: [ { ...rank.items[1], position: 1 }, { ...rank.items[0], position: 2 } ] })
  assert.equal((await f.api.reorder(current, reversed)).revision, 5)
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[4].options?.body)), { type: 'SONG', revision: 4, items: [{ id: 'entry-2' }, { id: 'entry-1' }] })
  const calls = f.calls.length
  await assert.rejects(f.api.reorder(current, [current.items[0], current.items[0]]))
  await assert.rejects(f.api.reorder(current, [current.items[0], { ...current.items[1], id: 'foreign' }]))
  assert.equal(f.calls.length, calls)
  f.answer({ ...rank, revision: 6, items: [{ ...rank.items[1], position: 1 }] })
  assert.equal((await f.api.remove('song', 'entry-1')).items.length, 1)
  assert.ok(f.calls.every(c => c.options?.authenticated))
  f.answer({ ...rank, type: 'ALBUM', limit: 10, items: [] })
  assert.equal((await f.api.personal('album')).limit, 10)
  assert.match(f.calls.at(-1)?.path || '', /type=ALBUM$/)
})
test('public comments use real author UID, source paging and authenticated readonly route', async () => {
  const f = fixture()
  f.answer(page([{ id: 'comment-1', content: '合成评价', createdAt: date, author: review.user }]))
  const result = await f.api.comments('song', 'work-1', 'latest', 2)
  assert.equal(result.items[0].author.uid, 17)
  assert.match(f.calls[0].path, /public-comments\?type=song&targetId=work-1&sort=latest&page=2/)
  assert.equal(f.calls[0].options?.authenticated, true)
  assert.equal(f.calls[0].options?.method, 'GET')
})
test('screen fences discard stale account and request results; no fake zero and no out-of-bound ordering', () => {
  let generation = 1
  const fence = new model.RatingRequestFence(() => generation)
  const a = fence.begin(); assert.ok(a())
  generation += 1; assert.ok(!a())
  const b = fence.begin(); assert.ok(b())
  const c = fence.begin(); assert.ok(!b()); assert.ok(c())
  fence.invalidate(); assert.ok(!c())
  assert.equal(model.ratingTarget('albums'), 'album')
  assert.equal(model.ratingView(['personal']), 'personal')
  assert.equal(model.ratingPath('song', 'a/b'), '/ratings/songs/a%2Fb')
  assert.equal(model.scoreLabel(0, 0), '暂无评分')
  assert.equal(model.moveRankItem([{ id: 'first' }], 'first', -1), null)
})
