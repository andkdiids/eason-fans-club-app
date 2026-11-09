import type { EventCenterActivity } from '@/src/api/event-center'

export type ActivityRegistrationGate = {
  allowed: boolean
  reason: 'TOPIC_ACTIVITY' | 'NOT_PUBLISHED' | 'CANCELLED' | 'NOT_OPEN' | 'DEADLINE_PASSED' | 'ACTIVITY_ENDED' | 'SERVER_BLOCKED' | null
}

const CLOSED_ACTIVITY_STATUSES = new Set(['CANCELLED', 'CLOSED', 'ARCHIVED'])

function isAtOrBefore(value: string | null | undefined, now: number) {
  if (!value) return false
  const timestamp = Date.parse(value)
  // A malformed server timestamp fails closed. The API remains authoritative.
  return !Number.isFinite(timestamp) || timestamp <= now
}

function isAfter(value: string | null | undefined, now: number) {
  if (!value) return false
  const timestamp = Date.parse(value)
  return !Number.isFinite(timestamp) || timestamp > now
}

export function mergeRegistrationPages<T extends { activity: { id: string } }>(current: T[], incoming: T[]): T[] {
  const result = [...current]
  const seen = new Set(current.map((item) => item.activity.id))
  for (const item of incoming) {
    if (seen.has(item.activity.id)) continue
    seen.add(item.activity.id)
    result.push(item)
  }
  return result
}

export function isTopicActivityType(type: string | null | undefined) {
  return type?.trim().toUpperCase() === 'TOPIC_ACTIVITY'
}

export function evaluateActivityRegistration(
  activity: Pick<EventCenterActivity, 'type' | 'status' | 'displayStatus' | 'startsAt' | 'endsAt' | 'registrationStartAt' | 'registrationEndAt'>,
  serverCanRegister: boolean,
  now = Date.now(),
): ActivityRegistrationGate {
  if (isTopicActivityType(activity.type)) return { allowed: false, reason: 'TOPIC_ACTIVITY' }
  if (CLOSED_ACTIVITY_STATUSES.has(activity.status.toUpperCase()) || activity.displayStatus.toUpperCase() === 'CANCELLED') {
    return { allowed: false, reason: 'CANCELLED' }
  }
  if (activity.status.toUpperCase() !== 'PUBLISHED') return { allowed: false, reason: 'NOT_PUBLISHED' }
  if (isAtOrBefore(activity.registrationEndAt, now)) return { allowed: false, reason: 'DEADLINE_PASSED' }
  if (isAtOrBefore(activity.endsAt, now) || activity.displayStatus.toUpperCase() === 'ENDED') {
    return { allowed: false, reason: 'ACTIVITY_ENDED' }
  }
  if (isAfter(activity.registrationStartAt, now) || activity.displayStatus.toUpperCase() === 'UPCOMING' && !serverCanRegister) {
    return { allowed: false, reason: 'NOT_OPEN' }
  }
  if (!serverCanRegister) return { allowed: false, reason: 'SERVER_BLOCKED' }
  return { allowed: true, reason: null }
}

export function activityRegistrationBlockedMessage(reason: ActivityRegistrationGate['reason']) {
  switch (reason) {
    case 'TOPIC_ACTIVITY': return '这是话题活动，请从关联帖子进入参与流程。'
    case 'NOT_PUBLISHED': return '此活动当前不可报名。'
    case 'CANCELLED': return '活动已取消，仍可查看历史详情。'
    case 'NOT_OPEN': return '报名尚未开始。'
    case 'DEADLINE_PASSED': return '报名已截止，仍可查看活动及历史记录。'
    case 'ACTIVITY_ENDED': return '活动已结束，仍可查看活动及历史记录。'
    case 'SERVER_BLOCKED': return '当前不符合报名条件，详情以活动规则为准。'
    default: return ''
  }
}

export function topicActivityPostPath(activity: Pick<EventCenterActivity, 'type' | 'activityPostId'>) {
  if (!isTopicActivityType(activity.type) || !activity.activityPostId) return null
  return `/post/${encodeURIComponent(activity.activityPostId)}`
}
