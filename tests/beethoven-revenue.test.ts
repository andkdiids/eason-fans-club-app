import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { ApiClient } from '../src/api/client'
import { beijingRevenueTime, creatorRevenuePath, estimatedWeekRevenue, readCreatorRevenue, revenueAmount, shiftRevenueMonth, validRevenueDate } from '../src/features/beethoven/core/revenue'

const verifiedReport = {
  month: '2027-01',
  summary: { cap: '1874.000', remaining: '1838.490', effective: '35.510', theoretical: '41.510', excluded: '6.000', progress: 1.895,
    thisWeekPending: '8.510', lifetimePaid: '27', totalPending: '14.510', carry: '0.300' },
  actual: {
    monthPaid: '27', monthCommissionPaid: '0', monthSalaryPaid: 27, validWorks: 2,
    weeklySalaryActive: true, weeklySalaryTierPoints: 27, nextPayoutAt: '2027-01-10T16:00:00.000Z', nextTier: { additionalWorks: 1, points: 74 },
    salaryRows: [{ id: 'salary-1', weekStart: '2027-01-03T16:00:00.000Z', eligibleProjectCount: 2, theoreticalPoints: 27,
      paidPoints: 27, excludedPoints: 0, pointLogId: 'synthetic-ledger-1' },
    { id: 'salary-2', weekStart: '2027-01-10T16:00:00.000Z', eligibleProjectCount: 2, theoreticalPoints: 27,
      paidPoints: 27, excludedPoints: 0, pointLogId: null }],
  },
  products: [{ id: 'p1', name: 'Example', monthExchanges: 2, monthCommission: '8.510', lifetimeCommission: '18.300' }],
  productPage: 1, productPageSize: 30, productCount: 1,
  entries: [{ id: 'e1', name: 'Example', earnedAt: '2027-01-01T16:00:00.000Z', effective: '8.510', status: 'PENDING' }],
  count: 1, page: 1, pageSize: 30,
  settlements: [{ id: 'settle-1', weekStart: '2027-01-03T16:00:00.000Z', status: 'FAILED', sales: 3, effective: '8.510', paid: 0, carryAfter: '0.300' }],
  settlementPage: 1, settlementCount: 1,
}

test('uses actual ledger fields without promoting accrued, pending or unconfirmed salary data', () => {
  const report = readCreatorRevenue(verifiedReport)
  assert.ok(report)
  assert.equal(report.actual.monthPaid, '27')
  assert.equal(report.summary.effective, '35.510')
  assert.equal(report.summary.thisWeekPending, '8.510')
  assert.equal(report.actual.weeklySalaryActive, true)
  assert.equal(report.entries[0].status, 'PENDING')
  assert.equal(report.actual.salaryRows[0].credited, true)
  assert.equal(report.actual.salaryRows[1].credited, false)
  assert.equal(report.settlements[0].status, 'FAILED')
  assert.equal(estimatedWeekRevenue(report), '35.51')
  assert.equal(estimatedWeekRevenue({ ...report, actual: { ...report.actual, weeklySalaryActive: false } }), '8.51')
  assert.equal(revenueAmount('18.300'), '18.3')
  assert.equal(revenueAmount('1874.000'), '1874')
  assert.equal(readCreatorRevenue({ ...verifiedReport, actual: undefined }), null)
  assert.equal(readCreatorRevenue({ ...verifiedReport, actual: { ...verifiedReport.actual, monthPaid: 'unverified' } }), null)
  assert.equal(readCreatorRevenue({ ...verifiedReport, summary: { ...verifiedReport.summary, progress: 101 } }), null)
  assert.equal(readCreatorRevenue({ ...verifiedReport, productCount: undefined }), null)
  assert.equal(readCreatorRevenue({ ...verifiedReport, actual: { ...verifiedReport.actual, nextTier: undefined } }), null)
})

test('only calls the fixed owner endpoint and allows independent date, work and history paging', () => {
  assert.equal(creatorRevenuePath('2027-01', 'asset-1', 3), '/api/studio/frame-revenue?month=2027-01&productId=asset-1&page=3')
  assert.equal(creatorRevenuePath('2027-01', 'asset-1', 2, { date: '2027-01-03', productPage: 4, settlementPage: 5 }),
    '/api/studio/frame-revenue?month=2027-01&productId=asset-1&page=2&date=2027-01-03&productPage=4&settlementPage=5')
  assert.equal(creatorRevenuePath('bad', 'asset&creatorId=other', 0, { date: '2027-01-32', productPage: -1, settlementPage: 0 }), '/api/studio/frame-revenue')
  assert.equal(creatorRevenuePath('2027-01', undefined, 1, { date: '2027-02-01' }), '/api/studio/frame-revenue?month=2027-01')
  assert.equal(validRevenueDate('2027-02-29'), false)
  assert.equal(validRevenueDate('2028-02-29'), true)
  assert.equal(shiftRevenueMonth('2027-01', -1), '2026-12')
  assert.equal(beijingRevenueTime('2026-12-31T16:00:00.000Z'), '2027-01-01 00:00')
})

// Wire-level fixture uses #502/ea3feac server result fields and a real App API client over
// isolated localhost HTTP. It is not the deployed Web route, a production account, or a ledger test.
test('actual HTTP revenue reads use separate Bearer identities and fixed owner-only filters', async () => {
  const observed: { auth: string | undefined; url: string; method: string | undefined; cookie: string | undefined }[] = []
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1')
    observed.push({ auth: req.headers.authorization, url: req.url!, method: req.method, cookie: req.headers.cookie })
    const allowed = req.method === 'GET' && url.pathname === '/api/studio/frame-revenue' &&
      !url.searchParams.has('userId') && !url.searchParams.has('creatorId')
    const ownerA = req.headers.authorization === 'Bearer qa-revenue-a'
    const ownerB = req.headers.authorization === 'Bearer qa-revenue-b'
    res.writeHead(allowed && (ownerA || ownerB) ? 200 : 403, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(allowed && (ownerA || ownerB) ? { ...verifiedReport,
      actual: { ...verifiedReport.actual, monthPaid: ownerA ? '27' : '74' } } : { code: 'OWNER_SCOPE_ONLY' }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const makeClient = (token: string) => {
      const api = new ApiClient(`http://127.0.0.1:${address.port}`)
      api.configureAuthSession({ getRefreshToken: async () => null, saveRefreshToken: async () => undefined,
        clearRefreshToken: async () => undefined, refresh: async () => { throw new Error('Unexpected refresh') } })
      api.setAccessToken(token)
      return api
    }
    const path = creatorRevenuePath('2027-01', 'p1', 2, { date: '2027-01-02', productPage: 2, settlementPage: 3 })
    const a = makeClient('qa-revenue-a'), b = makeClient('qa-revenue-b')
    assert.equal(readCreatorRevenue(await a.get(path, { authenticated: true }))?.actual.monthPaid, '27')
    assert.equal(readCreatorRevenue(await b.get(path, { authenticated: true }))?.actual.monthPaid, '74')
    assert.deepEqual(observed, [
      { auth: 'Bearer qa-revenue-a', url: path, method: 'GET', cookie: undefined },
      { auth: 'Bearer qa-revenue-b', url: path, method: 'GET', cookie: undefined },
    ])
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})
