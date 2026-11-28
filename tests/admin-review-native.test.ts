import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeAdminReviewPage, reviewPageAfterDecision } from '../src/lib/admin-review'
import { publishAdminReviewDecision, subscribeAdminReviewDecision } from '../src/lib/admin-review-events'

const read = (path: string) => readFileSync(path, 'utf8')
const api = read('src/api/admin-reviews.ts')
const guard = read('src/components/useNativeAdminAccess.ts')
const admin = read('app/admin.tsx')
const list = read('app/admin/reviews/index.tsx')
const detail = read('app/admin/reviews/[id].tsx')

const post = {
  sourceType: 'POST', sourceId: 'post-1', status: 'PENDING', title: '帖子标题',
  body: '完整帖子正文', summary: '正文摘要', category: '吹水', createdAt: '2026-09-29T00:00:00.000Z',
  author: { name: '作者', uid: 123, avatarUrl: 'https://media.ecfc.fans/avatar.webp' },
  media: [{ id: 'image-1', src: 'https://media.ecfc.fans/image.webp' }],
}

test('post review detail preserves server audit records and ignores incomplete rows', () => {
  const history = { id: 'event-1', action: 'REJECT_POST', actorName: '审核员', createdAt: post.createdAt, rejectionReason: '审核原因' }
  const page = normalizeAdminReviewPage({ ...pagePayload(), targetItem: { ...post, history: [history, { id: 'broken' }] } })
  assert.deepEqual(page.targetItem?.history, [{
    id: history.id, action: history.action, actorName: history.actorName, createdAt: history.createdAt, reason: history.rejectionReason,
  }])
  assert.match(api, /query.set\('keyword', keyword.trim\(\)\)/)
  assert.match(api, /type === 'SALON' && salonCategory/)
  assert.match(api, /\/api\/admin\/posts\/review\?/)
})

function pagePayload(items: unknown[] = [post]) {
  return {
    items, targetItem: post, page: 1, total: 1, hasMore: false,
    types: [{ type: 'POST', pending: 1, approved: 0, rejected: 0 }],
    counts: { pending: 1, approved: 0, rejected: 0 },
  }
}

test('typed review adapter keeps full body, real author, image, category and target detail separate from summary', () => {
  const page = normalizeAdminReviewPage(pagePayload())
  assert.equal(page.items[0].title, '帖子标题')
  assert.equal(page.items[0].body, '完整帖子正文')
  assert.equal(page.items[0].summary, '正文摘要')
  assert.equal(page.items[0].author.avatarUrl, 'https://media.ecfc.fans/avatar.webp')
  assert.equal(page.items[0].category, '吹水')
  assert.equal(page.items[0].media[0].src, 'https://media.ecfc.fans/image.webp')
  assert.equal(page.targetItem?.id, 'post-1')
})

test('native review supports Server-provided review types and fails closed without any type access', () => {
  assert.throws(() => normalizeAdminReviewPage({ ...pagePayload(), types: [] }), /内容审核权限/)
  const salon = normalizeAdminReviewPage(pagePayload([{ ...post, sourceType: 'SALON' }]))
  assert.equal(salon.items[0].sourceType, 'SALON')
})

test('successful decision removes pending item and updates real counts without full reload', () => {
  const initial = normalizeAdminReviewPage(pagePayload())
  const approved = reviewPageAfterDecision(initial, 'post-1', 'APPROVE')
  assert.equal(approved.items.length, 0)
  assert.equal(approved.counts.pending, 0)
  assert.equal(approved.counts.approved, 1)
  assert.equal(initial.items.length, 1)
  const rejected = reviewPageAfterDecision(initial, 'post-1', 'REJECT')
  assert.equal(rejected.counts.rejected, 1)
  assert.equal(reviewPageAfterDecision(initial, 'unknown', 'REJECT'), initial)
  const mixed = normalizeAdminReviewPage(pagePayload([{ ...post }, { ...post, sourceType: 'SALON' }]))
  assert.equal(reviewPageAfterDecision(mixed, 'post-1', 'APPROVE', 'POST').items.length, 1)
})

test('decision event updates only subscribers and can be released on unmount', () => {
  const received: string[] = []
  const unsubscribe = subscribeAdminReviewDecision((event) => received.push(`${event.sourceId}:${event.decision}`))
  publishAdminReviewDecision({ sourceId: 'post-1', sourceType: 'POST', decision: 'APPROVE' })
  unsubscribe()
  publishAdminReviewDecision({ sourceId: 'post-2', sourceType: 'POST', decision: 'REJECT' })
  assert.deepEqual(received, ['post-1:APPROVE'])
})

test('admin and direct review routes use the fresh Server-filtered native guard', () => {
  assert.match(guard, /status !== 'authenticated'/)
  assert.match(guard, /ecenterApi\.list\(\)/)
  assert.match(admin, /useNativeAdminAccess\(\)/)
  assert.match(list, /useNativeAdminAccess\(\)/)
  assert.match(detail, /useNativeAdminAccess\(\)/)
  assert.match(admin, /module\.id !== 'posts' && module\.id !== 'content-safety'/)
  assert.doesNotMatch(`${admin}${list}${detail}`, /WebView|WebBrowser|Linking\.openURL/)
})

test('three real status tabs have loading, refresh, pagination, retry and empty states', () => {
  assert.match(list, /status: 'PENDING'.*待审核.*暂无待审核内容/)
  assert.match(list, /status: 'APPROVED'.*已通过.*暂无已通过记录/)
  assert.match(list, /status: 'REJECTED'.*已拒绝.*暂无已拒绝记录/)
  assert.match(api, /type, status, page:/)
  assert.match(api, /authenticated: true/g)
  assert.match(list, /onEndReached=\{loadMore\}/)
  assert.match(list, /RefreshControl refreshing=\{refreshing\} onRefresh=\{refresh\}/)
  assert.match(list, /\{error\} · 点击重试/)
})

test('pending detail alone exposes confirmed approve and reason-required reject', () => {
  assert.match(api, /apiClient\.patch<unknown>\('\/api\/admin\/review'/)
  assert.match(api, /sourceType, sourceId, decision/)
  assert.match(api, /apiClient\.delete\(`/)
  assert.match(api, /\/api\/admin\/posts\/bulk-delete', \{ postIds: \[sourceId\] \}, \{ authenticated: true \}/)
  assert.match(api, /new URLSearchParams\(\{ sourceType, sourceId \}\)/)
  assert.match(detail, /item\.status === 'PENDING' \? <View/)
  assert.match(detail, /Alert\.alert\('通过审核'/)
  assert.match(detail, /disabled=\{!rejectReason\.trim\(\) \|\| busy\}/)
  assert.match(detail, /maxLength=\{2000\}/)
  assert.match(detail, /publishAdminReviewDecision/)
  assert.match(detail, /item\.media\.map/)
  assert.match(detail, /item\.rejectReason/)
})
