import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { apiClient } from '@/src/api/client'
import { pointsApi } from '@/src/api/points'
import { normalizePointsHistory } from '@/src/lib/phase5-contracts'
import { ECENTER_NATIVE_ROUTES, includeRequiredMobileEcenterFeatures } from '@/src/lib/phase6a'
import { resolveTaskNavigation } from '@/src/lib/active-ui'
import { beijingTodayKey, buildPointsHistoryPath, DEFAULT_POINTS_HISTORY_SCOPE, isMatchingPointsHistory, normalizePointsHistoryBreakdown, POINTS_HISTORY_SOURCES, pointsHistorySourceAmount, samePointsHistoryDateScope, validPointsHistoryDate } from '@/src/lib/points-history-model'

const snapshotAt = '2026-12-29T21:00:00.000Z'
const completeSources = POINTS_HISTORY_SOURCES.slice(1).map(({ value }) => ({ category: value, count: value === 'checkin' ? 150 : value === 'shun' ? 50 : 0, income: value === 'checkin' ? 1021 : value === 'shun' ? 270 : 0, expense: value === 'shun' ? 127 : 0, net: value === 'checkin' ? 1021 : value === 'shun' ? 143 : 0 }))
const summary = { asOf: snapshotAt, total: { count: 200, income: 1291, expense: 127, net: 1164 }, sources: completeSources }
const server = (category = 'all', page = 1, summaryIncluded = true) => ({
  ok: true, data: { currentBalance: 318, records: [{ id: `record-${page}`, sourceLabel: '顺大师', amount: -5 }], page, pageSize: 20, total: category === 'shun' ? 50 : 200, totalPages: category === 'shun' ? 3 : 10, snapshotAt, summary: summaryIncluded ? summary : null, filter: { category, range: 'all', dateKey: null, timezone: 'Asia/Shanghai' } },
})
const source = (file: string) => readFileSync(file, 'utf8')

