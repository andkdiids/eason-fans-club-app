export const TODAY_TYPE_LABELS = {
  ALBUM: '专辑发行', CONCERT: '演唱会', SONG: '歌曲发行', CAREER: '事业节点', AWARD: '获奖', CUSTOM: '自定义', BIRTHDAY: '生日', DEBUT: '出道', ROOKIE_CONTEST: '新秀比赛', ALBUM_RELEASE: '专辑发行', OTHER: '其他',
} as const
export type TodayEventType = keyof typeof TODAY_TYPE_LABELS
export type TodayMonthDay = { month: number; day: number }
export type TodayArchiveEvent = {
  id: string; date: string; year: number; month: number; day: number; type: TodayEventType; title: string; content: string
  imageUrl: string | null; previewImageUrl: string | null; originalImageUrl: string | null; source: 'AUTO' | 'ADMIN'; reference: string | null; status: 'APPROVED'; href: string | null
}
export type TodayArchive = { date: TodayMonthDay; events: TodayArchiveEvent[]; canSubmit: boolean }
export type TodayContribution = { date: string; type: TodayEventType; title: string; content: string; reference: string }
export type TodayReceipt = { event: { id: string; status: 'APPROVED' | 'PENDING'; title: string }; message: string }
export const TODAY_IMAGE_MAX_FILE_SIZE = 10 * 1024 * 1024
export const TODAY_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
export type TodayImageMimeType = typeof TODAY_IMAGE_MIME_TYPES[number]

