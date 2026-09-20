import { profileRouteForUid } from '@/src/lib/user-identity'
import type { AppNotification } from '@/src/types/notification'

const FRIEND_REQUEST_KEY_PREFIX = 'friend-request:'
const FRIEND_REQUEST_ACCEPTED_KEY_PREFIX = 'friend-request-accepted:'

export type NotificationTargetKind = 'friend-requests' | 'profile' | 'post' | 'unsupported'

export type NotificationRouteResolution = {
  targetKind: NotificationTargetKind
  resolvedRoute: string | null
  route:
    | '/friend-requests'
    | { pathname: '/post/[postId]'; params: { postId: string } }
    | { pathname: '/user/[uid]'; params: { uid: string } }
    | null
}

type ResolvedRoute = Exclude<NotificationRouteResolution['route'], null>

function internalPath(value: string | null | undefined) {
  if (!value?.startsWith('/')) return null
  try {
    return new URL(value, 'https://mobile.invalid').pathname
  } catch {
    return null
  }
}

function isAcceptedFriendRequest(item: AppNotification) {
  return item.key?.startsWith(FRIEND_REQUEST_ACCEPTED_KEY_PREFIX) === true
}

export function resolveNotificationRoute(item: AppNotification): NotificationRouteResolution {
  if (item.type === 'FRIEND_REQUEST' && isAcceptedFriendRequest(item) && item.actorUid) {
    const route = profileRouteForUid(item.actorUid)
    if (route) return { targetKind: 'profile', resolvedRoute: `/user/${route.params.uid}`, route }
  }

  if (item.type === 'FRIEND_REQUEST' || item.type === 'FOLLOW') {
    return { targetKind: 'friend-requests', resolvedRoute: '/friend-requests', route: '/friend-requests' }
  }

  const path = internalPath(item.targetUrl || item.link)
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

  return { targetKind: 'unsupported', resolvedRoute: null, route: null }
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