test('native daily registration and prescription open different actual file routes from every entry', () => {
  assert.equal(ECENTER_NATIVE_ROUTES.CHECKIN, '/checkin')
  assert.equal(ECENTER_NATIVE_ROUTES.DAILY_PRESCRIPTION, '/daily-prescription')
  const home = source('app/(tabs)/home.tsx')
  assert.match(home, /route: '\/checkin' as const, testID: 'home-today-checkin'/)
  assert.match(home, /route: '\/daily-prescription' as const, testID: 'home-today-prescription'/)
  assert.match(home, /onPress=\{\(\) => router\.push\(item\.route!\)\}/)
  assert.doesNotMatch(home, /checkinApi\.create\(|prescriptionApi\.draw\(/)
  assert.match(source('app/prescription-history.tsx'), /router\.push\('\/daily-prescription'\)/)
  assert.match(source('src/lib/active-ui.ts'), /DAILY_PRESCRIPTION: internal\('\/games\/daily-prescription', '\/daily-prescription'\)/)
  assert.equal(typeof resolveTaskNavigation, 'function') // full actual click dispatcher exercised by active-task-navigation.test.ts
  assert.doesNotMatch(source('app/checkin.tsx'), /prescriptionApi|PrescriptionArtwork/)
  assert.match(source('app/daily-prescription.tsx'), /prescriptionApi\.status\(\)/)
  assert.doesNotMatch(source('app/daily-prescription.tsx'), /checkinApi/)
  assert.match(source('app/checkin.tsx'), /mutationLock\.current = true/)
  assert.match(source('app/daily-prescription.tsx'), /mutationLock\.current = true/)
  assert.match(source('app/checkin.tsx'), /router\.push\('\/checkin-history'\)/)
  assert.match(source('app/daily-prescription.tsx'), /router\.push\('\/prescription-history'\)/)
})

test('checkin history has one entry in the top bar without an extra card footer', () => {
  const screen = source('app/checkin.tsx')
  assert.equal((screen.match(/router\.push\('\/checkin-history'\)/g) || []).length, 1)
  assert.match(screen.slice(screen.indexOf('style={styles.topBar}'), screen.indexOf('<ScrollView contentContainerStyle')), /router\.push\('\/checkin-history'\)/)
  assert.doesNotMatch(screen, /historyLink/)
  assert.match(screen, /router\.push\('\/points-history'\)/)
})

test("Market canonical Ecenter label updates without altering server display eligibility", () => {
  const enabled = includeRequiredMobileEcenterFeatures([{ featureKey: 'STICKERS', href: '/stickers', label: '表情包商店', hidden: true, isEnabled: false }]).find(feature => feature.featureKey === 'STICKERS')!
  assert.equal(enabled.label, '跳蚤市场')
  assert.equal(enabled.href, '/stickers')
  assert.equal(enabled.hidden, true)
  assert.equal(enabled.isEnabled, false)
  assert.equal(includeRequiredMobileEcenterFeatures([]).find(feature => feature.featureKey === 'STICKERS')?.label, '跳蚤市场')
})

test('all 15 Web source categories are available, totals are the whole server snapshot, not the displayed records', () => {
  assert.equal(POINTS_HISTORY_SOURCES.length, 16)
  assert.equal(new Set(POINTS_HISTORY_SOURCES.map(option => option.value)).size, 16)
  const history = normalizePointsHistory(server())
  assert.deepEqual(history.summary?.total, { count: 200, income: 1291, expense: 127, net: 1164 })
  assert.deepEqual(pointsHistorySourceAmount(history.summary, 'shun'), { category: 'shun', count: 50, income: 270, expense: 127, net: 143 })
  assert.equal(history.records.length, 1)
  assert.equal(history.records[0]?.amount, -5)
  assert.equal(history.snapshotAt, snapshotAt)
  assert.equal(history.filter.category, 'all')
  assert.equal(normalizePointsHistory(server('shun', 2, false)).summary, null)
  assert.equal(pointsHistorySourceAmount(null, 'checkin'), null)
})

test('malformed, missing, duplicated, out-of-snapshot or inconsistent summaries never become invented zero balances', () => {
  for (const invalid of [undefined, { ...summary, asOf: 'invalid' }, { ...summary, total: { ...summary.total, income: 0 } }, { ...summary, sources: completeSources.slice(1) }, { ...summary, sources: [...completeSources.slice(1), completeSources[1]] }]) {
    assert.equal(normalizePointsHistoryBreakdown(invalid, snapshotAt), null)
  }
  assert.equal(normalizePointsHistoryBreakdown(summary, '2026-12-29T20:00:00.000Z'), null)
  assert.equal(normalizePointsHistoryBreakdown(summary, null), null)
  assert.equal(isMatchingPointsHistory(normalizePointsHistory(server('shun')), DEFAULT_POINTS_HISTORY_SCOPE), false)
})

test('date scope uses Beijing day, rejects invalid dates, and only reuses snapshots for matching date scopes', () => {
  assert.equal(beijingTodayKey(new Date('2026-12-29T16:00:00.000Z')), '2026-12-30')
  assert.equal(validPointsHistoryDate('2028-02-29'), true)
  assert.equal(validPointsHistoryDate('2026-02-29'), false)
  assert.equal(validPointsHistoryDate('2026-02-31'), false)
  assert.equal(samePointsHistoryDateScope({ range: 'all', category: 'all' }, { range: 'all', category: 'shun' }), true)
  assert.equal(samePointsHistoryDateScope({ range: 'date', category: 'all', date: '2026-01-01' }, { range: 'date', category: 'all', date: '2026-01-02' }), false)
  assert.throws(() => buildPointsHistoryPath({ range: 'date', category: 'all', date: '2026-02-31' }))
  const first = new URL(buildPointsHistoryPath({ range: 'date', category: 'checkin', date: '2026-12-30' }), 'https://example.invalid')
  assert.equal(first.searchParams.get('summary'), '1')
  assert.equal(first.searchParams.get('category'), 'checkin')
  assert.equal(first.searchParams.get('date'), '2026-12-30')
  const next = new URL(buildPointsHistoryPath({ range: 'all', category: 'shun' }, 2, 20, snapshotAt), 'https://example.invalid')
  assert.equal(next.searchParams.get('summary'), '0')
  assert.equal(next.searchParams.get('asOf'), snapshotAt)
})

test('real authenticated Native adapter issues server category queries and refuses mismatched filtered data', async () => {
  const originalFetch = globalThis.fetch
  const received: URL[] = []
  const tokens: string[] = []
  apiClient.configureAuthSession({ getRefreshToken: async () => null, saveRefreshToken: async () => undefined, clearRefreshToken: async () => undefined, refresh: async () => { throw new Error('unexpected refresh') } })
  apiClient.setAccessToken('fixture-account-token')
  globalThis.fetch = async (url, init) => {
    const request = new URL(String(url)); received.push(request); tokens.push(new Headers(init?.headers).get('authorization') || '')
    assert.equal(request.pathname, '/api/points/history')
    const category = request.searchParams.get('category')!
    return new Response(JSON.stringify(server(category === 'other' ? 'all' : category, Number(request.searchParams.get('page')), request.searchParams.get('summary') === '1')), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  try {
    const first = await pointsApi.history(DEFAULT_POINTS_HISTORY_SCOPE)
    const later = await pointsApi.history({ range: 'all', category: 'shun' }, 2, 20, first.snapshotAt)
    assert.equal(first.summary?.total.count, 200)
    assert.equal(later.page, 2)
    assert.equal(later.filter.category, 'shun')
    assert.equal(later.summary, null)
    assert.equal(received[0]?.searchParams.get('summary'), '1')
    assert.equal(received[1]?.searchParams.get('asOf'), snapshotAt)
    assert.equal(received[1]?.searchParams.get('summary'), '0')
    await assert.rejects(() => pointsApi.history({ range: 'all', category: 'other' }), /筛选结果暂不可用/)
    assert.deepEqual(tokens, ['Bearer fixture-account-token', 'Bearer fixture-account-token', 'Bearer fixture-account-token'])
  } finally { globalThis.fetch = originalFetch; apiClient.setAccessToken(null) }
})

test('points history supersedes stale filter responses and does not aggregate the page on-device', () => {
  const screen = source('app/points-history.tsx')
  assert.match(screen, /const epoch = \+\+requestEpoch\.current/)
  assert.match(screen, /epoch !== requestEpoch\.current/)
  assert.match(screen, /samePointsHistoryDateScope/)
  assert.match(screen, /result\.summary \?\? retainedSummary/)
  assert.doesNotMatch(screen, /records.*reduce\(/)
  assert.match(screen, /primarySources\.map\(sourceButton\)/)
  assert.match(screen, /otherSources\.map\(sourceButton\)/)
  assert.match(screen, /setHistory\(null\)/)
})
