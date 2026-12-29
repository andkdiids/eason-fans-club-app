import { profileRouteForUid } from '@/src/lib/user-identity'
import type { AppNotification } from '@/src/types/notification'

const FRIEND_REQUEST_KEY_PREFIX = 'friend-request:'
const FRIEND_REQUEST_ACCEPTED_KEY_PREFIX = 'friend-request-accepted:'

export type NotificationTargetKind = 'friend-requests' | 'profile' | 'post' | 'message' | 'activity' | 'topic-activity' | 'admin-review' | 'shun-master' | 'clinic' | 'anywhere-door' | 'salon' | 'unsupported'

export type NotificationRouteResolution = {
  targetKind: NotificationTargetKind
  resolvedRoute: string | null
  route:
    | { pathname: '/shun-master'; params: { record: string; side: 'in' | 'out'; letter?: '1'; captureLetter?: '1' } }
    | { pathname: '/clinic/[recordId]'; params: { recordId: string; focus?: string } }
    | { pathname: '/anywhere-door/[postId]'; params: { postId: string; comment?: string } }
    | '/friend-requests'
    | '/salon/mine'
    | { pathname: '/salon/[postId]'; params: { postId: string } }
    | '/admin/reviews'
    | { pathname: '/post/[postId]'; params: { postId: string } }
    | { pathname: '/user/[uid]'; params: { uid: string } }
    | { pathname: '/messages/[conversationId]'; params: { conversationId: string } }
    | { pathname: '/event-center/[activityId]'; params: { activityId: string } }
    | { pathname: '/activities/[activityId]'; params: { activityId: string; submissionId?: string } }
    | { pathname: '/admin/reviews/[id]'; params: { id: string } }
    | null
  message?: string
}

type ResolvedRoute = Exclude<NotificationRouteResolution['route'], null>

function internalUrl(value: string | null | undefined) {
  if (!value?.startsWith('/')) return null
  try {
    return new URL(value, 'https://mobile.invalid')
  } catch {
    return null
  }
}

function unsupported(message = '此通知暂时没有可用的页面') {
  return { targetKind: 'unsupported' as const, resolvedRoute: null, route: null, message }
}

function isAcceptedFriendRequest(item: AppNotification) {
  return item.key?.startsWith(FRIEND_REQUEST_ACCEPTED_KEY_PREFIX) === true
}

