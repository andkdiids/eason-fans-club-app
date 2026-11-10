export const POST_SCHEDULE_TIME_ZONE = 'Asia/Shanghai'
export const POST_SCHEDULE_MINIMUM_LEAD_TIME_MS = 30 * 60 * 1000

export type PostPublishMode = 'IMMEDIATE' | 'SCHEDULED'
export type PostExpiryType = 'TODAY' | 'HOURS_24' | 'DAYS_3' | 'DAYS_7'
export type PostScheduleError = 'INVALID' | 'TOO_SOON' | 'PAST_DAY' | 'NEXT_DAY_FORBIDDEN' | 'TOO_FAR'

type DateTimeParts = { year: number; month: number; day: number; hour: number; minute: number }

function parseParts(value: string): DateTimeParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const [, year, month, day, hour, minute] = match
  const parts = { year: Number(year), month: Number(month), day: Number(day), hour: Number(hour), minute: Number(minute) }
  if (parts.year < 1000 || parts.month < 1 || parts.month > 12 || parts.day < 1 || parts.day > 31 || parts.hour > 23 || parts.minute > 59) return null
  const check = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute))
  return check.getUTCFullYear() === parts.year && check.getUTCMonth() === parts.month - 1 && check.getUTCDate() === parts.day ? parts : null
}

function partsInZone(date: Date): DateTimeParts {
  const values = new Intl.DateTimeFormat('en-CA', {
    timeZone: POST_SCHEDULE_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(values.find((part) => part.type === type)?.value)
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour'), minute: value('minute') }
}

function asText(parts: DateTimeParts) {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${String(parts.year).padStart(4, '0')}-${two(parts.month)}-${two(parts.day)}T${two(parts.hour)}:${two(parts.minute)}`
}

/** Interpret the entered wall-clock time in Shanghai, independent of device timezone. */
export function parsePostScheduleLocal(value: string): Date | null {
  const desired = parseParts(value)
  if (!desired) return null
  const desiredUtc = Date.UTC(desired.year, desired.month - 1, desired.day, desired.hour, desired.minute)
  let epoch = desiredUtc
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const represented = partsInZone(new Date(epoch))
    const representedUtc = Date.UTC(represented.year, represented.month - 1, represented.day, represented.hour, represented.minute)
    const adjustment = representedUtc - desiredUtc
    if (adjustment === 0) return asText(represented) === asText(desired) ? new Date(epoch) : null
    epoch -= adjustment
  }
  return asText(partsInZone(new Date(epoch))) === asText(desired) ? new Date(epoch) : null
}

export function formatPostScheduleLocal(date: Date) {
  return Number.isFinite(date.getTime()) ? asText(partsInZone(date)) : ''
}

export function formatPostScheduleTime(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('zh-CN', { timeZone: POST_SCHEDULE_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) : '时间待确认'
}

export function defaultPostScheduleLocal(now = new Date()) {
  const minimum = new Date(Math.ceil((now.getTime() + POST_SCHEDULE_MINIMUM_LEAD_TIME_MS) / 60_000) * 60_000)
  return formatPostScheduleLocal(minimum)
}

export function getPostScheduleDateChoices(canScheduleNextDay: boolean, now = new Date()) {
  const today = formatPostScheduleLocal(now).slice(0, 10)
  const [year, month, day] = today.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  const tomorrow = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
  return canScheduleNextDay
    ? [{ value: today, label: '今天' }, { value: tomorrow, label: '明天' }]
    : [{ value: today, label: '今天' }]
}

export function updatePostScheduleDate(current: string, date: string) {
  const time = /T(\d{2}:\d{2})$/.exec(current)?.[1] || '18:00'
  return `${date}T${time}`
}

export function updatePostScheduleTime(current: string, time: string) {
  const date = /^(\d{4}-\d{2}-\d{2})T/.exec(current)?.[1]
  return date && /^\d{2}:\d{2}$/.test(time) ? `${date}T${time}` : current
}

export function validatePostSchedule(value: string, canScheduleNextDay: boolean, now = new Date()): { scheduledAt: string | null; error: PostScheduleError | null } {
  const scheduledAt = parsePostScheduleLocal(value)
  if (!scheduledAt) return { scheduledAt: null, error: 'INVALID' }
  if (scheduledAt.getTime() < now.getTime() + POST_SCHEDULE_MINIMUM_LEAD_TIME_MS) return { scheduledAt: null, error: 'TOO_SOON' }
  const today = formatPostScheduleLocal(now).slice(0, 10)
  const scheduledDate = formatPostScheduleLocal(scheduledAt).slice(0, 10)
  if (scheduledDate < today) return { scheduledAt: null, error: 'PAST_DAY' }
  if (scheduledDate > today && !canScheduleNextDay) return { scheduledAt: null, error: 'NEXT_DAY_FORBIDDEN' }
  const tomorrow = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)) + 1))
  const maximumDate = `${tomorrow.getUTCFullYear()}-${String(tomorrow.getUTCMonth() + 1).padStart(2, '0')}-${String(tomorrow.getUTCDate()).padStart(2, '0')}`
  if (scheduledDate > maximumDate) return { scheduledAt: null, error: 'TOO_FAR' }
  return { scheduledAt: scheduledAt.toISOString(), error: null }
}

export function postScheduleErrorMessage(error: PostScheduleError) {
  switch (error) {
    case 'INVALID': return '请输入有效的北京时间日期和时间'
    case 'TOO_SOON': return '计划发布时间至少需要在 30 分钟后'
    case 'PAST_DAY': return '计划发布时间不能早于今天'
    case 'NEXT_DAY_FORBIDDEN': return '普通用户只能预约北京时间当天，管理员可预约至次日'
    case 'TOO_FAR': return '最多只能预约至北京时间次日'
  }
}

export function postPublishModePayload(mode: PostPublishMode, localTime: string, expiryType: PostExpiryType | null, canScheduleNextDay: boolean, now = new Date()) {
  if (mode === 'IMMEDIATE') return { publishMode: 'IMMEDIATE' as const, ...(expiryType ? { expiryType } : {}) }
  const validation = validatePostSchedule(localTime, canScheduleNextDay, now)
  if (validation.error || !validation.scheduledAt) throw new Error(postScheduleErrorMessage(validation.error || 'INVALID'))
  return { publishMode: 'SCHEDULED' as const, scheduledPublishAt: validation.scheduledAt, ...(expiryType ? { expiryType } : {}) }
}
