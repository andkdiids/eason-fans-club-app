import { notificationsApi } from '@/src/api/notifications'
import { resolveNotificationRoute, type NotificationRouteResolution } from '@/src/lib/notification-route'
import type { AppNotification } from '@/src/types/notification'

export type PushResolvedRoute = Exclude<NotificationRouteResolution['route'], null>
export type PushNavigate = (route: PushResolvedRoute) => void

export type PushNavigationPayload = {
  type?: string
  key?: string
  link?: string
  notificationId?: string
}

type PendingPushTarget = { route: PushResolvedRoute; notificationId: string | null }

/**
 * Pending push target while the user is not authenticated yet. It is replayed
 * exactly once after login succeeds; permission checks stay inside
 * resolveNotificationRoute so unsupported links cannot be forced open.
 */
let pendingPushRoute: PendingPushTarget | null = null
const replayListeners = new Set<() => void>()

export function consumePendingPushRoute(): PendingPushTarget | null {
  const pending = pendingPushRoute
  pendingPushRoute = null
  return pending
}

export function hasPendingPushRoute(): boolean {
  return pendingPushRoute !== null
}

export function onPendingPushRouteAvailable(listener: () => void): () => void {
  replayListeners.add(listener)
  return () => {
    replayListeners.delete(listener)
  }
}

export function pushPayloadToNotification(payload: PushNavigationPayload): AppNotification | null {
  if (!payload || typeof payload !== 'object') return null
  const link = typeof payload.link === 'string' && payload.link.startsWith('/') ? payload.link : null
  if (!link) return null
  return {
    id: typeof payload.notificationId === 'string' && payload.notificationId ? payload.notificationId : `push:${payload.key ?? link}`,
    source: 'personal',
    type: typeof payload.type === 'string' ? payload.type : 'SYSTEM',
    typeLabel: '',
    category: '',
    title: '',
    content: null,
    imageUrl: null,
    key: typeof payload.key === 'string' ? payload.key : null,
    link,
    targetUrl: link,
    actorName: null,
    actorUid: null,
    actorAvatarUrl: null,
    isRead: false,
    readAt: null,
    createdAt: new Date().toISOString(),
  }
}

/** Resolves the push payload against the existing guarded route resolver. */
export function resolvePushNavigation(payload: PushNavigationPayload): { route: PushResolvedRoute; resolution: NotificationRouteResolution; notificationId: string | null } | null {
  const notification = pushPayloadToNotification(payload)
  if (!notification) return null
  const resolution = resolveNotificationRoute(notification)
  if (!resolution.route) return null
  return {
    route: resolution.route,
    resolution,
    notificationId: typeof payload.notificationId === 'string' && payload.notificationId ? payload.notificationId : null,
  }
}

/** Stores the target for replay after login, or returns false to navigate now. */
export function stashPushNavigationForLogin(payload: PushNavigationPayload): boolean {
  const resolved = resolvePushNavigation(payload)
  if (!resolved) return false
  pendingPushRoute = { route: resolved.route, notificationId: resolved.notificationId }
  for (const listener of replayListeners) listener()
  return true
}

function markNotificationRead(notificationId: string | null): Promise<unknown> {
  if (!notificationId) return Promise.resolve()
  return notificationsApi.markRead(notificationId, 'personal').catch(() => undefined)
}

export function navigatePushPayload(payload: PushNavigationPayload, navigate: PushNavigate): boolean {
  const resolved = resolvePushNavigation(payload)
  if (!resolved) return false
  // System notification tap counts as read; DM pushes have no Notification row.
  void markNotificationRead(resolved.notificationId)
  navigate(resolved.route)
  return true
}

export function replayPendingPushRoute(navigate: PushNavigate): boolean {
  const pending = consumePendingPushRoute()
  if (!pending) return false
  void markNotificationRead(pending.notificationId)
  navigate(pending.route)
  return true
}