export function resolveNotificationRoute(item: AppNotification): NotificationRouteResolution {
  if (item.type === 'FRIEND_REQUEST' && isAcceptedFriendRequest(item) && item.actorUid) {
    const route = profileRouteForUid(item.actorUid)
    if (route) return { targetKind: 'profile', resolvedRoute: `/user/${route.params.uid}`, route }
  }

  // The current FOLLOW notification is a new-follower event, not a friend
  // request. Its actor's public UID is the canonical native Profile target.
  if (item.type === 'FOLLOW' && item.actorUid) {
    const route = profileRouteForUid(item.actorUid)
    if (route) return { targetKind: 'profile', resolvedRoute: `/user/${route.params.uid}`, route }
  }

  if (item.type === 'FRIEND_REQUEST') {
    return { targetKind: 'friend-requests', resolvedRoute: '/friend-requests', route: '/friend-requests' }
  }

  const url = internalUrl(item.targetUrl || item.link)
  if (!url) return unsupported()
  const path = url.pathname
  if (path === '/salon/mine') return { targetKind: 'salon', resolvedRoute: path, route: '/salon/mine' }
  const salonPost = path.match(/^\/salon\/([a-zA-Z0-9_-]{1,191})$/)?.[1]
  if (salonPost && salonPost !== 'upload') return { targetKind: 'salon', resolvedRoute: path, route: { pathname: '/salon/[postId]', params: { postId: salonPost } } }
  const socialPost = path.match(/^\/anywhere-door\/([a-zA-Z0-9_-]{1,191})$/)?.[1]
  if (socialPost) {
    const comment = url.hash.match(/^#comment-([a-zA-Z0-9_-]{1,191})$/)?.[1]
    return { targetKind: 'anywhere-door', resolvedRoute: path + url.hash, route: { pathname: '/anywhere-door/[postId]', params: { postId: socialPost, ...(comment ? { comment } : {}) } } }
  }
  const clinicRecordId = path.match(/^\/clinic\/([a-z0-9]{1,40})$/i)?.[1]
  if (clinicRecordId) {
    const focus = url.searchParams.get('focus')
    return {
      targetKind: 'clinic',
      resolvedRoute: path,
      route: {
        pathname: '/clinic/[recordId]',
        params: { recordId: clinicRecordId, ...((focus && /^[a-z0-9]{1,40}$/i.test(focus)) ? { focus } : {}) },
      },
    }
  }
  if (path === '/shun-master') {
    const record = url.searchParams.get('record')
    if (!record || !/^[a-z0-9]{1,40}$/.test(record)) return unsupported()
    const side = url.searchParams.get('side') === 'out' ? 'out' : 'in'
    // The letter marker is written by the server next to the letter notification
    // only. Plain take/arrest links keep their existing target, so no unrelated
    // notice can be turned into an envelope.
    const letter = url.searchParams.get('letter')?.trim() ? '1' as const : undefined
    // Counter notes use their own marker: the caught actor lands on 「我顺了谁」
    // and the signed note is opened instead of the suspect picker.
    const captureLetter = url.searchParams.get('captureLetter')?.trim() ? '1' as const : undefined
    return {
      targetKind: 'shun-master',
      resolvedRoute: path,
      route: { pathname: '/shun-master', params: { record, side, ...(letter ? { letter } : {}), ...(captureLetter ? { captureLetter } : {}) } },
    }
  }
  const eventCenterActivityId = path?.match(/^\/event-center\/([^/]+)$/)?.[1]
  if (eventCenterActivityId) {
    return {
      targetKind: 'activity',
      resolvedRoute: `/event-center/${eventCenterActivityId}`,
      route: { pathname: '/event-center/[activityId]', params: { activityId: eventCenterActivityId } },
    }
  }
  const topicActivityId = path?.match(/^\/activities\/([^/]+)$/)?.[1]
  if (topicActivityId) {
    if (url.searchParams.get('nativeTarget') === 'event-center') {
      return {
        targetKind: 'activity',
        resolvedRoute: `/event-center/${topicActivityId}`,
        route: { pathname: '/event-center/[activityId]', params: { activityId: topicActivityId } },
      }
    }
    const submissionId = url.searchParams.get('submissionId')?.trim() || undefined
    return {
      targetKind: 'topic-activity',
      resolvedRoute: `/activities/${topicActivityId}${submissionId ? `?submissionId=${encodeURIComponent(submissionId)}` : ''}`,
      route: { pathname: '/activities/[activityId]', params: { activityId: topicActivityId, ...(submissionId ? { submissionId } : {}) } },
    }
  }
  if (path === '/admin/review') {
    const sourceType = url.searchParams.get('type')?.toLowerCase()
    if (sourceType && sourceType !== 'post' && sourceType !== 'posts') return unsupported('此类审核暂未接入移动端。')
    const targetId = url.searchParams.get('targetId')?.trim()
    if (targetId) {
      return {
        targetKind: 'admin-review',
        resolvedRoute: `/admin/reviews/${targetId}`,
        route: { pathname: '/admin/reviews/[id]', params: { id: targetId } },
      }
    }
    return { targetKind: 'admin-review', resolvedRoute: '/admin/reviews', route: '/admin/reviews' }
  }

  if (path === '/admin/posts/review') {
    return { targetKind: 'admin-review', resolvedRoute: '/admin/reviews', route: '/admin/reviews' }
  }

  const conversationId = path?.match(/^\/(?:messages|direct-conversations)\/([^/]+)$/)?.[1]
  if (conversationId) {
    return {
      targetKind: 'message',
      resolvedRoute: `/messages/${conversationId}`,
      route: { pathname: '/messages/[conversationId]', params: { conversationId } },
    }
  }

  const postId = path?.match(/^\/posts\/([^/]+)$/)?.[1]
  if (postId) {
    return {
      targetKind: 'post',
      resolvedRoute: `/post/${postId}`,
      route: { pathname: '/post/[postId]', params: { postId } },
    }
  }

  const publicUid = path?.match(/^\/user\/(\d+)(?:\/|$)/)?.[1]
  if (publicUid) {
    const route = profileRouteForUid(Number(publicUid))
    if (route) return { targetKind: 'profile', resolvedRoute: `/user/${route.params.uid}`, route }
  }

  if (path === '/posts' || path?.startsWith('/posts/')) return unsupported('内容已不存在。')
  return unsupported()
}

export type NotificationNavigationStamp = { key: string; at: number }

export function isDuplicateNotificationNavigation(
  previous: NotificationNavigationStamp | null,
  key: string,
  now: number,
  windowMs = 750,
) {
  return previous?.key === key && now - previous.at < windowMs
}

export function notificationNavigationKey(item: AppNotification) {
  return `${item.source}:${item.id}`
}

export function navigateResolvedNotification(
  resolution: NotificationRouteResolution,
  options: { markRead?: () => Promise<unknown>; navigate: (route: ResolvedRoute) => void },
) {
  if (options.markRead) void options.markRead().catch(() => undefined)
  if (!resolution.route) return false
  options.navigate(resolution.route)
  return true
}

export const notificationRouteContract = {
  friendRequestKeyPrefix: FRIEND_REQUEST_KEY_PREFIX,
  friendRequestAcceptedKeyPrefix: FRIEND_REQUEST_ACCEPTED_KEY_PREFIX,
} as const
