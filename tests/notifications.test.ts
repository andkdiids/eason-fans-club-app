import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  isDuplicateNotificationNavigation,
  navigateResolvedNotification,
  notificationNavigationKey,
  resolveNotificationRoute,
} from '../src/lib/notification-route'
import type { AppNotification } from '../src/types/notification'

const root = process.cwd()
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

function notification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'notification-1',
    source: 'personal',
    type: 'FRIEND_REQUEST',
    typeLabel: '好友',
    category: 'application',
    title: '好友申请',
    content: '有人向你发送了好友申请',
    imageUrl: null,
    key: 'friend-request:request-1',
    link: '/friends#received-requests',
    targetUrl: '/friends#received-requests',
    actorName: 'roin',
    actorUid: 8,
    actorAvatarUrl: null,
    isRead: false,
    readAt: null,
    createdAt: '2026-09-21T00:00:00.000Z',
    ...overrides,
  }
}

test('incoming and already-handled friend requests open the existing received requests screen', () => {
  const target = resolveNotificationRoute(notification())
  assert.equal(target.targetKind, 'friend-requests')
  assert.equal(target.route, '/friend-requests')
  assert.equal(target.resolvedRoute, '/friend-requests')

  const handled = resolveNotificationRoute(notification({ isRead: true, readAt: '2026-09-21T00:01:00.000Z' }))
  assert.equal(handled.route, '/friend-requests')
  assert.match(source('app/friend-requests.tsx'), /useState<'received' \| 'sent'>\('received'\)/)
})

test('accepted friend request opens the actor profile with a normalized public UID', () => {
  const target = resolveNotificationRoute(notification({
    title: '好友申请已通过',
    key: 'friend-request-accepted:request-1',
  }))
  assert.equal(target.targetKind, 'profile')
  assert.deepEqual(target.route, { pathname: '/user/[uid]', params: { uid: '00008' } })
  assert.equal(target.resolvedRoute, '/user/00008')
})

test('friend accepted safely falls back to requests when the actor public UID is unavailable', () => {
  const target = resolveNotificationRoute(notification({
    key: 'friend-request-accepted:request-1',
    actorUid: null,
  }))
  assert.equal(target.route, '/friend-requests')
})

test('post and comment reply notifications retain post navigation', () => {
  for (const link of ['/posts/post-1', '/posts/post-2?focus=comment-1']) {
    const target = resolveNotificationRoute(notification({ type: 'REPLY', key: null, link, targetUrl: link }))
    assert.equal(target.targetKind, 'post')
    assert.deepEqual(target.route, {
      pathname: '/post/[postId]',
      params: { postId: link.includes('post-1') ? 'post-1' : 'post-2' },
    })
  }
})

test('mark-read failure never blocks navigation', async () => {
  const target = resolveNotificationRoute(notification())
  const routes: unknown[] = []
  const navigated = navigateResolvedNotification(target, {
    markRead: async () => { throw new Error('network unavailable') },
    navigate: (route) => routes.push(route),
  })
  assert.equal(navigated, true)
  assert.deepEqual(routes, ['/friend-requests'])
  await new Promise((resolve) => setImmediate(resolve))
})

test('unknown and unsupported notification targets do not navigate or crash', () => {
  const target = resolveNotificationRoute(notification({
    source: 'system',
    type: 'SYSTEM',
    key: null,
    link: '/unsupported-feature',
    targetUrl: '/unsupported-feature',
    actorUid: null,
  }))
  let navigationCount = 0
  assert.equal(target.targetKind, 'unsupported')
  assert.equal(navigateResolvedNotification(target, { navigate: () => { navigationCount += 1 } }), false)
  assert.equal(navigationCount, 0)
})

test('notification navigation suppresses rapid duplicate pushes but permits a later tap', () => {
  const item = notification()
  const key = notificationNavigationKey(item)
  const stamp = { key, at: 1_000 }
  assert.equal(isDuplicateNotificationNavigation(stamp, key, 1_200), true)
  assert.equal(isDuplicateNotificationNavigation(stamp, key, 1_751), false)
  assert.equal(isDuplicateNotificationNavigation(stamp, notificationNavigationKey(notification({ id: 'notification-2' })), 1_200), false)
})

test('notification screen uses push for Android back and keeps read navigation non-blocking', () => {
  const screen = source('app/(tabs)/notifications.tsx')
  assert.match(screen, /navigate: \(route\) => router\.push\(route\)/)
  assert.doesNotMatch(screen, /router\.replace/)
  assert.match(screen, /markRead: item\.isRead \? undefined/)
  assert.match(screen, /\[NOTIFICATION_NAV\]/)
  assert.doesNotMatch(screen, /accessToken|refreshToken|Authorization|Cookie|password|Secret/)
})
