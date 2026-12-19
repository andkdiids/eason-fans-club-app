export const CREATOR_REVENUE_ROUTE = '/beethoven/revenue' as const
export const CREATOR_REVENUE_ENDPOINT = '/api/studio/frame-revenue'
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
export type CreatorRevenue = {
  month: string
  summary: { cap: string; remaining: string; thisWeekPending: string; lifetimePaid: string }
  actual: {
    monthPaid: string; monthCommissionPaid: string; monthSalaryPaid: number
    validWorks: number; weeklySalaryActive: boolean; weeklySalaryTierPoints: number
    nextPayoutAt: string | null
    nextTier: { additionalWorks: number; points: number } | null
    salaryRows: { id: string; weekStart: string; paidPoints: number }[]
  }
  products: RevenueWork[]
  entries: RevenueEntry[]
  count: number
  page: number
  pageSize: number
}

const object = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const amount = (value: unknown): value is string => typeof value === 'string' && /^\d{1,28}(?:\.\d{1,3})?$/.test(value)
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const instant = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))

export function readCreatorRevenue(value: unknown): CreatorRevenue | null {
  const row = object(value)
  const summary = object(row?.summary)
  const actual = object(row?.actual)
  if (!row || !summary || !actual || typeof row.month !== 'string' || !monthPattern.test(row.month) ||
    !amount(summary.cap) || !amount(summary.remaining) || !amount(summary.thisWeekPending) || !amount(summary.lifetimePaid) ||
    !amount(actual.monthPaid) || !amount(actual.monthCommissionPaid) || !count(actual.monthSalaryPaid) ||
    !count(actual.validWorks) || !count(actual.weeklySalaryTierPoints) || typeof actual.weeklySalaryActive !== 'boolean' ||
    (actual.nextPayoutAt !== null && !instant(actual.nextPayoutAt)) || !count(row.count) ||
    !count(row.page) || !row.page || !count(row.pageSize) || !row.pageSize ||
    !Array.isArray(row.products) || !Array.isArray(row.entries)) return null
  const nextTier = object(actual.nextTier)
  const salaryRows: CreatorRevenue['actual']['salaryRows'] = []
  if (Array.isArray(actual.salaryRows)) {
    for (const raw of actual.salaryRows) {
      const salary = object(raw)
      if (salary && typeof salary.id === 'string' && instant(salary.weekStart) && count(salary.paidPoints)) {
        salaryRows.push({ id: salary.id, weekStart: salary.weekStart, paidPoints: salary.paidPoints })
      }
    }
  }
  const products: RevenueWork[] = []
  for (const raw of row.products) {
    const work = object(raw)
    if (work && typeof work.id === 'string' && typeof work.name === 'string' &&
      count(work.monthExchanges) && amount(work.monthCommission) && amount(work.lifetimeCommission)) {
      products.push({ id: work.id, name: work.name, monthExchanges: work.monthExchanges,
        monthCommission: work.monthCommission, lifetimeCommission: work.lifetimeCommission })
    }
  }
  const entries: RevenueEntry[] = []
  for (const raw of row.entries) {
    const entry = object(raw)
    if (entry && typeof entry.id === 'string' && typeof entry.name === 'string' && instant(entry.earnedAt) &&
      amount(entry.effective) && (entry.status === 'SETTLED' || entry.status === 'PENDING')) {
      entries.push({ id: entry.id, name: entry.name, earnedAt: entry.earnedAt, effective: entry.effective, status: entry.status })
    }
  }
  return {
    month: row.month, summary: { cap: summary.cap, remaining: summary.remaining, thisWeekPending: summary.thisWeekPending, lifetimePaid: summary.lifetimePaid },
    actual: { monthPaid: actual.monthPaid, monthCommissionPaid: actual.monthCommissionPaid, monthSalaryPaid: actual.monthSalaryPaid,
      validWorks: actual.validWorks, weeklySalaryActive: actual.weeklySalaryActive, weeklySalaryTierPoints: actual.weeklySalaryTierPoints,
      nextPayoutAt: actual.nextPayoutAt,
      nextTier: nextTier && count(nextTier.additionalWorks) && count(nextTier.points)
        ? { additionalWorks: nextTier.additionalWorks, points: nextTier.points } : null,
      salaryRows },

    products, entries, count: row.count, page: row.page, pageSize: row.pageSize,
  }
}

export function creatorRevenuePath(month?: string, productId?: string, page = 1) {
  const query = new URLSearchParams()
  if (month && monthPattern.test(month)) query.set('month', month)
  if (productId && /^[a-zA-Z0-9_-]{1,191}$/.test(productId)) query.set('productId', productId)
  if (Number.isSafeInteger(page) && page > 1) query.set('page', String(page))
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
