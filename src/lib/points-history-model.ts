import type { PointsHistory, PointsHistoryAmounts, PointsHistoryBreakdown, PointsHistoryCategory, PointsHistoryRange, PointsHistorySource } from '@/src/types/phase5'

/** Mirrors Web lib/registration-fee-constants.ts. The server alone classifies the ledger. */
export const POINTS_HISTORY_SOURCES: ReadonlyArray<{ value: PointsHistoryCategory; label: string }> = [
  { value: 'all', label: '全部来源' }, { value: 'checkin', label: '每日挂号' }, { value: 'prescription', label: '每日处方' },
  { value: 'shun', label: '顺大师' }, { value: 'dailyActivity', label: '每日活动' }, { value: 'event', label: '活动中心' },
  { value: 'packet', label: '口令红包' }, { value: 'creator', label: '创作者收益' }, { value: 'pharmacy', label: '天使的礼物' },
  { value: 'market', label: '商城兑换' }, { value: 'growth', label: '成长与成就' }, { value: 'leaderboard', label: '排行榜奖励' },
  { value: 'entertainment', label: '娱乐天空' }, { value: 'redemption', label: '兑换码奖励' }, { value: 'system', label: '系统发放及调整' },
  { value: 'other', label: '其他' },
]
export const POINTS_HISTORY_RANGES: ReadonlyArray<{ value: PointsHistoryRange; label: string }> = [
  { value: 'all', label: '全部' }, { value: 'today', label: '今日' }, { value: 'yesterday', label: '昨日' }, { value: 'week', label: '本周' }, { value: 'date', label: '指定日期' },
]
export type PointsHistoryScope = { range: PointsHistoryRange; category: PointsHistoryCategory; date?: string }
export const DEFAULT_POINTS_HISTORY_SCOPE: PointsHistoryScope = { range: 'all', category: 'all' }

export function isPointsHistoryCategory(value: unknown): value is PointsHistoryCategory {
  return POINTS_HISTORY_SOURCES.some(option => option.value === value)
}
export function validPointsHistoryDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}
export function beijingTodayKey(now = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
export function normalizePointsHistorySnapshot(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value ? value : null
}
function record(input: unknown): Record<string, unknown> | null {
  return input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : null
}
function amounts(input: unknown): PointsHistoryAmounts | null {
  const value = record(input)
  if (!value) return null
  const { count, income, expense, net } = value
  if (![count, income, expense].every(n => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0)
      || typeof net !== 'number' || !Number.isSafeInteger(net) || net !== Number(income) - Number(expense)) return null
  return { count: count as number, income: income as number, expense: expense as number, net }
}
/** Fail closed: history rows are never used to reconstruct totals. */
export function normalizePointsHistoryBreakdown(input: unknown, snapshotAt: string | null): PointsHistoryBreakdown | null {
  const value = record(input)
  if (!value || !snapshotAt || value.asOf !== snapshotAt || !Array.isArray(value.sources)) return null
  const total = amounts(value.total)
  if (!total) return null
  const sources: PointsHistoryBreakdown['sources'] = []
  const seen = new Set<PointsHistorySource>()
  for (const item of value.sources) {
    const row = record(item), normalized = amounts(item), category = row?.category
    if (!normalized || !isPointsHistoryCategory(category) || category === 'all' || seen.has(category)) return null
    seen.add(category)
    sources.push({ ...normalized, category })
  }
  if (seen.size !== POINTS_HISTORY_SOURCES.length - 1) return null
  for (const key of ['count', 'income', 'expense', 'net'] as const) {
    if (sources.reduce((sum, row) => sum + row[key], 0) !== total[key]) return null
  }
  return { asOf: snapshotAt, total, sources }
}
export function buildPointsHistoryPath(scope: PointsHistoryScope, page = 1, pageSize = 20, snapshotAt?: string | null): string {
  if (!POINTS_HISTORY_RANGES.some(option => option.value === scope.range) || !isPointsHistoryCategory(scope.category)) throw new Error('无效筛选条件')
  if (scope.range === 'date' && (!scope.date || !validPointsHistoryDate(scope.date))) throw new Error('请输入有效日期')
  if (snapshotAt && !normalizePointsHistorySnapshot(snapshotAt)) throw new Error('记录暂不可用，请刷新')
  const params = new URLSearchParams({ range: scope.range, category: scope.category, page: String(page), pageSize: String(pageSize), summary: snapshotAt ? '0' : '1' })
  if (scope.range === 'date' && scope.date) params.set('date', scope.date)
  if (snapshotAt) params.set('asOf', snapshotAt)
  return `/api/points/history?${params.toString()}`
}
export function samePointsHistoryDateScope(a: PointsHistoryScope, b: PointsHistoryScope): boolean {
  return a.range === b.range && (a.range !== 'date' || a.date === b.date)
}
export function isMatchingPointsHistory(history: PointsHistory, scope: PointsHistoryScope, expectedSnapshot?: string | null): boolean {
  return history.filter.range === scope.range && history.filter.category === scope.category
    && (scope.range !== 'date' || history.filter.dateKey === scope.date)
    && (!expectedSnapshot || history.snapshotAt === expectedSnapshot)
}
export function pointsHistorySourceAmount(summary: PointsHistoryBreakdown | null | undefined, category: PointsHistoryCategory): PointsHistoryAmounts | null {
  if (!summary) return null
  return category === 'all' ? summary.total : summary.sources.find(source => source.category === category) ?? null
}