function record(value: unknown): Record<string, unknown> | null { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null }
function textOrNull(value: unknown): string | null { return typeof value === 'string' && value.trim() ? value.trim() : null }
export function isTodayType(value: unknown): value is TodayEventType { return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TODAY_TYPE_LABELS, value) }
/** Same calendar date contract as Web; no device timezone conversion. */
export function validTodayDate(key: unknown): key is string {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false
  const year = Number(key.slice(0, 4)); if (year < 1900 || year > 2200) return false
  const date = new Date(`${key}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key
}
export function beijingArchiveToday(now = new Date()): TodayMonthDay {
  const date = new Date(now.getTime() + 8 * 3600_000)
  return { month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}
export function archiveCurrentYear(now = new Date()): number { return new Date(now.getTime() + 8 * 3600_000).getUTCFullYear() }
export function archiveDateKey(value: TodayMonthDay): string {
  // A leap reference year represents every possible archival month/day,
  // including February 29, without imposing a historical-year filter.
  const key = `2000-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}`
  if (!validTodayDate(key)) throw new Error('请选择有效日期')
  return key
}
export function archiveShiftDay(value: TodayMonthDay, offset: -1 | 1): TodayMonthDay {
  const date = new Date(`${archiveDateKey(value)}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return { month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}
export function archiveDaysInMonth(month: number): number { if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error('无效月份'); return new Date(Date.UTC(2000, month, 0)).getUTCDate() }
export function archiveDateSuggestion(value: TodayMonthDay, now = new Date()): string {
  const key = `${archiveCurrentYear(now)}${archiveDateKey(value).slice(4)}`
  return validTodayDate(key) ? key : ''
}
export function archivePath(value: TodayMonthDay): string { return `/api/today?archive=1&date=${encodeURIComponent(archiveDateKey(value))}` }
export function sameArchiveDay(a: TodayMonthDay, b: TodayMonthDay): boolean { return a.month === b.month && a.day === b.day }
export function normalizeTodayArchive(payload: unknown, requested: TodayMonthDay): TodayArchive {
  const root = record(payload), date = record(root?.date)
  if (!root || !date || date.month !== requested.month || date.day !== requested.day || !Array.isArray(root.events) || typeof root.canSubmit !== 'boolean') throw new Error('历史档案暂时无法读取')
  const ids = new Set<string>(), events: TodayArchiveEvent[] = []
  for (const item of root.events) {
    const row = record(item)
    if (!row || row.status !== 'APPROVED' || !isTodayType(row.type) || !validTodayDate(row.date) || typeof row.title !== 'string' || !row.title.trim() || typeof row.content !== 'string'
      || typeof row.id !== 'string' || !row.id || ids.has(row.id) || typeof row.year !== 'number' || row.year !== Number(row.date.slice(0, 4)) || row.month !== requested.month || row.day !== requested.day
      || Number(row.date.slice(5, 7)) !== requested.month || Number(row.date.slice(8, 10)) !== requested.day || (row.source !== 'AUTO' && row.source !== 'ADMIN')) throw new Error('历史档案内容暂时无法确认')
    ids.add(row.id)
    events.push({ id: row.id, date: row.date, year: row.year, month: requested.month, day: requested.day, type: row.type, title: row.title, content: row.content,
      imageUrl: textOrNull(row.imageUrl), previewImageUrl: textOrNull(row.previewImageUrl), originalImageUrl: textOrNull(row.originalImageUrl), source: row.source, reference: textOrNull(row.reference), status: 'APPROVED', href: textOrNull(row.href) })
  }
  events.sort((a, b) => b.year - a.year || b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh-CN') || a.id.localeCompare(b.id))
  return { date: requested, events, canSubmit: root.canSubmit }
}
export function groupTodayArchive(events: readonly TodayArchiveEvent[]) {
  const sections = new Map<number, TodayArchiveEvent[]>()
  for (const item of events) { const group = sections.get(item.year) ?? []; group.push(item); sections.set(item.year, group) }
  return Array.from(sections, ([year, data]) => ({ year, data })).sort((a, b) => b.year - a.year)
}
export function normalizeTodayReceipt(payload: unknown): TodayReceipt {
  const root = record(payload), event = record(root?.event)
  if (!event || typeof event.id !== 'string' || !event.id || (event.status !== 'APPROVED' && event.status !== 'PENDING') || typeof event.title !== 'string') throw new Error('暂时无法确认提交结果，请勿重复提交')
  return { event: { id: event.id, status: event.status, title: event.title }, message: event.status === 'APPROVED' ? '今日内容已提交并直接发布' : '今日内容已提交，等待管理员审核' }
}
export function validateTodayContribution(input: TodayContribution): TodayContribution {
  const title = input.title.trim(), content = input.content.trim(), reference = input.reference.trim()
  if (!validTodayDate(input.date) || !isTodayType(input.type) || title.length < 2 || title.length > 160 || content.length < 5 || content.length > 10000 || reference.length > 500) throw new Error('请填写有效日期、类型、标题和内容')
  return { date: input.date, type: input.type, title, content, reference }
}
export function todayImageSelectionError(mime: string, size: number): string | null {
  if (!(TODAY_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) return '仅支持 JPEG、PNG、WebP、GIF 图片'
  if (!Number.isFinite(size) || size <= 0) return '图片内容为空'
  if (size > TODAY_IMAGE_MAX_FILE_SIZE) return '图片不能超过 10MB，请选择较小的原图'
  return null
}
export function normalizeTodayUpload(payload: unknown): string {
  const root = record(payload), url = textOrNull(root?.url)
  if (!url || !(/^https:\/\//i.test(url) || /^\/(?:cos|media)\//.test(url))) throw new Error('图片上传结果无效，请重新选择图片')
  return url
}
/** Native detail destinations only for the server's known published AUTO records. */
export function nativeTodayTarget(event: TodayArchiveEvent): { kind: 'album' | 'concert'; id: string } | null {
  if (event.source !== 'AUTO' || !event.href) return null
  if (event.type === 'ALBUM' || event.type === 'ALBUM_RELEASE') {
    const match = /^auto-album-([a-zA-Z0-9_-]{1,160})$/.exec(event.id)
    return match && event.href === `/music/album/${match[1]}` ? { kind: 'album', id: match[1] } : null
  }
  if (event.type === 'CONCERT') {
    const match = /^auto-concert-([a-zA-Z0-9_-]{1,160})$/.exec(event.id)
    return match && /^\/music\/live\/tours\/[^/?#]+\/[^/?#]+\/[^/?#]+$/.test(event.href) ? { kind: 'concert', id: match[1] } : null
  }
  return null
}
