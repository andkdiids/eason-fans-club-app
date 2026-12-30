import { ApiError } from '@/src/api/client'
import { beijingTodayKey, validPointsHistoryDate } from '@/src/lib/points-history-model'

export type CheckinMessageScope = 'public' | 'friends'
export type CheckinMessageSort = 'latest' | 'hot'
export type CheckinMessageQuery = { scope: CheckinMessageScope; sort: CheckinMessageSort; page: number; date?: string }
export type CheckinMessagePage = {
  date: string
  scope: CheckinMessageScope
  sort: CheckinMessageSort
  messages: { id: string; content: string; author: { uid: number | null; name: string; avatarUrl: string | null }; createdAt: string }[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean }
}

export type PrescriptionDistribution = {
  dateKey: string
  asOf: string
  total: number
  unverified: number
  ranges: { min: number; max: number; count: number; percentTenths: number }[]
  outside: { count: number; percentTenths: number }
}

function object(input: unknown): Record<string, unknown> {
  if (input && typeof input === 'object' && !Array.isArray(input)) return input as Record<string, unknown>
  return {}
}
function string(input: unknown) {
  return typeof input === 'string' ? input : null
}
function integer(input: unknown): input is number {
  return typeof input === 'number' && Number.isSafeInteger(input) && input >= 0
}
function unavailable(): never {
  throw new ApiError(502, 'INVALID_DAILY_READ', '数据暂不可用，请刷新重试')
}

export function buildCheckinMessagePath(query: CheckinMessageQuery) {
  if (!integer(query.page) || query.page < 1 || !['public', 'friends'].includes(query.scope) || !['latest', 'hot'].includes(query.sort) || (query.date !== undefined && !validPointsHistoryDate(query.date))) return unavailable()
  const params = new URLSearchParams({ scope: query.scope, sort: query.sort, page: String(query.page), pageSize: '5' })
  if (query.date) params.set('date', query.date)
  return '/api/checkin/messages?' + params.toString()
}

export function normalizeCheckinMessagePage(input: unknown, query: CheckinMessageQuery): CheckinMessagePage {
  const root = object(input)
  const date = string(root.date)
  const p = object(root.pagination)
  if (!date || !validPointsHistoryDate(date) || (query.date && query.date !== date) || root.scope !== query.scope || root.sort !== query.sort || !Array.isArray(root.messages)
    || !integer(p.page) || !integer(p.pageSize) || !integer(p.total) || !integer(p.totalPages) || typeof p.hasMore !== 'boolean'
    || p.pageSize !== 5 || p.totalPages < 1 || p.page !== Math.min(query.page, p.totalPages) || p.page < 1 || p.hasMore !== (p.page < p.totalPages) || root.messages.length > p.pageSize) return unavailable()
  const seen = new Set<string>()
  const messages: CheckinMessagePage['messages'] = []
  for (const item of root.messages) {
    const row = object(item)
    const author = object(row.author)
    const profile = object(author.profile)
    const id = string(row.id), content = string(row.content), name = string(author.displayName), createdAt = string(row.createdAt)
    // Use the pre-moderated content and author projection from the API only. Do
    // not interpret raw User, owner-only history or unapproved/deleted payloads.
    if (!id || seen.has(id) || content === null || !name || !createdAt || !Number.isFinite(Date.parse(createdAt)) || row.isDeleted === true || !['APPROVED', 'VIOLATION'].includes(String(row.moderationStatus))) return unavailable()
    seen.add(id)
    messages.push({ id, content, createdAt, author: { uid: integer(author.uid) && author.uid > 0 ? author.uid : null, name, avatarUrl: string(profile.avatarUrl) || string(author.avatarUrl) } })
  }
  return { date, scope: query.scope, sort: query.sort, messages, pagination: { page: p.page, pageSize: p.pageSize, total: p.total, totalPages: p.totalPages, hasMore: p.hasMore } }
}

const bounds = [[7, 13], [14, 20], [21, 27]] as const
export function normalizePrescriptionDistribution(input: unknown): PrescriptionDistribution {
  const envelope = object(input)
  const data = object(envelope.data)
  const dateKey = string(data.dateKey), asOf = string(data.asOf)
  const total = data.total, unverified = data.unverified
  if (envelope.ok !== true || !dateKey || !validPointsHistoryDate(dateKey) || !asOf || !Number.isFinite(Date.parse(asOf)) || beijingTodayKey(new Date(asOf)) !== dateKey
    || !integer(total) || !integer(unverified) || !Array.isArray(data.ranges) || data.ranges.length !== 3) return unavailable()
  const ranges = bounds.map(([min, max], index) => {
    const row = object(data.ranges instanceof Array ? data.ranges[index] : undefined)
    if (row.min !== min || row.max !== max || !integer(row.count) || !integer(row.percentTenths) || row.percentTenths > 1000) return unavailable()
    return { min, max, count: row.count, percentTenths: row.percentTenths }
  })
  const outside = object(data.outside)
  if (!integer(outside.count) || !integer(outside.percentTenths) || outside.percentTenths > 1000) return unavailable()
  // Keep the real backend's denominator including special prescriptions; never
  // manufacture zeroes, or reinterpret the three intervals as all the users.
  const buckets = [...ranges, { count: outside.count, percentTenths: outside.percentTenths }]
  if (buckets.reduce((n, row) => n + row.count, 0) !== total || buckets.reduce((n, row) => n + row.percentTenths, 0) !== (total ? 1000 : 0)) return unavailable()
  if (buckets.some(row => row.percentTenths !== (total ? Math.floor(row.count * 1000 / total) : 0) && (!total || row.percentTenths !== Math.ceil(row.count * 1000 / total)))) return unavailable()
  return { dateKey, asOf, total, unverified, ranges, outside: { count: outside.count, percentTenths: outside.percentTenths } }
}
