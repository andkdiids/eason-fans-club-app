import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { apiClient } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { prescriptionApi } from '@/src/api/prescription'
import { buildCheckinMessagePath, normalizeCheckinMessagePage, normalizePrescriptionDistribution } from '@/src/lib/native-daily-read'

const query = { scope: 'public', sort: 'latest', page: 1, date: '2026-12-30' } as const
const message = { id: 'message-1', content: 'server-moderated text', moderationStatus: 'APPROVED', isDeleted: false, createdAt: '2026-12-30T04:00:00Z', author: { uid: 7, displayName: 'User A', profile: { avatarUrl: '/valid-avatar' }, friendRemark: 'private remark' }, User: { nickname: 'unmoderated name' }, comments: [{ content: 'not rendered here' }] }
const page = { date: query.date, scope: query.scope, sort: query.sort, messages: [message], pagination: { page: 1, pageSize: 5, total: 1, totalPages: 1, hasMore: false } }
const distribution = { ok: true, data: { dateKey: '2026-12-30', asOf: '2026-12-29T16:01:00.000Z', total: 4, unverified: 1, ranges: [{ min: 7, max: 13, count: 1, percentTenths: 250 }, { min: 14, max: 20, count: 2, percentTenths: 500 }, { min: 21, max: 27, count: 0, percentTenths: 0 }], outside: { count: 1, percentTenths: 250 } } }

test('checkin read projects only server-approved display fields and confirms scope, sort, date and page', () => {
  const parsed = normalizeCheckinMessagePage(page, query)
  assert.deepEqual(parsed.messages, [{ id: message.id, content: message.content, createdAt: message.createdAt, author: { uid: 7, name: 'User A', avatarUrl: '/valid-avatar' } }])
  assert.equal(normalizeCheckinMessagePage({ ...page, messages: [], pagination: { page: 1, pageSize: 5, total: 0, totalPages: 1, hasMore: false } }, query).messages.length, 0)
  assert.throws(() => normalizeCheckinMessagePage({ ...page, scope: 'friends' }, query))
  assert.throws(() => normalizeCheckinMessagePage({ ...page, date: '2026-12-29' }, query))
  assert.throws(() => normalizeCheckinMessagePage({ ...page, messages: [{ ...message, moderationStatus: 'PENDING' }] }, query))
  assert.throws(() => normalizeCheckinMessagePage({ ...page, messages: [{ ...message, isDeleted: true }] }, query))
  assert.throws(() => normalizeCheckinMessagePage({ ...page, messages: [{ ...message, author: null }] }, query))
  assert.throws(() => normalizeCheckinMessagePage({ ...page, pagination: {} }, query))
  assert.throws(() => buildCheckinMessagePath({ ...query, date: '2026-02-30' }))
})
test('confirmed prescription denominator includes outside range, excludes unverified and refuses fake/malformed zeroes', () => {
  assert.deepEqual(normalizePrescriptionDistribution(distribution), distribution.data)
  const data = distribution.data
  const empty = { ...data, total: 0, unverified: 0, ranges: data.ranges.map(r => ({ ...r, count: 0, percentTenths: 0 })), outside: { count: 0, percentTenths: 0 } }
  assert.equal(normalizePrescriptionDistribution({ ok: true, data: empty }).total, 0)
  assert.throws(() => normalizePrescriptionDistribution({ ok: false, data: null }))
  assert.throws(() => normalizePrescriptionDistribution({ ok: true, data: { ...data, total: 3 } }))
  assert.throws(() => normalizePrescriptionDistribution({ ok: true, data: { ...data, dateKey: '2026-12-29' } }))
  assert.throws(() => normalizePrescriptionDistribution({ ok: true, data: { ...data, ranges: data.ranges.slice(1) } }))
  assert.throws(() => normalizePrescriptionDistribution({ ok: true, data: { ...data, ranges: data.ranges.map(r => ({ ...r, percentTenths: 0 })) } }))
})

test('native adapters send authenticated GET against exact shared API paths; no draw or reward mutation', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: URL; method: string; token: string|null }[] = []
  apiClient.configureAuthSession({ getRefreshToken: async () => null, saveRefreshToken: async () => undefined, clearRefreshToken: async () => undefined, refresh: async () => { throw new Error('unexpected refresh') } })
  apiClient.setAccessToken('synthetic-daily-reader-a')
  globalThis.fetch = async (url, init) => {
    const request = new URL(String(url))
    requests.push({ url: request, method: init?.method ?? 'GET', token: new Headers(init?.headers).get('authorization') })
    if (request.pathname === '/api/checkin/messages') {
      return new Response(JSON.stringify({ ...page, scope: request.searchParams.get('scope'), sort: request.searchParams.get('sort') }), { headers: { 'Content-Type': 'application/json' } })
    }
    assert.equal(request.pathname, '/api/entertainment/daily-draw/distribution')
    return new Response(JSON.stringify(distribution), { headers: { 'Content-Type': 'application/json' } })
  }
  try {
    assert.equal((await checkinApi.messages(query)).messages[0]?.content, message.content)
    apiClient.setAccessToken('synthetic-daily-reader-b')
    assert.equal((await checkinApi.messages({ ...query, scope: 'friends', sort: 'hot' })).scope, 'friends')
    assert.equal((await prescriptionApi.distribution()).total, 4)
    assert.deepEqual(requests.map(r => r.method), ['GET', 'GET', 'GET'])
    assert.deepEqual(requests.map(r => r.token), ['Bearer synthetic-daily-reader-a', 'Bearer synthetic-daily-reader-b', 'Bearer synthetic-daily-reader-b'])
    assert.equal(requests[1]?.url.searchParams.get('date'), query.date)
    assert.equal(requests[1]?.url.searchParams.get('pageSize'), '5')
  } finally {
    globalThis.fetch = originalFetch
    apiClient.setAccessToken(null)
  }
})

test('daily route panels appear before history, fetch independently of writes and keep owner fences', () => {
  const checkin = readFileSync('app/checkin.tsx', 'utf8')
  const prescription = readFileSync('app/daily-prescription.tsx', 'utf8')
  const messages = readFileSync('src/components/CheckinMessagesPanel.tsx', 'utf8')
  const chart = readFileSync('src/components/DailyPrescriptionDistribution.tsx', 'utf8')
  assert.match(checkin, /<CheckinMessagesPanel refreshKey=\{messagesRefreshKey\}/)
  assert.match(prescription, /<DailyPrescriptionDistribution refreshKey=\{distributionRefreshKey\}/)
  assert.ok(prescription.indexOf('<DailyPrescriptionDistribution') < prescription.lastIndexOf("router.push('/prescription-history')"))
  for (const component of [messages, chart]) {
    assert.match(component, /active && apiClient.getSessionGeneration\(\) === owner/)
    assert.match(component, /state\?\.generation === generation && state.key === key/)
    assert.match(component, /useFocusEffect/)
  }
  assert.match(chart, /setInterval\(\(\) => void read\(\), 60_000\)/)
  assert.match(chart, /clearInterval\(timer\)/)
  assert.match(chart, /data.total \? percent\(range.percentTenths\) : '—'/)
})
