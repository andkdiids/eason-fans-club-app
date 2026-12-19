import assert from 'node:assert/strict'
import test from 'node:test'
import { beijingRevenueTime, creatorRevenuePath, readCreatorRevenue, shiftRevenueMonth } from '../src/features/beethoven/core/revenue'

const verifiedReport = {
  month: '2027-01',
  summary: { cap: '1874.000', remaining: '1847.000', thisWeekPending: '8.510', lifetimePaid: '27' },
  actual: {
    monthPaid: '27', monthCommissionPaid: '0', monthSalaryPaid: 27, validWorks: 2,
    weeklySalaryActive: false, weeklySalaryTierPoints: 27, nextPayoutAt: null,
    salaryRows: [{ id: 'salary-1', weekStart: '2027-01-03T16:00:00.000Z', paidPoints: 27 }],
  },
  products: [{ id: 'p1', name: 'Example', monthExchanges: 2, monthCommission: '8.510', lifetimeCommission: '18.300' }],
  entries: [{ id: 'e1', name: 'Example', earnedAt: '2027-01-01T16:00:00.000Z', effective: '8.510', status: 'PENDING' }],
  count: 1, page: 1, pageSize: 30,
}

test('uses actual ledger fields without promoting pending or prior commission data', () => {
  const report = readCreatorRevenue(verifiedReport)
  assert.equal(report?.actual.monthPaid, '27')
  assert.equal(report?.summary.thisWeekPending, '8.510')
  assert.equal(report?.actual.weeklySalaryActive, false)
  assert.equal(report?.entries[0].status, 'PENDING')
  assert.equal(report?.actual.salaryRows[0].paidPoints, 27)
  assert.equal(readCreatorRevenue({ ...verifiedReport, actual: undefined }), null)
  assert.equal(readCreatorRevenue({ ...verifiedReport, actual: { ...verifiedReport.actual, monthPaid: 'unverified' } }), null)
})

test('only calls the fixed owner endpoint, never accepts identities from links', () => {
  assert.equal(creatorRevenuePath('2027-01', 'asset-1', 3), '/api/studio/frame-revenue?month=2027-01&productId=asset-1&page=3')
  assert.equal(creatorRevenuePath('bad', 'asset&creatorId=other', 0), '/api/studio/frame-revenue')
  assert.equal(shiftRevenueMonth('2027-01', -1), '2026-12')
  assert.equal(beijingRevenueTime('2026-12-31T16:00:00.000Z'), '2027-01-01 00:00')
})
