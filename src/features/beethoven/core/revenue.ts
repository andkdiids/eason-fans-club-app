export const CREATOR_REVENUE_ROUTE = '/beethoven/revenue' as const
export const CREATOR_REVENUE_ENDPOINT = '/api/studio/frame-revenue'
export const SETTLEMENT_PAGE_SIZE = 30
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/

export type RevenueWork = {
  id: string
  name: string
  monthExchanges: number
  monthCommission: string
  lifetimeCommission: string
}
export type RevenueEntry = {
  id: string
  name: string
  earnedAt: string
  effective: string
  status: 'SETTLED' | 'PENDING'
}
export type RevenueSalary = { id: string; weekStart: string; eligibleProjectCount: number; theoreticalPoints: number;
  paidPoints: number; excludedPoints: number; credited: boolean }
export type RevenueSettlement = { id: string; weekStart: string; status: 'COMPLETED' | 'PENDING' | 'FAILED';
  sales: number; effective: string; paid: number; carryAfter: string }
export type CreatorRevenue = {
  month: string
  summary: { cap: string; remaining: string; effective: string; theoretical: string; excluded: string; progress: number;
    thisWeekPending: string; totalPending: string; lifetimePaid: string; carry: string }
  actual: {
    monthPaid: string; monthCommissionPaid: string; monthSalaryPaid: number
    validWorks: number; weeklySalaryActive: boolean; weeklySalaryTierPoints: number
    nextPayoutAt: string | null
    nextTier: { additionalWorks: number; points: number } | null
    salaryRows: RevenueSalary[]
  }
  products: RevenueWork[]
  productPage: number
  productPageSize: number
  productCount: number
  entries: RevenueEntry[]
  count: number
  page: number
  pageSize: number
  settlements: RevenueSettlement[]
  settlementPage: number
  settlementCount: number
}

const object = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const amount = (value: unknown): value is string => typeof value === 'string' && /^\d{1,28}(?:\.\d{1,3})?$/.test(value)
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const positive = (value: unknown): value is number => count(value) && value > 0
const instant = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))

export function validRevenueDate(value: string, month?: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || (month && !value.startsWith(month + '-'))) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function readCreatorRevenue(value: unknown): CreatorRevenue | null {
  const row = object(value)
  const summary = object(row?.summary)
  const actual = object(row?.actual)
  if (!row || !summary || !actual || typeof row.month !== 'string' || !monthPattern.test(row.month) ||
    !amount(summary.cap) || !amount(summary.remaining) || !amount(summary.effective) || !amount(summary.theoretical) ||
    !amount(summary.excluded) || typeof summary.progress !== 'number' || !Number.isFinite(summary.progress) || summary.progress < 0 || summary.progress > 100 ||
    !amount(summary.thisWeekPending) || !amount(summary.totalPending) || !amount(summary.lifetimePaid) || !amount(summary.carry) ||
    !amount(actual.monthPaid) || !amount(actual.monthCommissionPaid) || !count(actual.monthSalaryPaid) ||
    !count(actual.validWorks) || !count(actual.weeklySalaryTierPoints) || typeof actual.weeklySalaryActive !== 'boolean' ||
    (actual.nextPayoutAt !== null && !instant(actual.nextPayoutAt)) || !count(row.count) || !positive(row.page) || !positive(row.pageSize) ||
    !positive(row.productPage) || !positive(row.productPageSize) || !count(row.productCount) || !positive(row.settlementPage) || !count(row.settlementCount) ||
    !Array.isArray(row.products) || !Array.isArray(row.entries) || !Array.isArray(row.settlements) || !Array.isArray(actual.salaryRows)) return null
  const nextTier = object(actual.nextTier)
  if (actual.nextTier !== null && (!nextTier || !count(nextTier.additionalWorks) || !count(nextTier.points))) return null
  const salaryRows: RevenueSalary[] = []
  for (const raw of actual.salaryRows) {
    const salary = object(raw)
    if (!salary || typeof salary.id !== 'string' || !instant(salary.weekStart) || !count(salary.paidPoints) ||
      !count(salary.eligibleProjectCount) || !count(salary.theoreticalPoints) || !count(salary.excludedPoints) ||
      (salary.pointLogId !== null && (typeof salary.pointLogId !== 'string' || !salary.pointLogId))) return null
    salaryRows.push({ id: salary.id, weekStart: salary.weekStart, eligibleProjectCount: salary.eligibleProjectCount,
      theoreticalPoints: salary.theoreticalPoints, paidPoints: salary.paidPoints, excludedPoints: salary.excludedPoints,
      credited: salary.paidPoints > 0 && typeof salary.pointLogId === 'string' })
  }
  const products: RevenueWork[] = []
  for (const raw of row.products) {
    const work = object(raw)
    if (!work || typeof work.id !== 'string' || typeof work.name !== 'string' ||
      !count(work.monthExchanges) || !amount(work.monthCommission) || !amount(work.lifetimeCommission)) return null
    products.push({ id: work.id, name: work.name, monthExchanges: work.monthExchanges,
      monthCommission: work.monthCommission, lifetimeCommission: work.lifetimeCommission })
  }
  const entries: RevenueEntry[] = []
  for (const raw of row.entries) {
    const entry = object(raw)
    if (!entry || typeof entry.id !== 'string' || typeof entry.name !== 'string' || !instant(entry.earnedAt) ||
      !amount(entry.effective) || (entry.status !== 'SETTLED' && entry.status !== 'PENDING')) return null
    entries.push({ id: entry.id, name: entry.name, earnedAt: entry.earnedAt, effective: entry.effective, status: entry.status })
  }
  const settlements: RevenueSettlement[] = []
  for (const raw of row.settlements) {
    const settlement = object(raw)
    if (!settlement || typeof settlement.id !== 'string' || !instant(settlement.weekStart) ||
      (settlement.status !== 'COMPLETED' && settlement.status !== 'PENDING' && settlement.status !== 'FAILED') ||
      !count(settlement.sales) || !amount(settlement.effective) || !count(settlement.paid) || !amount(settlement.carryAfter)) return null
    settlements.push({ id: settlement.id, weekStart: settlement.weekStart, status: settlement.status,
      sales: settlement.sales, effective: settlement.effective, paid: settlement.paid, carryAfter: settlement.carryAfter })
  }
  return {
    month: row.month,
    summary: { cap: summary.cap, remaining: summary.remaining, effective: summary.effective, theoretical: summary.theoretical,
      excluded: summary.excluded, progress: summary.progress, thisWeekPending: summary.thisWeekPending,
      totalPending: summary.totalPending, lifetimePaid: summary.lifetimePaid, carry: summary.carry },
    actual: { monthPaid: actual.monthPaid, monthCommissionPaid: actual.monthCommissionPaid, monthSalaryPaid: actual.monthSalaryPaid,
      validWorks: actual.validWorks, weeklySalaryActive: actual.weeklySalaryActive, weeklySalaryTierPoints: actual.weeklySalaryTierPoints,
      nextPayoutAt: actual.nextPayoutAt, nextTier: nextTier && count(nextTier.additionalWorks) && count(nextTier.points)
        ? { additionalWorks: nextTier.additionalWorks, points: nextTier.points } : null, salaryRows },
    products, productPage: row.productPage, productPageSize: row.productPageSize, productCount: row.productCount,
    entries, count: row.count, page: row.page, pageSize: row.pageSize,
    settlements, settlementPage: row.settlementPage, settlementCount: row.settlementCount,
  }
}

export function creatorRevenuePath(month?: string, productId?: string, page = 1,
  filters: { date?: string; productPage?: number; settlementPage?: number } = {}) {
  const query = new URLSearchParams()
  const selectedMonth = month && monthPattern.test(month) ? month : undefined
  if (selectedMonth) query.set('month', selectedMonth)
  if (productId && /^[a-zA-Z0-9_-]{1,191}$/.test(productId)) query.set('productId', productId)
  if (positive(page) && page > 1) query.set('page', String(page))
  if (filters.date && validRevenueDate(filters.date, selectedMonth)) query.set('date', filters.date)
  if (positive(filters.productPage) && filters.productPage > 1) query.set('productPage', String(filters.productPage))
  if (positive(filters.settlementPage) && filters.settlementPage > 1) query.set('settlementPage', String(filters.settlementPage))
  const suffix = query.toString()
  return suffix ? CREATOR_REVENUE_ENDPOINT + '?' + suffix : CREATOR_REVENUE_ENDPOINT
}

export function shiftRevenueMonth(month: string, delta: -1 | 1) {
  if (!monthPattern.test(month)) return undefined
  const date = new Date(month + '-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + delta)
  return date.toISOString().slice(0, 7)
}

export function beijingRevenueTime(iso: string) {
  return new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
}

export function revenueAmount(value: string | number) {
  return String(value).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')
}

// A pre-cap display estimate, not a ledger credit or a new payout calculation.
export function estimatedWeekRevenue(report: CreatorRevenue) {
  const units = Math.round(Number(report.summary.thisWeekPending) * 1000) +
    (report.actual.weeklySalaryActive ? report.actual.weeklySalaryTierPoints * 1000 : 0)
  return Number.isSafeInteger(units) ? revenueAmount((units / 1000).toFixed(3)) : null
}
